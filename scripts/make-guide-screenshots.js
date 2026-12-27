// Takes the screenshots used in guide.html from the real app.
//
// Run from the project folder:   node scripts/make-guide-screenshots.js
//
// Needs Microsoft Edge (already on every Windows PC). It opens index.html in
// a throwaway Edge profile, fills it with made-up sample data, and saves
// .webp pictures into guide-images/. Your own saved data is never touched.
// Re-run it whenever the app's layout changes so the guide stays accurate.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..');
// node scripts/make-guide-screenshots.js        -> English pictures in guide-images/
// node scripts/make-guide-screenshots.js es     -> Spanish pictures in guide-images-es/
const LANG = process.argv[2] === 'es' ? 'es' : 'en';
const outDir = path.join(root, LANG === 'es' ? 'guide-images-es' : 'guide-images');
const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const appUrl = 'file:///' + path.join(root, 'index.html').replace(/\\/g, '/').replace(/ /g, '%20');
const WIDTH = 1040, SCALE = 2, QUALITY = 88;

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'guide-shots-'));
const edge = spawn(edgePath, ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// Every screenshot is taken as if today were Wednesday, March 17, 2027, so
// the pictures look the same whenever this is run (mid-month, with some
// bills paid and some still due).
const FAKE_TODAY = `(() => {
  const FIXED = new Date(2027, 2, 17, 10, 30).getTime();
  const RealDate = Date;
  class FixedDate extends RealDate {
    constructor(...args){ if (args.length === 0) super(FIXED); else super(...args); }
    static now(){ return FIXED; }
  }
  FixedDate.parse = RealDate.parse; FixedDate.UTC = RealDate.UTC;
  window.Date = FixedDate;
})()`;
// The app's bottom tab bar stays fixed on screen and would cover the
// pictures, so it's hidden for every shot except its own.
const HIDE_TABBAR = `document.body.classList.add('guide-shot');
  if (!document.getElementById('guide-shot-style')) {
    const st = document.createElement('style'); st.id = 'guide-shot-style';
    st.textContent = 'body.guide-shot .tabbar{display:none !important}';
    document.head.appendChild(st);
  }`;

// Made-up household.
const SEED = `(() => {
  const L = (en, es) => LANG === 'es' ? es : en;
  state = freshState();
  const cat = (id) => [...state.categories.income, ...state.categories.expense].find(c => c.id === id);
  const set = (id, estimate, extra = {}) => Object.assign(cat(id), { estimate, recurring: true }, extra);
  set('paycheck1', 2300, { frequency: 'biweekly', biweeklyAnchor: '2026-01-02' });
  set('paycheck2', 1900, { frequency: 'monthly', monthlyWeek: 3 });
  Object.assign(cat('other_income'), { recurring: false, estimate: 0 });
  set('mortgage', 1800, { monthlyWeek: 1, dueDay: 1 });
  set('internet', 80, { monthlyWeek: 2, dueDay: 12 });
  set('electric', 140, { monthlyWeek: 2, dueDay: 9 });
  set('water', 65, { frequency: 'quarterly', anchorMonth: 0, monthlyWeek: 3 });
  set('gas', 95, { monthlyWeek: 2 });
  set('trash', 75, { frequency: 'quarterly', anchorMonth: 2, monthlyWeek: 1 });
  set('food', 185, { frequency: 'weekly' });
  set('insurance', 900, { frequency: 'biannual', anchorMonth: 0, monthlyWeek: 2 });
  set('mobile', 120, { monthlyWeek: 3, dueDay: 18 });
  set('streaming', 38, { monthlyWeek: 3, dueDay: 20 });
  set('transportation', 320, { monthlyWeek: 'last' });
  set('gas_vehicles', 160, { monthlyWeek: 2 });
  set('oil', 0);
  set('savings_transfer', 500, { monthlyWeek: 3 });
  set('daycare', 420, { monthlyWeek: 1 });
  set('expenses_misc', 50, { frequency: 'weekly' });
  Object.assign(state.accounts, { checking: 4250, savings: 12800, otherBank: 600, creditCard1: -1340, creditCard2: -260, otherDebt: 0, updatedAt: new Date().toISOString() });

  const today = new Date();
  const iso = (y, m, d) => toKey(new Date(y, m, d));
  const Y = today.getFullYear(), M = today.getMonth();
  state.futureProjects = [
    { id: 'p1', title: L('Replace water heater', 'Cambiar el calentador'), type: L('Home Improvement', 'Mejoras del hogar'), status: 'inprogress', estimatedPrice: 1800, actualPrice: null, estimatedDate: iso(Y, M + 1, 14), order: 1, priority: 0 },
    { id: 'p2', title: L('New tires', 'Llantas nuevas'), type: L('Vehicle', 'Vehículo'), status: 'inprogress', estimatedPrice: 750, actualPrice: null, estimatedDate: iso(Y, M, Math.min(today.getDate() + 3, 28)), order: 2, priority: 1 },
    { id: 'p3', title: L('Paint the deck', 'Pintar la terraza'), type: L('Home Improvement', 'Mejoras del hogar'), status: 'complete', estimatedPrice: 900, actualPrice: 850, estimatedDate: iso(Y, M, 9), order: 3, priority: 2 },
    { id: 'p4', title: L('Summer vacation', 'Vacaciones de verano'), type: L('Vacation', 'Vacaciones'), status: 'planning', estimatedPrice: 4500, actualPrice: null, estimatedDate: iso(Y, M + 7, 10), order: 4, priority: 3 },
    { id: 'p5', title: L('Kitchen remodel', 'Remodelar la cocina'), type: L('Home Improvement', 'Mejoras del hogar'), status: 'someday', estimatedPrice: 25000, actualPrice: null, estimatedDate: null, order: 5, priority: 4 },
  ];

  // Tick off everything in the weeks that have passed this month; leave a
  // couple of bills open in the current week so "unpaid" shows up.
  const fridays = fridaysInMonth(Y, M).map(toKey);
  const thisWeek = currentWeekKeyForToday();
  const tickAll = (k, skip = []) => {
    const w = ensureWeek(k);
    for (const kind of ['income', 'expense']) for (const c of state.categories[kind]) {
      if (skip.includes(c.id)) continue;
      if (effectiveEstimate(kind, c.id, w[kind][c.id], k) > 0) {
        w[kind][c.id].checked = true;
        w[kind][c.id].actual = effectiveEstimate(kind, c.id, w[kind][c.id], k);
      }
    }
  };
  for (const k of fridays) if (k < thisWeek) tickAll(k, k === fridays[1] ? ['internet', 'gas_vehicles'] : []);
  if (fridays[1]) { ensureWeek(fridays[1]).expense.gas.override = 130; ensureWeek(fridays[1]).expense.gas.actual = 130; }
  if (fridays[0]) ensureWeek(fridays[0]).expense.food.actual = 212;
  tickAll(thisWeek, ['mobile', 'streaming', 'savings_transfer', 'expenses_misc']);
  // Balances entered last Friday and this week (debts typed as plain amounts).
  if (fridays[1]) applyWeekBalance(fridays[1], { checking: 3980, savings: 12300, otherBank: 600, creditCard1: 1105, creditCard2: 0, otherDebt: 0 });
  applyWeekBalance(thisWeek, { checking: 4250, savings: 12800, otherBank: 600, creditCard1: 1340, creditCard2: 260, otherDebt: 0 });
  localStorage.setItem(BUDGET_BADGE_SEEN_KEY, '1');
  saveState();
  currentWeekKey = thisWeek;
  currentMonthKey = monthKeyOf(today);
  focusedWeekKey = defaultFocusedWeek(currentMonthKey);
  updateBudgetStartBadge();
})()`;

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(150);
  await sleep(300);
  const port = fs.readFileSync(portFile, 'utf8').split('\n')[0].trim();
  const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => { ws.onopen = r; });
  let id = 0; const waiting = new Map(); const errors = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { waiting.get(m.id)?.(m.result); waiting.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  };
  const send = (method, params = {}) => new Promise(r => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) errors.push(r.exceptionDetails.exception?.description);
    return r.result?.value;
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: 900, deviceScaleFactor: SCALE, mobile: false });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE_TODAY });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('expenseTracker.lang', '${LANG}'); } catch (e) {}` });
  await send('Page.navigate', { url: appUrl }); await sleep(1500);
  await js(SEED);

  // Region from the top of `from` to the bottom of `to` (or `maxHeight`).
  async function shot(name, tab, from, to = from, { maxHeight = 2000, pad = 10, before = '' } = {}) {
    await js(`showTab('${tab}'); ${name === 'tab-bar' ? "document.body.classList.remove('guide-shot')" : HIDE_TABBAR} ${before}`); await sleep(400);
    const r = await js(`(() => {
      const pick = (s) => { const e = document.querySelector(s); if (!e) throw new Error('missing ' + s); return e.getBoundingClientRect(); };
      const a = pick(${JSON.stringify(from)}), b = pick(${JSON.stringify(to)});
      const top = Math.min(a.top, b.top) + scrollY, left = Math.min(a.left, b.left) + scrollX;
      const bottom = Math.max(a.bottom, b.bottom) + scrollY, right = Math.max(a.right, b.right) + scrollX;
      return { x: left, y: top, w: right - left, h: bottom - top };
    })()`);
    if (!r) throw new Error('could not measure ' + name);
    const clip = { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.w + pad * 2, height: Math.min(r.h, maxHeight) + pad * 2, scale: 1 };
    const img = await send('Page.captureScreenshot', { format: 'webp', quality: QUALITY, clip, captureBeyondViewport: true });
    const file = path.join(outDir, name + '.webp');
    fs.writeFileSync(file, Buffer.from(img.data, 'base64'));
    console.log(`  ${name}.webp  ${Math.round(clip.width)}x${Math.round(clip.height)}  ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
  }

  console.log('Saving screenshots to', outDir);
  await shot('home', 'dashboard', '#view-dashboard .card', '#dash-month-card');
  await shot('home-week-forecast', 'dashboard', '#dash-week-card', '#dash-projection');
  await shot('top-bar', 'dashboard', '.appbar-right', '.appbar-right', { pad: 10 });
  await shot('balances-popup', 'dashboard', '#balance-modal .modal', '#balance-modal .modal', { pad: 0, before: 'openBalanceModal()' });
  await js(`document.getElementById('balance-modal').classList.remove('show','open','active'); if (typeof closeBalanceModal==='function') closeBalanceModal();`);
  await shot('budget-accounts', 'budget', '#view-budget .card:has(#budget-accounts)');
  await shot('budget-income', 'budget', '#budget-income', '#budget-income ~ .add-btn');
  await shot('budget-expenses', 'budget', '#budget-expense', '#budget-expense', { maxHeight: 470 });
  await shot('budget-backup', 'budget', '#view-budget .btn-row', '#view-budget .btn-row ~ button');
  const SHOW_WEEK = "currentWeekKey = fridaysInMonth(2027, 2).map(toKey)[1]; renderWeekly();";
  await shot('weekly-income', 'weekly', '#view-weekly .iconbtn', '#view-weekly .card:has(#week-income)', { before: SHOW_WEEK });
  await shot('weekly-expenses', 'weekly', '#view-weekly .card:has(#week-expense)', '#view-weekly .card:has(#week-expense)', { maxHeight: 560, before: SHOW_WEEK });
  await shot('weekly-snapshot', 'weekly', '#view-weekly .card:has(#wk-account-rows)', '#view-weekly .card:has(#wk-account-rows)', { before: SHOW_WEEK });
  await shot('monthly-calendar', 'monthly', '#view-monthly .card:has(#mo-calendar)');
  await shot('monthly-grid', 'monthly', '#mo-spreadsheet-card', '#mo-spreadsheet-card', { maxHeight: 640 });
  await shot('summary', 'summary', '#summary-body', '#summary-body', { maxHeight: 900 });
  await shot('projects', 'projects', '#view-projects .card');
  await shot('tab-bar', 'dashboard', '.tabbar', '.tabbar', { pad: 0 });
  console.log('Page errors:', errors.length ? errors : 'none');
  await send('Browser.close');
  await sleep(500);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
})().catch(e => { console.error('Screenshot run failed:', e.message || e); edge.kill(); process.exitCode = 1; });
