"""Records the User Guide's narration with the Kokoro voice.

Run from the project folder:

    tools\\voice\\.venv\\Scripts\\python scripts\\record-guide-audio.py

Optional:  --voice am_michael   (default: af_heart, or ef_dora for Spanish)
           --lang es            (record the Spanish guide, guia.html, into guia-audio/)
           --sample             (only write short voice samples to tools/voice/samples)

What it does
  1. Reads every paragraph the guide's Listen feature speaks, straight from
     guide.html (via scripts/export-guide-text.js), so audio and page match.
  2. Records each paragraph sentence by sentence and saves it as an MP3 in
     guide-audio/, named after a fingerprint of its text. Paragraphs that
     haven't changed since the last run are skipped; recordings for text that
     no longer exists are deleted.
  3. Writes guide-audio/manifest.js, which tells the guide which paragraphs
     have recordings and where each sentence starts (for the word highlight).

Kokoro (hexgrad/Kokoro-82M) model and voices are Apache 2.0 licensed, which
allows commercial use. The tools themselves aren't shipped with the app.
"""
import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent.parent
MODELS = ROOT / "tools" / "voice" / "models"
OUT = ROOT / "guide-audio"          # replaced by guia-audio for --lang es
SAMPLES = ROOT / "tools" / "voice" / "samples"
VOICE_NAMES = {"af_heart": "Heart", "af_bella": "Bella", "am_michael": "Michael", "am_fenrir": "Fenrir", "bf_emma": "Emma",
               "ef_dora": "Dora", "em_alex": "Alex"}
LANG = "en"
SENTENCE_GAP = 0.22  # seconds of silence between sentences
PARAGRAPH_TAIL = 0.15


def fnv(text: str) -> str:
    """32-bit FNV-1a over UTF-8 bytes. guide.html computes the same value."""
    h = 0x811C9DC5
    for b in text.encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return f"{h:08x}"


def sentences(text: str):
    """Splits a paragraph into sentences, keeping each one's start position.
    Tiny pieces (like '1.') are joined to the sentence after them."""
    pieces, start = [], 0
    for m in re.finditer(r"[.?!:;]\s+(?=\S)", text):
        end = m.end()
        pieces.append((start, text[start:end].strip()))
        start = end
    pieces.append((start, text[start:].strip()))
    merged = []
    for pos, s in pieces:
        if not s:
            continue
        if merged and len(merged[-1][1]) < 14:
            merged[-1] = (merged[-1][0], merged[-1][1] + " " + s)
        else:
            merged.append((pos, s))
    return merged


MONTHS = {"Jan": "January", "Feb": "February", "Mar": "March", "Apr": "April", "Jun": "June",
          "Jul": "July", "Aug": "August", "Sep": "September", "Oct": "October", "Nov": "November", "Dec": "December"}


def speakable(s: str) -> str:
    """Small wording fixes so the voice says things the way a person would.
    Only affects the audio, never the text on the page."""
    num = r"(\d{1,3}(?:,\d{3})+|\d+)"
    s = re.sub(r"-\$" + num, r"minus \1 dollars", s)
    s = re.sub(r"\$" + num, r"\1 dollars", s)
    s = re.sub(r"\b1 dollars\b", "1 dollar", s)
    s = re.sub(r"dollars (yearly|monthly|weekly|bill)\b", r"dollar \1", s)   # "a $1,200 yearly bill"
    s = s.replace("Someday/Maybe", "Someday or Maybe")
    s = s.replace("Tick / check off", "Tick, or check off")
    s = re.sub(r"(\w) / (\w)", r"\1 and \2", s)                              # "Estimated / Actual"
    s = s.replace(" & ", " and ")
    s = s.replace("_x64-setup.exe", "x64 setup dot exe")
    s = re.sub(r"\.(dmg)\b", " dot D M G", s)
    s = re.sub(r"\.(AppImage|deb|json|exe)\b", lambda m: " dot " + m.group(1), s)
    s = s.replace("AppImage", "App Image")
    s = re.sub(r"  +", " ", s)
    s = s.replace("expense-tracker-backup-", "expense tracker backup, ")
    s = re.sub(r"\bwk of\b", "week of", s)
    s = re.sub(r"\b(" + "|".join(MONTHS) + r") (\d{1,2})\b", lambda m: MONTHS[m.group(1)] + " " + m.group(2), s)
    s = re.sub(r"\bEst\.", "Estimated", s)
    s = s.replace("(online)", "")
    return s


ORDINALS_ES = {"1.er": "primer", "2.º": "segundo", "3.er": "tercer", "4.º": "cuarto"}


def speakable_es(s: str) -> str:
    """Spanish wording fixes for the audio only."""
    num = r"(\d{1,3}(?:,\d{3})+|\d+)"
    s = re.sub(r"-\$" + num, lambda m: "menos " + m.group(1).replace(",", "") + " dólares", s)
    s = re.sub(r"\$" + num, lambda m: m.group(1).replace(",", "") + " dólares", s)
    s = re.sub(r"\b1 dólares\b", "1 dólar", s)
    for k, v in ORDINALS_ES.items():
        s = s.replace(k, v)
    s = s.replace("_x64-setup.exe", "x64 setup punto exe")
    s = re.sub(r"\.(dmg)\b", " punto D M G", s)
    s = re.sub(r"\.(AppImage|deb|json|exe)\b", lambda m: " punto " + m.group(1), s)
    s = s.replace("AppImage", "App Image")
    s = s.replace("sem. del 19 mar", "semana del 19 de marzo")
    s = s.replace("Est. (estimado)", "estimado")
    s = re.sub(r"\bEst\.", "estimado", s)
    s = re.sub(r"(\w) / (\w)", r"\1 y \2", s)
    s = s.replace(" & ", " y ")
    s = re.sub(r"\bEN\b", "E N", s)
    s = re.sub(r"\bES\b", "E S", s)
    s = s.replace("(en línea)", "")
    s = re.sub(r"  +", " ", s)
    return s


def record(kokoro: Kokoro, text: str, voice: str):
    chunks, marks, t = [], [], 0.0
    sr = 24000
    for pos, sent in sentences(text):
        if LANG == "es":
            audio, sr = kokoro.create(speakable_es(sent), voice=voice, speed=1.0, lang="es")
        else:
            audio, sr = kokoro.create(speakable(sent), voice=voice, speed=1.0, lang="en-us")
        audio = np.asarray(audio, dtype=np.float32)
        marks.append([pos, round(t, 3)])
        chunks.append(audio)
        t += len(audio) / sr
        gap = np.zeros(int(SENTENCE_GAP * sr), dtype=np.float32)
        chunks.append(gap)
        t += len(gap) / sr
    chunks.append(np.zeros(int(PARAGRAPH_TAIL * sr), dtype=np.float32))
    t += PARAGRAPH_TAIL
    marks.append([len(text), round(t, 3)])
    return np.concatenate(chunks), sr, marks


def write_mp3(path: Path, audio, sr):
    # compression_level 0..1 picks the MP3 bitrate (higher = smaller file).
    sf.write(str(path), audio, sr, format="MP3", subtype="MPEG_LAYER_III",
             bitrate_mode="VARIABLE", compression_level=0.6)


def guide_texts():
    page = "guia.html" if LANG == "es" else "guide.html"
    node = subprocess.run(["node", str(ROOT / "scripts" / "export-guide-text.js"), page],
                          capture_output=True, text=True, encoding="utf-8")
    if node.returncode != 0:
        sys.exit("Couldn't read the guide text:\n" + node.stderr)
    return json.loads(node.stdout)


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser()
    ap.add_argument("--voice", default=None)
    ap.add_argument("--lang", default="en", choices=["en", "es"])
    ap.add_argument("--sample", action="store_true")
    args = ap.parse_args()
    global LANG, OUT
    LANG = args.lang
    if LANG == "es":
        OUT = ROOT / "guia-audio"
    args.voice = args.voice or ("ef_dora" if LANG == "es" else "af_heart")
    kokoro = Kokoro(str(MODELS / "kokoro-v1.0.onnx"), str(MODELS / "voices-v1.0.bin"))

    if args.sample:
        SAMPLES.mkdir(parents=True, exist_ok=True)
        text = ("Quick start. Enter what's in your accounts today. Open Budget. Under Accounts, type each balance. "
                "For credit cards, type what you owe. No minus sign needed. "
                "Then add your paychecks, and choose how often each one comes, for example every other Friday.")
        voices = ["af_heart", "am_michael", "bf_emma"]
        if LANG == "es":
            text = ("Inicio rápido. Anota lo que tienes hoy en tus cuentas. Abre Presupuesto. En Cuentas, escribe cada saldo. "
                    "En las tarjetas de crédito, escribe lo que debes. No hace falta el signo menos. "
                    "Después agrega tus sueldos y elige cada cuánto llega cada uno, por ejemplo, cada 2 semanas.")
            voices = ["ef_dora", "em_alex"]
        for v in voices:
            audio, sr, _ = record(kokoro, text, v)
            out = SAMPLES / f"sample-{VOICE_NAMES[v].lower()}.mp3"
            write_mp3(out, audio, sr)
            print(f"  {out}  ({len(audio) / sr:.1f} s)")
        return

    OUT.mkdir(exist_ok=True)
    manifest_path = OUT / "manifest.js"
    old = {}
    if manifest_path.exists():
        m = re.search(r"=\s*(\{.*\})\s*;?\s*$", manifest_path.read_text(encoding="utf-8"), re.S)
        if m:
            data = json.loads(m.group(1))
            if data.get("voice") == args.voice:
                old = data.get("files", {})

    texts = guide_texts()
    files, made, kept = {}, 0, 0
    for i, text in enumerate(texts, 1):
        h = fnv(text)
        mp3 = OUT / f"{h}.mp3"
        if h in old and mp3.exists():
            files[h] = old[h]
            kept += 1
            continue
        audio, sr, marks = record(kokoro, text, args.voice)
        write_mp3(mp3, audio, sr)
        files[h] = {"d": marks[-1][1], "s": marks}
        made += 1
        print(f"  [{i}/{len(texts)}] {h}.mp3  {marks[-1][1]:.1f}s  {text[:60]}")

    removed = 0
    for f in OUT.glob("*.mp3"):
        if f.stem not in files:
            f.unlink()
            removed += 1

    manifest = {"voice": args.voice, "label": VOICE_NAMES.get(args.voice, args.voice), "dir": OUT.name + "/",
                "gap": SENTENCE_GAP, "files": files}
    manifest_path.write_text(
        "// Made by scripts/record-guide-audio.py. Don't edit by hand.\n"
        "window.GUIDE_AUDIO = " + json.dumps(manifest, separators=(",", ":")) + ";\n", encoding="utf-8")
    total = sum(f.stat().st_size for f in OUT.glob("*.mp3"))
    minutes = sum(v["d"] for v in files.values()) / 60
    print(f"Done: {made} recorded, {kept} unchanged, {removed} removed. "
          f"{len(files)} paragraphs, {minutes:.0f} minutes, {total / 1048576:.1f} MB.")


if __name__ == "__main__":
    main()
