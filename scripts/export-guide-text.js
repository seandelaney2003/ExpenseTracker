// Prints, as JSON, every paragraph the guide's Listen feature reads aloud,
// exactly as the reader in guide.html builds it. Used by
// scripts/record-guide-audio.py so the recordings always match the page.
//
// Run from the project folder:   node scripts/export-guide-text.js
// Needs Microsoft Edge (already on every Windows PC). Opens guide.html in a
// throwaway headless Edge profile; nothing else is touched.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..');
const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
// node scripts/export-guide-text.js            -> guide.html (English)
// node scripts/export-guide-text.js guia.html  -> the Spanish guide
const pageFile = process.argv[2] || 'guide.html';
const url = 'file:///' + path.join(root, pageFile).replace(/\\/g, '/').replace(/ /g, '%20');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'guide-text-'));
const edge = spawn(edgePath, ['--headless=new', '--disable-gpu', '--no-first-run',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });

(async () => {
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(150);
  await sleep(300);
  const port = fs.readFileSync(portFile, 'utf8').split('\n')[0].trim();
  const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => { ws.onopen = r; });
  let id = 0; const waiting = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { waiting.get(m.id)?.(m.result); waiting.delete(m.id); } };
  const send = (method, params = {}) => new Promise(r => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send('Page.enable');
  await send('Page.navigate', { url }); await sleep(1500);
  const r = await send('Runtime.evaluate', { expression: 'window.GuideReader ? window.GuideReader.texts() : null', returnByValue: true });
  const texts = r.result && r.result.value;
  if (!Array.isArray(texts) || !texts.length) throw new Error('guide.html did not expose GuideReader.texts()');
  process.stdout.write(JSON.stringify(texts));
  await send('Browser.close');
  await sleep(400);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
})().catch(e => { console.error('Could not read the guide text:', e.message || e); edge.kill(); process.exitCode = 1; });
