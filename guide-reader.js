/* Read aloud. Plays the guide's recorded narration (a natural voice recorded
   with scripts/record-guide-audio.py, listed in guide-audio/manifest.js),
   one paragraph at a time. If a paragraph has no recording, or someone picks
   one of the computer's own voices, it uses speechSynthesis instead. The
   paragraph being read is outlined, the spoken word is highlighted, and the
   page scrolls to follow along. Nothing is sent anywhere. */
(function(){
  // The page's language (<html lang="...">) picks the player's wording and
  // which of the computer's voices are offered.
  const PAGE_LANG = (document.documentElement && /^es/i.test(document.documentElement.lang || '')) ? 'es' : 'en';
  const T = {
    en: { quickStart:'Quick start', natural:'natural voice', computerVoices:'This computer\u2019s voices', online:'online', of:'of',
      pause:'Pause', play:'Play', unavailable:'Read aloud isn\u2019t available on this computer',
      recFailed:'The recording couldn\u2019t be played. Click play to try again.',
      voiceStopped:'The voice stopped unexpectedly. Click play to try again, or pick a different voice.',
      noStart:'Read aloud didn\u2019t start. This computer may not have a voice installed. On Windows, add one in Settings \u2192 Time & language \u2192 Speech.',
      finished:'<b>Finished</b> &middot; that\u2019s the whole guide' },
    es: { quickStart:'Inicio rápido', natural:'voz natural', computerVoices:'Voces de esta computadora', online:'en línea', of:'de',
      pause:'Pausa', play:'Reproducir', unavailable:'La lectura en voz alta no está disponible en esta computadora',
      recFailed:'No se pudo reproducir la grabación. Haz clic en reproducir para intentarlo de nuevo.',
      voiceStopped:'La voz se detuvo de forma inesperada. Haz clic en reproducir para intentarlo de nuevo o elige otra voz.',
      noStart:'La lectura no empezó. Puede que esta computadora no tenga voces instaladas. En Windows, agrega una en Configuración \u2192 Hora e idioma \u2192 Voz.',
      finished:'<b>Terminado</b> &middot; esa es toda la guía' },
  }[PAGE_LANG];
  const synth = window.speechSynthesis || null;
  const canSpeak = !!(synth && typeof SpeechSynthesisUtterance !== 'undefined');
  const REC = (window.GUIDE_AUDIO && window.GUIDE_AUDIO.files) ? window.GUIDE_AUDIO : null;
  const listenBtn = document.getElementById('listen-btn');
  const player = document.getElementById('player');
  const where = document.getElementById('player-where');
  const msg = document.getElementById('player-msg');
  const playBtn = document.getElementById('pl-play');
  const playIcon = document.getElementById('pl-play-icon');
  const rateSel = document.getElementById('pl-rate');
  const voiceSel = document.getElementById('pl-voice');
  const PAUSE_ICON = 'M7 5h4v14H7zM13 5h4v14h-4z', PLAY_ICON = 'M7 4v16l13-8z';
  const store = {
    get(k){ try { return localStorage.getItem('guide.read.' + k); } catch(e){ return null; } },
    set(k, v){ try { localStorage.setItem('guide.read.' + k, v); } catch(e){} },
  };

  /* ---------- What gets read, in order ---------- */
  const BLOCKS = 'h1, .lede, h2, h3, h4, p, li, figcaption, tbody tr, .benefit, details.faq, dt, .flow, .side-input';
  const GROUPS = '.benefit, details.faq, .flow, .side-input, tbody tr';
  const SKIP = '.toc-mobile, .quick-links, [aria-hidden="true"], [data-noread], .shot, .player, footer';
  // Symbols that should be said as words (or not said at all).
  const SAY_EN = { '✎':'', '‹':' back ', '›':' forward ', '→':' then ', '↶':' the undo arrow ', 'Σ':' sigma ', 'ⓘ':' the info button ', '⠿':'', '×':' x ', '·':', ', '–':' to ', '—':', ', '↻':'' };
  const SAY = PAGE_LANG === 'es'
    ? { ...SAY_EN, '‹':' atrás ', '›':' adelante ', '→':' y luego ', '↶':' la flecha de deshacer ', 'ⓘ':' el botón de información ', '×':' equis ', '–':' a ' }
    : SAY_EN;
  let blocks = null;

  function cleanText(raw, before){
    // Collapses whitespace and swaps symbols, remembering for every output
    // character which input character it came from (for word highlighting).
    // `before` is the text already collected for this paragraph, so a space
    // at the start of this piece (as in "the <b>Budget</b> tab") is kept.
    let out = '', map = [];
    const lastIsSpace = () => out ? out[out.length-1] === ' ' : (!before || /\s$/.test(before));
    for(let i = 0; i < raw.length; i++){
      const c = raw[i];
      if(/\s/.test(c)){ if(!lastIsSpace()){ out += ' '; map.push(i); } continue; }
      const r = SAY[c];
      if(r !== undefined){ for(const ch of r){ if(ch === ' ' && lastIsSpace()) continue; out += ch; map.push(i); } continue; }
      out += c; map.push(i);
    }
    return { out, map };
  }
  function textParts(el){
    const parts = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode(n){
        for(let p = n.parentElement; p && p !== el; p = p.parentElement){
          if(p.matches('ul, ol, table, dl, script, style') || p.matches(SKIP)) return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let sofar = '';
    for(let n; (n = walker.nextNode());){
      const piece = { node:n, ...cleanText(n.nodeValue, sofar) };
      parts.push(piece); sofar += piece.out;
      // A heading inside a paragraph-sized block gets a pause after it.
      const owner = n.parentElement;
      if(owner.matches('.step, h4, .sec-num, .side-input > .tab') && owner !== el && !owner.contains(n.nextSibling) && !/[.?!:]\s*$/.test(sofar)){
        parts.push({ node:null, out:'. ', map:[] }); sofar += '. ';
      }
    }
    return parts;
  }
  function buildBlock(el){
    let parts, els = [el];
    if(el.matches('.flow')) parts = [{ node:null, out:el.getAttribute('aria-label'), map:[] }];
    else if(el.matches('tbody tr')){
      parts = [];
      [...el.cells].forEach((td, i) => { if(i) parts.push({ node:null, out: i === 1 ? ': ' : '. ', map:[] }); parts.push(...textParts(td)); });
    } else if(el.matches('dt') && el.nextElementSibling && el.nextElementSibling.matches('dd')){
      const dd = el.nextElementSibling; els.push(dd);
      parts = [...textParts(el), { node:null, out:': ', map:[] }, ...textParts(dd)];
    } else if(el.matches('details.faq')){
      parts = [...textParts(el.querySelector('summary')), { node:null, out:' ', map:[] }, ...textParts(el.querySelector('.a'))];
    } else parts = textParts(el);
    let text = '';
    for(const p of parts){ p.start = text.length; text += p.out; }
    text = text.replace(/\s+$/, '');
    if(!/\S/.test(text)) return null;
    const label = el.closest('section') && el.closest('section').querySelector('h2');
    return { els, parts, text, section: label ? label.textContent.replace(/^\d+/, '').trim() : T.quickStart };
  }
  function collect(){
    if(blocks) return blocks;
    blocks = [];
    const main = document.querySelector('main');
    for(const el of main.querySelectorAll(BLOCKS)){
      if(el.closest(SKIP)) continue;
      const group = el.parentElement && el.parentElement.closest(GROUPS);
      if(group && group !== el && main.contains(group)) continue;
      if(el.matches('dd')) continue;
      const b = buildBlock(el);
      if(!b) continue;
      b.index = blocks.length;
      for(const e of b.els) e.dataset.read = b.index;
      blocks.push(b);
    }
    return blocks;
  }

  /* ---------- Matching paragraphs to recordings ---------- */
  // 32-bit FNV-1a over UTF-8 bytes; record-guide-audio.py computes the same
  // value, so each paragraph finds its own recording and an edited paragraph
  // simply has none until it's re-recorded.
  function fnv(text){
    let h = 0x811c9dc5;
    for(const byte of new TextEncoder().encode(text)){ h ^= byte; h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
  }
  // For scripts/export-guide-text.js, which records exactly this text.
  window.GuideReader = { texts: () => collect().map(b => b.text), hash: fnv };

  if(!canSpeak && !REC){
    listenBtn.disabled = true;
    listenBtn.title = T.unavailable;
    return;
  }

  /* ---------- Voices and speed ---------- */
  // The recorded voice is listed first; the computer's own voices follow.
  let voices = [];
  function loadVoices(){
    const all = canSpeak ? synth.getVoices() : [];
    const en = all.filter(v => new RegExp('^' + PAGE_LANG + '(-|_|$)', 'i').test(v.lang));
    voices = (en.length ? en : all).slice().sort((a, b) => (b.localService - a.localService) || a.name.localeCompare(b.name));
    const keep = voiceSel.value || store.get('voice');
    const esc = (t) => String(t).replace(/[<&"]/g, '');
    let html = REC ? `<option value="rec">${esc(REC.label || 'Natural')} (${T.natural})</option>` : '';
    if(voices.length) html += `<optgroup label="${T.computerVoices}">` + voices.map((v, i) => `<option value="${i}">${esc(v.name)}${v.localService ? '' : ' (' + T.online + ')'}</option>`).join('') + `</optgroup>`;
    voiceSel.innerHTML = html;
    const byName = voices.findIndex(v => v.name === keep);
    if(keep === 'rec' && REC) voiceSel.value = 'rec';
    else if(byName >= 0) voiceSel.value = String(byName);
    else if(REC) voiceSel.value = 'rec';
    else {
      const pick = voices.find(v => v.localService && (PAGE_LANG==='es' ? /^es/i : /en[-_]US/i).test(v.lang)) || voices.find(v => v.localService) || voices[0];
      if(pick) voiceSel.value = String(voices.indexOf(pick));
    }
  }
  loadVoices();
  if(canSpeak && 'onvoiceschanged' in synth) synth.addEventListener('voiceschanged', loadVoices);
  const savedRate = store.get('rate');
  if(savedRate && [...rateSel.options].some(o => o.value === savedRate)) rateSel.value = savedRate;
  const usingRecording = () => !!REC && voiceSel.value === 'rec';
  const currentVoice = () => voices[Number(voiceSel.value)] || null;
  const rate = () => Number(rateSel.value) || 1;

  /* ---------- Playing ---------- */
  let index = -1, charPos = 0, playing = false, gen = 0, startTimer = null, raf = 0, pausedAt = null;
  const audio = new Audio();
  audio.preload = 'auto';
  const hasHighlights = typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight !== 'undefined';
  const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function showMsg(text){ msg.textContent = text; msg.hidden = !text; }
  function setPlaying(on){
    playing = on;
    player.classList.toggle('is-playing', on);
    playIcon.setAttribute('d', on ? PAUSE_ICON : PLAY_ICON);
    playBtn.title = on ? T.pause : T.play;
    playBtn.setAttribute('aria-label', on ? T.pause : T.play);
  }
  function clearWord(){ if(hasHighlights) CSS.highlights.delete('read-word'); }
  function mark(b){
    document.querySelectorAll('.reading').forEach(e => e.classList.remove('reading'));
    clearWord();
    if(!b) return;
    for(const e of b.els){ e.classList.add('reading'); const d = e.closest('details'); if(d) d.open = true; }
    where.innerHTML = `<b>${b.section.replace(/[<&]/g, '')}</b> &middot; ${b.index + 1} ${T.of} ${blocks.length}`;
    follow(b.els[0]);
  }
  function follow(el){
    const r = el.getBoundingClientRect();
    const top = 80, bottom = innerHeight - (player.offsetHeight + 30);
    if(r.top < top || r.bottom > bottom) el.scrollIntoView({ block:'center', behavior: reduceMotion ? 'auto' : 'smooth' });
  }
  function highlightWord(b, at, len){
    if(!hasHighlights) return;
    if(!len){ const m = /^\S+/.exec(b.text.slice(at)); len = m ? m[0].length : 1; }
    const part = b.parts.find(p => p.node && at >= p.start && at < p.start + p.out.length);
    if(!part || !part.map.length) return clearWord();
    const from = at - part.start, to = Math.min(from + len, part.out.length) - 1;
    try {
      const range = new Range();
      range.setStart(part.node, part.map[from]);
      range.setEnd(part.node, Math.min(part.map[to] + 1, part.node.length));
      CSS.highlights.set('read-word', new Highlight(range));
    } catch(e){ clearWord(); }
  }
  const wordStart = (text, at) => { at = Math.max(0, Math.min(at, text.length)); while(at > 0 && /\S/.test(text[at - 1])) at--; return at; };
  function stopSound(){
    if(canSpeak) synth.cancel();
    clearTimeout(startTimer);
    cancelAnimationFrame(raf);
    audio.onended = audio.onerror = null;
    if(!audio.paused) audio.pause();
  }

  // The recording knows when each sentence starts. Inside a sentence the
  // spoken word is estimated from how far through the sentence we are.
  const GAP = () => (REC && REC.gap) || 0.22;
  function charAtTime(rec, t){
    const s = rec.s;
    for(let k = 0; k < s.length - 1; k++){
      const [c0, t0] = s[k], [c1, t1] = s[k + 1];
      if(t < t1 || k === s.length - 2){
        const f = Math.max(0, Math.min(1, (t - t0) / Math.max(0.05, t1 - GAP() - t0)));
        return Math.min(c1 - 1, Math.floor(c0 + f * (c1 - c0)));
      }
    }
    return 0;
  }
  function timeAtChar(rec, c){
    const s = rec.s;
    for(let k = 0; k < s.length - 1; k++){
      const [c0, t0] = s[k], [c1, t1] = s[k + 1];
      if(c < c1) return t0 + ((c - c0) / Math.max(1, c1 - c0)) * Math.max(0, t1 - GAP() - t0);
    }
    return 0;
  }

  function speak(i, from){
    collect();
    if(i < 0 || i >= blocks.length){ finish(); return; }
    const my = ++gen;
    stopSound();
    const resume = pausedAt && pausedAt.index === i ? pausedAt : null;
    pausedAt = null;
    index = i;
    const b = blocks[i];
    b.hash = b.hash || fnv(b.text);
    from = wordStart(b.text, from || 0);
    charPos = from;
    mark(b);
    setPlaying(true);
    const rec = usingRecording() ? REC.files[b.hash] : null;
    if(rec) playRecording(b, rec, from, my, resume && resume.time);
    else if(canSpeak) speakWithComputer(b, from, my);
    else setTimeout(() => { if(my === gen) speak(i + 1, 0); }, 300);  // no recording, no voice: skip it
  }

  function playRecording(b, rec, from, my, resumeTime){
    const src = (REC.dir || 'guide-audio/') + b.hash + '.mp3';
    const sameFile = audio.src && audio.src.endsWith('/' + src);
    const startAt = resumeTime != null ? resumeTime : (from > 0 ? timeAtChar(rec, from) : 0);
    let lastWord = -1;
    const tick = () => {
      if(my !== gen) return;
      const c = wordStart(b.text, charAtTime(rec, audio.currentTime));
      if(c !== lastWord){ lastWord = c; charPos = c; highlightWord(b, c); }
      raf = requestAnimationFrame(tick);
    };
    const fallBack = () => {
      if(my !== gen) return;
      if(canSpeak) speakWithComputer(b, from, my);
      else { setPlaying(false); showMsg(T.recFailed); }
    };
    const go = () => {
      if(my !== gen) return;
      try { audio.currentTime = startAt; } catch(e){}
      audio.playbackRate = rate();
      audio.play().then(() => { if(my === gen){ showMsg(''); tick(); } }).catch(fallBack);
    };
    audio.onended = () => { if(my === gen){ cancelAnimationFrame(raf); clearWord(); speak(index + 1, 0); } };
    audio.onerror = fallBack;
    if(sameFile && audio.readyState >= 1) go();
    else { audio.src = src; audio.addEventListener('loadedmetadata', go, { once:true }); audio.load(); }
  }

  function speakWithComputer(b, from, my){
    const u = new SpeechSynthesisUtterance(b.text.slice(from));
    const v = usingRecording() ? (voices.find(v => v.localService && (PAGE_LANG==='es' ? /^es/i : /en[-_]US/i).test(v.lang)) || voices[0]) : currentVoice();
    if(v){ u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
    u.rate = rate();
    u.onstart = () => { if(my === gen){ clearTimeout(startTimer); showMsg(''); } };
    u.onboundary = (e) => {
      if(my !== gen || (e.name && e.name !== 'word')) return;
      charPos = from + e.charIndex;
      highlightWord(b, charPos, e.charLength);
    };
    u.onend = () => { if(my === gen){ clearWord(); speak(index + 1, 0); } };
    u.onerror = (e) => {
      if(my !== gen || e.error === 'interrupted' || e.error === 'canceled') return;
      setPlaying(false);
      showMsg(T.voiceStopped);
    };
    // A short gap after cancel() avoids a browser quirk where the next
    // utterance is silently dropped.
    setTimeout(() => {
      if(my !== gen) return;
      synth.speak(u);
      startTimer = setTimeout(() => {
        if(my === gen && !synth.speaking){
          setPlaying(false);
          showMsg(T.noStart);
        }
      }, 4000);
    }, 60);
  }

  function pause(){
    if(!audio.paused && usingRecording()) pausedAt = { index, time: audio.currentTime };
    gen++; stopSound(); setPlaying(false);
  }
  function finish(){
    gen++; stopSound(); setPlaying(false); clearWord();
    document.querySelectorAll('.reading').forEach(e => e.classList.remove('reading'));
    index = -1; charPos = 0; pausedAt = null;
    where.innerHTML = T.finished;
  }
  function close(){
    gen++; stopSound(); setPlaying(false); mark(null); pausedAt = null;
    player.hidden = true; document.body.classList.remove('listening');
    listenBtn.setAttribute('aria-pressed', 'false'); showMsg('');
  }
  function firstVisible(){
    collect();
    const b = blocks.find(b => b.els[0].getBoundingClientRect().bottom > 90);
    return b ? b.index : 0;
  }
  const play = () => speak(index >= 0 ? index : firstVisible(), charPos);
  function open(){
    player.hidden = false; document.body.classList.add('listening');
    listenBtn.setAttribute('aria-pressed', 'true');
    play();
  }
  function jump(i){ pausedAt = null; if(playing) speak(i, 0); else { index = i; charPos = 0; mark(blocks[i]); } }

  listenBtn.addEventListener('click', () => { if(player.hidden) open(); else if(playing) pause(); else play(); });
  playBtn.addEventListener('click', () => { if(playing) pause(); else play(); });
  document.getElementById('pl-prev').addEventListener('click', () => jump(Math.max(0, (index < 0 ? firstVisible() : index) - 1)));
  document.getElementById('pl-next').addEventListener('click', () => jump(Math.min(collect().length - 1, (index < 0 ? firstVisible() : index) + 1)));
  document.getElementById('pl-stop').addEventListener('click', close);
  rateSel.addEventListener('change', () => {
    store.set('rate', rateSel.value);
    if(!playing) return;
    if(!audio.paused) audio.playbackRate = rate();   // the recording just changes speed
    else speak(index, charPos);                      // a computer voice restarts at the current word
  });
  voiceSel.addEventListener('change', () => {
    const v = currentVoice();
    store.set('voice', voiceSel.value === 'rec' ? 'rec' : (v ? v.name : ''));
    pausedAt = null;
    if(playing) speak(index, charPos);
  });
  // While listening, click any paragraph to read from there.
  document.querySelector('main').addEventListener('click', (e) => {
    if(player.hidden || e.target.closest('a, button, select, input')) return;
    const el = e.target.closest('[data-read]');
    if(!el) return;
    // A question's own open/close would undo the reader opening it.
    if(e.target.closest('summary')) e.preventDefault();
    pausedAt = null;
    speak(Number(el.dataset.read), 0);
  });
  document.addEventListener('keydown', (e) => { if(e.key === 'Escape' && !player.hidden) close(); });
  // Stop talking when leaving the page (for example, Back to the app).
  window.addEventListener('pagehide', () => { gen++; stopSound(); });
  if(canSpeak) synth.cancel();
})();
