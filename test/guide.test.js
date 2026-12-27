// The User Guide (guide.html): reachable from the app and the welcome page,
// every picture and in-page link points at something real, and it ships in
// the desktop app.
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
const guide = read('guide.html');
const indexHtml = read('index.html');
const homeHtml = read('home.html');
const ids = new Set([...guide.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));

describe('links to the guide', () => {
  test('the app has a Guide button in its top bar', () => {
    const appbar = indexHtml.slice(indexHtml.indexOf('<header class="appbar"'), indexHtml.indexOf('</header>'));
    assert.match(appbar, /href="guide\.html"[^>]*>[\s\S]*?Guide(<\/span>)?<\/a>/);
  });
  test('the welcome page links to the guide', () => {
    assert.match(homeHtml, /href="guide\.html"/);
  });
  test('the guide links back to the app', () => {
    assert.match(guide, /href="index\.html"[^>]*>Back to the app/);
  });
});

describe('guide content', () => {
  test('starts with the Quick start before any numbered section', () => {
    const quick = guide.indexOf('id="quick-start"');
    assert.ok(quick > 0, 'quick start section exists');
    assert.ok(quick < guide.indexOf('id="what"'), 'quick start comes first');
    const steps = guide.slice(quick, guide.indexOf('</section>', quick)).match(/<li>/g) || [];
    assert.equal(steps.length, 5, 'quick start has five steps');
  });
  for (const id of ['benefits', 'how', 'setup', 'routine', 'tabs', 'backup', 'faq']) {
    test(`has a "${id}" section`, () => assert.ok(ids.has(id)));
  }
  test('has the workflow diagram', () => {
    assert.match(guide, /class="flow" role="img" aria-label="Workflow:/);
  });
  test('every #link in the guide goes to a section that exists', () => {
    const targets = [...guide.matchAll(/href="#([^"]+)"/g)].map(m => m[1]);
    assert.ok(targets.length > 10);
    for (const t of targets) assert.ok(ids.has(t), `#${t} has no matching id`);
  });
  test('every picture exists, has a description, and declares its size', () => {
    const imgs = [...guide.matchAll(/<img\s[^>]*>/g)].map(m => m[0]);
    assert.ok(imgs.length >= 12);
    for (const tag of imgs) {
      const src = tag.match(/src="([^"]+)"/)[1];
      assert.ok(fs.existsSync(path.join(ROOT, src)), `${src} is missing`);
      assert.match(tag, /alt="[^"]{10,}"/, `${src} needs alt text`);
      assert.match(tag, /width="\d+" height="\d+"/, `${src} needs width and height`);
    }
  });
  test('loads nothing from the internet (works offline)', () => {
    assert.doesNotMatch(guide, /<(script|link|img)[^>]+(src|href)="https?:/);
  });
  test('uses the same fixed theme as the app', () => {
    assert.ok(!/prefers-color-scheme/.test(guide));
  });
});

describe('read aloud', () => {
  const vm = require('node:vm');
  const scripts = [read('guide-reader.js')];
  test('the reader script has no syntax errors, and the guide loads it', () => {
    assert.doesNotThrow(() => new vm.Script(scripts[0]));
    assert.match(guide, /<script src="guide-reader\.js"><\/script>/);
    assert.match(guide, /<link rel="stylesheet" href="guide\.css">/);
    assert.ok(fs.existsSync(path.join(ROOT, 'guide.css')));
  });
  test('has a Listen button in the header and a player that starts hidden', () => {
    const header = guide.slice(guide.indexOf('<header class="site">'), guide.indexOf('</header>'));
    assert.match(header, /id="listen-btn"/);
    assert.match(guide, /<div class="player" id="player"[^>]*hidden>/);
    for (const id of ['pl-prev', 'pl-play', 'pl-next', 'pl-stop', 'pl-rate', 'pl-voice', 'player-where', 'player-msg']) assert.ok(ids.has(id), id);
  });
  test('uses the recorded narration or the computer\'s own voices, never an internet service', () => {
    assert.match(scripts[0], /speechSynthesis/);
    assert.match(scripts[0], /GUIDE_AUDIO/);
    assert.doesNotMatch(scripts[0], /fetch\(|XMLHttpRequest|https?:\/\//);
  });
  test('loads the narration list before the reader', () => {
    assert.ok(guide.indexOf('<script src="guide-audio/manifest.js"></script>') > 0);
    assert.ok(guide.indexOf('guide-audio/manifest.js') < guide.indexOf('guide-reader.js'));
  });
  test('turns itself off when there is no recording and no speech support', () => {
    const fn = new vm.Script(scripts[0]);
    const btn = { disabled: false, title: '' };
    const el = () => ({ addEventListener(){}, setAttribute(){}, classList: { toggle(){} } });
    const sandbox = { window: {}, document: { documentElement: { lang: 'en' }, getElementById: (id) => id === 'listen-btn' ? btn : el() }, localStorage: null, TextEncoder };
    fn.runInNewContext(sandbox);
    assert.equal(btn.disabled, true);
    assert.match(btn.title, /isn.t available/);
  });
  test('stops talking when you leave the page', () => {
    assert.match(scripts[0], /addEventListener\('pagehide'/);
  });
  test('the FAQ explains what to do when there is no sound', () => {
    assert.match(guide, /Listen doesn't make a sound/);
  });
});

for (const [folder, label] of [['guide-audio', 'English'], ['guia-audio', 'Spanish']])
describe(`recorded narration (${label})`, () => {
  const vm = require('node:vm');
  const manifestPath = path.join(ROOT, folder, 'manifest.js');
  const load = () => { const sb = { window: {} }; vm.runInNewContext(fs.readFileSync(manifestPath, 'utf8'), sb); return sb.window.GUIDE_AUDIO; };
  test('the narration list exists and is valid', () => {
    assert.ok(fs.existsSync(manifestPath), 'run scripts/record-guide-audio.py');
    const m = load();
    assert.equal(m.dir, folder + '/');
    assert.ok(Object.keys(m.files).length > 100);
  });
  test('every recording in the list exists, and every audio file is in the list', () => {
    const m = load();
    const listed = new Set(Object.keys(m.files));
    for (const h of listed) assert.ok(fs.existsSync(path.join(ROOT, folder, h + '.mp3')), h + '.mp3 missing');
    for (const f of fs.readdirSync(path.join(ROOT, folder)).filter(f => f.endsWith('.mp3'))) assert.ok(listed.has(f.slice(0, -4)), f + ' is not listed');
  });
  test('each recording has sentence timings in order, ending at its length', () => {
    for (const [h, r] of Object.entries(load().files)) {
      assert.ok(r.s.length >= 2, h);
      for (let k = 1; k < r.s.length; k++) assert.ok(r.s[k][0] > r.s[k - 1][0] && r.s[k][1] > r.s[k - 1][1], h + ' timings out of order');
      assert.equal(r.s[r.s.length - 1][1], r.d, h);
    }
  });
  test('the page and the recorder fingerprint text the same way', () => {
    const page = read('guide-reader.js').match(/function fnv\(text\)\{[\s\S]*?\n  \}/)[0];
    const py = read('scripts', 'record-guide-audio.py');
    assert.match(page, /0x811c9dc5/); assert.match(page, /0x01000193/);
    assert.match(py, /0x811C9DC5/); assert.match(py, /0x01000193/);
    const fnv = new Function(page + '; return fnv;')();
    assert.equal(fnv('How to use Expense Tracker'), '19e0b4f5');   // same value the Python recorder gives
  });
});

describe('desktop app packaging', () => {
  test('the sync step copies the guide, its pictures and its narration into the desktop app', () => {
    const sync = read('desktop-app', 'scripts', 'sync-frontend.js');
    assert.match(sync, /'guide\.html'/);
    assert.match(sync, /'guide-images'/);
    assert.match(sync, /'guide-audio'/);
  });
});

describe('Spanish guide (guia.html)', () => {
  const guia = read('guia.html');
  const idsEs = new Set([...guia.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
  test('is in Spanish and shares the English guide\'s styles and player', () => {
    assert.match(guia, /<html lang="es">/);
    assert.match(guia, /<link rel="stylesheet" href="guide\.css">/);
    assert.match(guia, /<script src="guia-audio\/manifest\.js"><\/script>\s*<script src="guide-reader\.js"><\/script>/);
  });
  test('has the same sections as the English guide, Quick start first', () => {
    for (const id of ['quick-start', 'what', 'benefits', 'how', 'install', 'setup', 'routine', 'tabs', 'backup', 'faq', 'glossary',
      'tab-home', 'tab-weekly', 'tab-monthly', 'tab-budget', 'tab-summary', 'tab-projects']) assert.ok(idsEs.has(id), id);
    assert.ok(guia.indexOf('id="quick-start"') < guia.indexOf('id="what"'));
  });
  test('every #link goes to a section that exists', () => {
    for (const t of [...guia.matchAll(/href="#([^"]+)"/g)].map(m => m[1])) assert.ok(idsEs.has(t), `#${t}`);
  });
  test('every picture is a Spanish screenshot that exists, with a description and size', () => {
    const imgs = [...guia.matchAll(/<img\s[^>]*>/g)].map(m => m[0]);
    assert.ok(imgs.length >= 12);
    for (const tag of imgs) {
      const src = tag.match(/src="([^"]+)"/)[1];
      assert.match(src, /^guide-images-es\//, src);
      assert.ok(fs.existsSync(path.join(ROOT, src)), `${src} is missing`);
      assert.match(tag, /alt="[^"]{10,}"/);
      assert.match(tag, /width="\d+" height="\d+"/);
    }
  });
  test('the two guides link to each other, and the app and welcome page open the right one', () => {
    assert.match(guia, /href="guide\.html" lang="en"/);
    assert.match(guide, /href="guia\.html" lang="es"/);
    assert.match(indexHtml, /a\[href="guide\.html"\]'\)\.forEach\(a => a\.setAttribute\('href', 'guia\.html'\)\)/);
    assert.match(homeHtml, /a\[href="guide\.html"\]'\)\.forEach\(a => \{ a\.href = 'guia\.html'; \}\)/);
  });
  test('the desktop app includes the Spanish guide, its pictures and narration', () => {
    const sync = read('desktop-app', 'scripts', 'sync-frontend.js');
    for (const f of ["'guia.html'", "'guide.css'", "'guide-reader.js'", "'guide-images-es'", "'guia-audio'"]) assert.ok(sync.includes(f), f);
  });
});
