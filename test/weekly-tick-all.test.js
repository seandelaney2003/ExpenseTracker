// Weekly "tick all": the box at the top of the Income and Expenses lists
// ticks (or unticks) everything scheduled that week in one go.
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, plain, STORAGE_KEY } = require('./helpers');

// March 2027 Fridays: 5, 12, 19, 26. Week ending Mar 12 = 2nd Friday.
const WEEK = '2027-03-12';
function setUp(){
  const h = loadApp();
  const s = h.get('state');
  for (const kind of ['income', 'expense']) for (const c of s.categories[kind]) Object.assign(c, { estimate: 0, recurring: true, frequency: 'monthly', monthlyWeek: 1 });
  const set = (kind, id, extra) => Object.assign(s.categories[kind].find(c => c.id === id), extra);
  set('income', 'paycheck1', { estimate: 2300, frequency: 'weekly' });
  set('income', 'paycheck2', { estimate: 1900, monthlyWeek: 3 });        // not this week
  set('expense', 'electric', { estimate: 140, monthlyWeek: 2 });
  set('expense', 'internet', { estimate: 80, monthlyWeek: 2 });
  set('expense', 'food', { estimate: 185, frequency: 'weekly' });
  set('expense', 'mortgage', { estimate: 1800, monthlyWeek: 1 });        // not this week
  h.set('currentWeekKey', WEEK);
  const entry = (kind, id) => h.get('state').weeks[WEEK][kind][id];
  return { h, s, entry };
}

describe('ticking everything', () => {
  test('ticks every expense scheduled this week and locks in its amount', () => {
    const { h, entry } = setUp();
    h.app.setWeekAllChecked('expense', true);
    for (const [id, amt] of [['electric', 140], ['internet', 80], ['food', 185]]) {
      assert.equal(entry('expense', id).checked, true, id);
      assert.equal(entry('expense', id).actual, amt, id);
    }
  });
  test('leaves items that are not scheduled this week alone', () => {
    const { h, entry } = setUp();
    h.app.setWeekAllChecked('expense', true);
    assert.equal(entry('expense', 'mortgage').checked, false);
    assert.equal(entry('expense', 'mortgage').actual, null, 'no $0 locked in');
  });
  test('income and expenses are separate', () => {
    const { h, entry } = setUp();
    h.app.setWeekAllChecked('income', true);
    assert.equal(entry('income', 'paycheck1').checked, true);
    assert.equal(entry('income', 'paycheck2').checked, false, 'not scheduled this week');
    assert.equal(entry('expense', 'food').checked, false, 'expenses untouched');
  });
  test('keeps an Actual you already typed', () => {
    const { h, entry } = setUp();
    h.app.ensureWeek(WEEK).expense.food.actual = 212;
    h.app.setWeekAllChecked('expense', true);
    assert.equal(entry('expense', 'food').actual, 212);
  });
  test('a changed amount for this week counts as scheduled', () => {
    const { h, entry } = setUp();
    h.app.ensureWeek(WEEK).expense.mortgage.override = 500;
    h.app.setWeekAllChecked('expense', true);
    assert.equal(entry('expense', 'mortgage').checked, true);
    assert.equal(entry('expense', 'mortgage').actual, 500);
  });
  test('updates the week totals and saves once', () => {
    const { h } = setUp();
    let saves = 0;
    const real = h.localStorage.setItem.bind(h.localStorage);
    h.localStorage.setItem = (k, v) => { if (k === STORAGE_KEY) saves++; return real(k, v); };
    h.app.setWeekAllChecked('expense', true);
    assert.equal(saves, 1);
    assert.equal(plain(h.app.weekTotals(WEEK)).actExpense, 140 + 80 + 185);
    assert.equal(JSON.parse(h.localStorage.getItem(STORAGE_KEY)).weeks[WEEK].expense.food.checked, true);
  });
  test('only touches the week on screen', () => {
    const { h } = setUp();
    h.app.setWeekAllChecked('expense', true);
    const other = h.get('state').weeks['2027-03-19'];
    assert.ok(!other || !other.expense.food.checked);
  });
});

describe('unticking everything', () => {
  test('unticks every scheduled item, including ones ticked one by one', () => {
    const { h, entry } = setUp();
    h.app.onCheckChange(WEEK, 'expense', 'food', true);
    h.app.setWeekAllChecked('expense', true);
    h.app.setWeekAllChecked('expense', false);
    for (const id of ['electric', 'internet', 'food']) assert.equal(entry('expense', id).checked, false, id);
    assert.equal(plain(h.app.weekTotals(WEEK)).actExpense, 0);
  });
});

describe('the box at the top of the list', () => {
  const box = (h, kind) => h.app.document.getElementById('wk-all-' + kind);
  test('is unticked when nothing is ticked', () => {
    const { h } = setUp();
    h.app.renderWeekly();
    assert.equal(box(h, 'expense').checked, false);
    assert.equal(box(h, 'expense').indeterminate, false);
  });
  test('shows a dash when only some are ticked', () => {
    const { h } = setUp();
    h.app.onCheckChange(WEEK, 'expense', 'food', true);
    h.app.renderWeekly();
    assert.equal(box(h, 'expense').checked, false);
    assert.equal(box(h, 'expense').indeterminate, true);
  });
  test('is ticked when everything scheduled is ticked', () => {
    const { h } = setUp();
    h.app.setWeekAllChecked('expense', true);
    h.app.renderWeekly();
    assert.equal(box(h, 'expense').checked, true);
    assert.equal(box(h, 'expense').indeterminate, false);
  });
  test('is greyed out in a week with nothing scheduled', () => {
    const { h, s } = setUp();
    for (const c of s.categories.income) c.estimate = 0;
    h.app.renderWeekly();
    assert.equal(box(h, 'income').disabled, true);
    h.app.setWeekAllChecked('income', true); // does nothing
    assert.ok(Object.values(h.get('state').weeks[WEEK].income).every(e => !e.checked));
  });
  test('is wired up in the page for both lists', () => {
    const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
    assert.match(html, /id="wk-all-income" onchange="setWeekAllChecked\('income', this\.checked\)"/);
    assert.match(html, /id="wk-all-expense" onchange="setWeekAllChecked\('expense', this\.checked\)"/);
  });
});
