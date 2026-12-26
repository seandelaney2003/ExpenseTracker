// Future Projects on the calendar: a project that's In Progress or Complete
// and has a date counts as an expense in the week (Saturday–Friday) holding
// that date. In Progress = still owed, Complete = paid. The amount is the
// Actual price if entered, otherwise the Est. price.
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, plain, STORAGE_KEY } = require('./helpers');

// March 2027 Fridays: 5, 12, 19, 26. April 2 is the next one.
function setUp(fields){
  const h = loadApp();
  h.app.addFutureProject();
  const p = h.get('state').futureProjects[0];
  Object.assign(p, { title: 'New roof', status: 'inprogress', estimatedPrice: 8000, actualPrice: null, estimatedDate: '2027-03-10' }, fields || {});
  return { h, p };
}
// Totals with the project minus totals without it, so the starter budget's
// own numbers don't matter.
function weekDelta(h, weekKey){
  const withIt = plain(h.app.weekTotals(weekKey));
  const saved = h.get('state').futureProjects;
  h.get('state').futureProjects = [];
  const without = plain(h.app.weekTotals(weekKey));
  h.get('state').futureProjects = saved;
  return { est: withIt.estExpense - without.estExpense, act: withIt.actExpense - without.actExpense };
}

describe('which week a project lands in', () => {
  test('a Wednesday lands in the week ending that Friday', () => {
    const { h } = setUp({ estimatedDate: '2027-03-10' });
    assert.deepEqual(plain(h.app.projectsForWeek('2027-03-12').map(p => p.title)), ['New roof']);
    assert.equal(h.app.projectsForWeek('2027-03-05').length, 0);
    assert.equal(h.app.projectsForWeek('2027-03-19').length, 0);
  });
  test('a Friday lands in its own week', () => {
    const { h } = setUp({ estimatedDate: '2027-03-12' });
    assert.equal(h.app.projectsForWeek('2027-03-12').length, 1);
  });
  test('a Saturday starts the next week', () => {
    const { h } = setUp({ estimatedDate: '2027-03-13' });
    assert.equal(h.app.projectsForWeek('2027-03-12').length, 0);
    assert.equal(h.app.projectsForWeek('2027-03-19').length, 1);
  });
});

describe('which projects count', () => {
  for (const status of ['someday', 'planning']) {
    test(`${status} stays off the calendar`, () => {
      const { h } = setUp({ status });
      assert.deepEqual(weekDelta(h, '2027-03-12'), { est: 0, act: 0 });
    });
  }
  test('In Progress counts as planned but not yet paid', () => {
    const { h } = setUp();
    assert.deepEqual(weekDelta(h, '2027-03-12'), { est: 8000, act: 0 });
  });
  test('Complete counts as planned and paid', () => {
    const { h } = setUp({ status: 'complete' });
    assert.deepEqual(weekDelta(h, '2027-03-12'), { est: 8000, act: 8000 });
  });
  test('no date means it is not on the calendar anywhere', () => {
    const { h } = setUp({ estimatedDate: null });
    assert.equal(h.app.projectOnCalendar(h.get('state').futureProjects[0]), false);
    assert.deepEqual(weekDelta(h, '2027-03-12'), { est: 0, act: 0 });
  });
  test('moving it back to Planning takes it off again', () => {
    const { h, p } = setUp();
    h.app.setFutureProjectStatus(p.id, 'planning');
    assert.deepEqual(weekDelta(h, '2027-03-12'), { est: 0, act: 0 });
  });
  test('deleting it takes it off', () => {
    const { h, p } = setUp();
    h.app.removeFutureProject(p.id);
    assert.equal(h.app.projectsForWeek('2027-03-12').length, 0);
  });
  test('changing its date moves it', () => {
    const { h, p } = setUp();
    h.app.setFutureProjectDate(p.id, '2027-03-24');
    assert.equal(h.app.projectsForWeek('2027-03-12').length, 0);
    assert.equal(h.app.projectsForWeek('2027-03-26').length, 1);
  });
});

describe('the amount used', () => {
  test('Est. price when there is no Actual price', () => {
    const { h } = setUp({ estimatedPrice: 8000, actualPrice: null });
    assert.equal(weekDelta(h, '2027-03-12').est, 8000);
  });
  test('Actual price wins when entered', () => {
    const { h } = setUp({ estimatedPrice: 8000, actualPrice: 9250 });
    assert.equal(weekDelta(h, '2027-03-12').est, 9250);
  });
  test('an Actual price of 0 is respected, not treated as blank', () => {
    const { h } = setUp({ estimatedPrice: 8000, actualPrice: 0 });
    assert.equal(weekDelta(h, '2027-03-12').est, 0);
  });
  test('no prices at all counts as $0', () => {
    const { h } = setUp({ estimatedPrice: null, actualPrice: null });
    assert.equal(weekDelta(h, '2027-03-12').est, 0);
  });
});

describe('monthly totals and forecast', () => {
  test('counts in the month holding its week', () => {
    const { h } = setUp();
    const withIt = h.app.monthTotals('2027-03').estExpense;
    h.get('state').futureProjects = [];
    assert.equal(withIt - h.app.monthTotals('2027-03').estExpense, 8000);
  });
  test('a date late in a month whose week ends next month counts in next month, like every other expense', () => {
    const { h } = setUp({ estimatedDate: '2027-03-30' }); // week ends Fri Apr 2
    const march = h.app.monthTotals('2027-03').estExpense, april = h.app.monthTotals('2027-04').estExpense;
    h.get('state').futureProjects = [];
    assert.equal(march - h.app.monthTotals('2027-03').estExpense, 0);
    assert.equal(april - h.app.monthTotals('2027-04').estExpense, 8000);
  });
  test('lowers the forecast from its month on, and not before', () => {
    const today = new Date();
    const target = new Date(today.getFullYear(), today.getMonth() + 2, 10);
    const { h } = setUp({ estimatedDate: h0Key(target) });
    const withIt = plain(h.app.projectFutureMonths(6));
    h.get('state').futureProjects = [];
    const without = plain(h.app.projectFutureMonths(6));
    const diffs = withIt.map((m, i) => without[i].balance - m.balance);
    assert.deepEqual(diffs, [0, 0, 8000, 8000, 8000, 8000]);
  });
  test('the dashboard counts In Progress as unpaid and Complete as paid this month', () => {
    const today = new Date();
    const mk = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    // pick a date whose week ends inside this month
    const friday = h0FridaysIn(today)[0];
    const { h, p } = setUp({ estimatedDate: h0Key(friday) });
    const base = () => { const saved = h.get('state').futureProjects; h.get('state').futureProjects = []; const r = plain(h.app.monthExpensePaidStatus(mk)); h.get('state').futureProjects = saved; return r; };
    let r = plain(h.app.monthExpensePaidStatus(mk)), b = base();
    assert.deepEqual({ unpaid: r.unpaid - b.unpaid, paid: r.paid - b.paid }, { unpaid: 8000, paid: 0 });
    p.status = 'complete';
    r = plain(h.app.monthExpensePaidStatus(mk)); b = base();
    assert.deepEqual({ unpaid: r.unpaid - b.unpaid, paid: r.paid - b.paid }, { unpaid: 0, paid: 8000 });
  });
});

describe('what you see', () => {
  test('the Weekly tab lists it under Projects, read-only', () => {
    const { h } = setUp();
    h.set('currentWeekKey', '2027-03-12');
    h.app.renderWeekly();
    const html = h.app.document.getElementById('week-expense').innerHTML;
    assert.match(html, /Projects<\/div>/);
    assert.match(html, /New roof/);
    assert.match(html, /\$8,000/);
    assert.match(html, /disabled/);
  });
  test('the Weekly tab shows nothing extra in a week without projects', () => {
    const { h } = setUp();
    h.set('currentWeekKey', '2027-03-19');
    h.app.renderWeekly();
    assert.doesNotMatch(h.app.document.getElementById('week-expense').innerHTML, /cat-row-project/);
  });
  test('the Monthly grid has a row for it with the amount in its week', () => {
    const { h } = setUp();
    h.set('currentMonthKey', '2027-03');
    h.app.renderMonthly();
    const html = h.app.document.getElementById('mo-grid').innerHTML;
    assert.match(html, /New roof/);
    assert.match(html, /data-week="2027-03-12"[^>]*>\$8,000<\/td>/);
  });
  test('the calendar shows it on the exact day picked', () => {
    const { h } = setUp();
    const items = plain(h.app.dueItemsForDay(2027, 2, 10));
    assert.deepEqual(items.filter(i => i.name === 'New roof'), [{ kind: 'expense', name: 'New roof', amount: 8000 }]);
    assert.equal(plain(h.app.dueItemsForDay(2027, 2, 11)).filter(i => i.name === 'New roof').length, 0);
  });
  test('the week is flagged as having something unpaid until it is Complete', () => {
    const { h, p } = setUp();
    assert.equal(h.app.weekHasUnpaidExpense('2027-03-12'), true);
    p.status = 'complete';
    const saved = h.get('state').futureProjects; h.get('state').futureProjects = [];
    const baseline = h.app.weekHasUnpaidExpense('2027-03-12');
    h.get('state').futureProjects = saved;
    assert.equal(h.app.weekHasUnpaidExpense('2027-03-12'), baseline);
  });
  test('a title with quotes or tags is shown safely everywhere', () => {
    const { h } = setUp({ title: 'Deck "phase 2" <b>' });
    h.set('currentWeekKey', '2027-03-12'); h.app.renderWeekly();
    h.set('currentMonthKey', '2027-03'); h.app.renderMonthly();
    for (const id of ['week-expense', 'mo-grid', 'mo-calendar']) {
      const html = h.app.document.getElementById(id).innerHTML;
      assert.match(html, /Deck &quot;phase 2&quot; &lt;b&gt;/, `${id} should show the escaped title`);
      assert.doesNotMatch(html, /<b>|"phase/, id);
    }
  });
  test('the Date field asks for a date when In Progress has none', () => {
    const { h } = setUp({ estimatedDate: null });
    h.app.renderProjects();
    assert.match(h.app.document.getElementById('projects-list').innerHTML, /required title="Add a date/);
  });
  test('the Date field is not required for Planning', () => {
    const { h } = setUp({ status: 'planning', estimatedDate: null });
    h.app.renderProjects();
    assert.doesNotMatch(h.app.document.getElementById('projects-list').innerHTML, /required/);
  });
  test('Summary leaves projects out and says so', () => {
    const { h } = setUp();
    const before = plain(h.app.budgetSnapshot());
    h.get('state').futureProjects = [];
    assert.deepEqual(plain(h.app.budgetSnapshot()), before, 'projects must not change the typical-month numbers');
    const { h: h2 } = setUp();
    h2.app.renderSummary();
    assert.match(h2.app.document.getElementById('summary-body').innerHTML, /Projects aren't included here/);
  });
});

describe('saved data', () => {
  test('nothing new is stored: the project keeps its usual fields and no week entry is created for it', () => {
    const { h } = setUp();
    h.app.weekTotals('2027-03-12');
    h.app.saveState();
    const saved = JSON.parse(h.localStorage.getItem(STORAGE_KEY));
    assert.deepEqual(Object.keys(saved.futureProjects[0]).sort(), ['actualPrice', 'estimatedDate', 'estimatedPrice', 'id', 'order', 'priority', 'status', 'title', 'type']);
    assert.deepEqual(Object.keys(saved.weeks['2027-03-12'].expense).filter(k => k.startsWith('proj_')), []);
  });
});

function h0Key(d){ return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function h0FridaysIn(d){
  const out = [];
  for (let day = new Date(d.getFullYear(), d.getMonth(), 1); day.getMonth() === d.getMonth(); day.setDate(day.getDate() + 1)) if (day.getDay() === 5) out.push(new Date(day));
  return out;
}
