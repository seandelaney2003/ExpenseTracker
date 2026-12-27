// Spanish: every phrase has a translation, every screen renders without
// English left over, and switching language never changes anyone's data.
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadApp, plain, STORAGE_KEY } = require('./helpers');

const LANG_KEY = 'expenseTracker.lang';
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const spanish = (seed = {}) => loadApp({ localStorageSeed: { [LANG_KEY]: 'es', ...seed } });
const strings = (h) => plain(h.get('STRINGS'));

describe('translations are complete', () => {
  const S = strings(loadApp());
  test('every phrase used in code has an English and a Spanish version', () => {
    for (const key of Object.keys(S.en)) assert.ok(key in S.es, `missing Spanish for ${key}`);
  });
  test('every tr("...") key in the code exists', () => {
    const keys = [...html.matchAll(/\btr\('([a-zA-Z0-9.]+)'/g)].map(m => m[1]).filter(k => k !== 'key' && !k.endsWith('.'));
    assert.ok(keys.length > 100);
    for (const k of new Set(keys)) assert.ok(k in S.en, `tr('${k}') has no English text`);
  });
  test('keys built from a prefix all exist (statuses, sort fields, toast words)', () => {
    for (const id of ['someday', 'planning', 'inprogress', 'complete']) assert.ok(S.en['status.' + id] && S.es['status.' + id], id);
    for (const id of ['priority', 'added', 'title', 'status', 'estimatedPrice', 'actualPrice', 'estimatedDate']) assert.ok(S.en['sort.' + id] && S.es['sort.' + id], id);
    for (const k of ['wk.incomeOne', 'wk.incomeMany', 'wk.expenseOne', 'wk.expenseMany']) assert.ok(S.en[k] && S.es[k], k);
  });
  test('every piece of page text marked for translation has Spanish', () => {
    const marked = [...html.matchAll(/data-i18n(?:-title|-aria)?="([^"]+)"/g)].map(m => m[1]);
    assert.ok(marked.length > 40);
    for (const k of new Set(marked)) assert.ok(k in S.es, `page text ${k} has no Spanish`);
  });
  test('Spanish keeps the same {placeholders} as English', () => {
    for (const [k, en] of Object.entries(S.en)) {
      const want = (en.match(/\{\w+\}/g) || []).sort().join();
      assert.equal((S.es[k].match(/\{\w+\}/g) || []).sort().join(), want, k);
    }
  });
});

describe('choosing the language', () => {
  test('English by default', () => assert.equal(loadApp().get('LANG'), 'en'));
  test('a saved choice wins', () => assert.equal(spanish().get('LANG'), 'es'));
  test('a computer set to Spanish starts in Spanish', () => {
    const h = loadApp();
    h.app.navigator = { language: 'es-MX', languages: ['es-MX', 'en'] };
    assert.equal(h.run('detectLang()'), 'es');
    h.app.navigator = { language: 'en-US' };
    assert.equal(h.run('detectLang()'), 'en');
  });
  test('switching saves the choice outside the budget data, then reloads', () => {
    const h = loadApp();
    h.run("globalThis.__reloaded = false; globalThis.location = { reload(){ globalThis.__reloaded = true; } }");
    h.app.setLanguage('es');
    assert.equal(h.localStorage.getItem(LANG_KEY), 'es');
    assert.equal(h.run('__reloaded'), true);
    assert.ok(!(LANG_KEY in JSON.parse(h.localStorage.getItem(STORAGE_KEY) || '{}')));
  });
  test('the header has a language button', () => {
    assert.match(html, /id="hdr-lang-btn" onclick="setLanguage\(LANG==='es'\?'en':'es'\)"/);
  });
});

describe('your data is never translated', () => {
  test('a new setup in Spanish starts with Spanish names', () => {
    const s = spanish().get('state');
    assert.equal(s.categories.expense.find(c => c.id === 'mortgage').name, 'Hipoteca o renta');
    assert.equal(s.accountDefs.find(a => a.id === 'checking').name, 'Cuenta corriente');
    assert.ok(s.projectTypes.includes('Vacaciones'));
  });
  test('group values stay in English underneath, so switching back is safe', () => {
    const s = spanish().get('state');
    assert.equal(s.categories.expense.find(c => c.id === 'mortgage').group, 'Housing');
  });
  test('existing names are kept exactly as typed', () => {
    const en = loadApp();
    const saved = en.localStorage.getItem(STORAGE_KEY) || JSON.stringify(en.get('state'));
    const h = spanish({ [STORAGE_KEY]: saved });
    assert.equal(h.get('state').categories.expense.find(c => c.id === 'mortgage').name, 'Mortgage');
  });
});

describe('every screen in Spanish', () => {
  function render(){
    const h = spanish();
    const s = h.get('state');
    const set = (id, n, x = {}) => Object.assign([...s.categories.income, ...s.categories.expense].find(c => c.id === id), { estimate: n }, x);
    set('paycheck1', 2300, { frequency: 'biweekly', biweeklyAnchor: '2026-01-02' }); set('mortgage', 1800, { dueDay: 1 });
    set('food', 180, { frequency: 'weekly' }); set('water', 60, { frequency: 'quarterly' }); set('insurance', 900, { frequency: 'biannual' });
    set('trash', 75, { frequency: 'yearly' }); set('other_income', 0, { recurring: false });
    Object.assign(s.accounts, { checking: 3200, creditCard1: -400 });
    const today = new Date();
    s.futureProjects.push({ id: 'p1', title: 'Techo', status: 'inprogress', type: 'Vacaciones', estimatedPrice: 900, actualPrice: null, estimatedDate: h.app.toKey(today), order: 1, priority: 0 });
    s.futureProjects.push({ id: 'p2', title: 'Auto', status: 'someday', type: null, estimatedPrice: null, actualPrice: null, estimatedDate: null, order: 2, priority: 1 });
    h.app.saveState();
    for (const tab of ['dashboard', 'weekly', 'monthly', 'budget', 'summary', 'projects']) h.app.showTab(tab);
    h.app.renderAll();
    for (const fn of ['renderDashboard', 'renderWeekly', 'renderMonthly', 'renderBudget', 'renderSummary', 'renderProjects']) h.app[fn]();
    const ids = ['dash-balances', 'dash-month-card', 'dash-week-card', 'dash-projection', 'dash-updated', 'week-title', 'week-income', 'week-expense',
      'wk-account-rows', 'mo-calendar', 'mo-grid', 'mo-variance', 'budget-accounts', 'budget-income', 'budget-expense', 'summary-body', 'projects-toolbar', 'projects-list'];
    return { h, out: ids.map(id => { const el = h.app.document.getElementById(id); return el.innerHTML || el.textContent || ''; }).join('\n') };
  }
  // Visible text plus the hover/description text people actually see.
  const visible = (htmlText) => htmlText
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
    .replace(/(?:title|aria-label|placeholder)="([^"]*)"/g, ' $1 ')
    .replace(/<[^>]+>/g, ' ');
  const ENGLISH = /\b(Weekly|Monthly|Budget|Income|Expenses?|Projects?|Due|Paid|Unpaid|Week|Rename|Remove|Add|Sort|Status|Type|Category|Estimated|Actual|month|year|Spending|Savings|Running|Debt|Biweekly|Quarterly|Yearly|Fri|Someday|Planning|Progress|Complete|None|Group|Starting|Left|Search|Drag|Manage|ahead|behind|Open|Edit|Housing|Utilities|Food|Insurance|Subscriptions|Childcare|Other|Everything|projected|current|updated|Double-click|Reset|Tick|Ticked)\b/;
  test('no English words are left on any tab', () => {
    const { out } = render();
    const text = visible(out);
    const found = text.match(new RegExp(ENGLISH.source, 'g')) || [];
    assert.deepEqual([...new Set(found)], [], 'English left: ' + [...new Set(found)].join(', '));
  });
  test('month names and dates are in Spanish', () => {
    const { h, out } = render();
    assert.equal(h.get('MONTH_NAMES')[2], 'Marzo');
    assert.match(visible(out), /Semana del \d+ \w+\.? al \d+ \w+/);
  });
  test('schedule labels are in Spanish', () => {
    const h = spanish();
    assert.equal(h.app.frequencyLabel({ frequency: 'monthly', monthlyWeek: 3 }), 'Mensual (3.er vie)');
    assert.equal(h.app.frequencyLabel({ frequency: 'quarterly', monthlyWeek: 'last', anchorMonth: 0 }), 'Trimestral (Ene, último vie)');
  });
  test('English is unchanged', () => {
    const h = loadApp();
    assert.equal(h.app.frequencyLabel({ frequency: 'monthly', monthlyWeek: 3 }), 'Monthly (3rd Fri)');
    assert.equal(h.get('MONTH_NAMES')[2], 'March');
  });
});
