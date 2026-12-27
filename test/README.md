# Tests

Run everything (needs only Node 20+, no installs):

```
npm test        # or:  node --test
```

CI runs this on every push to `main` and every pull request, and **the desktop
installers are not built — and no release is published — unless it passes.**

## How it works

`load-app.js` runs the **real, unmodified `<script>` from `index.html`** inside a
Node `vm` sandbox with a tiny fake browser (`dom-stub.js`: localStorage, a
do-nothing DOM, `FileReader`, `Blob`, and an optional mock of
`window.__TAURI__.core.invoke`). Nothing is copied out of the app, so the tests
can only ever pass against code that actually ships.

```js
const { loadApp, bootWith, v7Backup, plain, tick } = require('./helpers');

const h = loadApp();                     // fresh install
const h2 = bootWith(v7Backup());         // an existing user's saved data
h.app.addAccount();                      // top-level functions are on h.app
h.get('state').accounts.checking;        // top-level let/const via h.get('name')
h.localStorage._dump();                  // inspect what was persisted
```

Gotchas: compare app objects through `plain(...)` (VM objects have a different
`Object.prototype`); `await tick()` after anything deferred (renders, alerts,
FileReader, mocked Tauri promises).

## What's covered

| File | Guards against |
| --- | --- |
| `state.test.js` | Data loss on launch: load / migrate every historical schema / corrupt or unreadable data is never silently dropped / save→reload round-trips |
| `accounts.test.js` | Add / rename / remove accounts, the debt sign rule, totals, balance snapshots |
| `categories.test.js` | Weekly / biweekly / monthly / quarterly / biannual / yearly scheduling, overrides, freeze-on-check, category editing, every tab rendering |
| `import-export.test.js` | Backup import (old schemas included), export, round-trip, reset |
| `tauri-backup.test.js` | The desktop Rust-file mirror and self-healing (incl. never overwriting the backup before reading it) |
| `integrity.test.js` | JS↔Rust command names, stable app identifier + storage key, forced theme, `home.html` returning-user redirect, missing element ids / undefined handlers |
| `summary.test.js` | Summary: yearly math for every schedule (checked against the forecast), savings kept out of spending, slice folding, escaping, and that viewing it never changes data |
| `project-calendar.test.js` | Projects on the calendar: which week a date lands in (Wed/Fri/Sat), which statuses count, In Progress = unpaid vs Complete = paid, Actual-over-Est. amount, monthly totals across a month boundary, forecast, Weekly/Monthly/calendar display, title escaping, the amber Date hint, Summary unaffected, and nothing new saved |
| `guide.test.js` | User Guide: reachable from the app's top bar and the welcome page, Quick start first with five steps, every section and #link resolves, every picture exists with alt text and a size, nothing loaded from the internet, and the desktop sync step packages it |
| `weekly-tick-all.test.js` | Weekly tick all: ticks only items scheduled that week, locks in amounts, keeps typed Actuals, income and expenses separate, untick all, one save, and the header box's ticked / dash / greyed-out states |
| `spanish.test.js` | Spanish: every phrase has a translation with the same {placeholders}, every page text marked for translation has Spanish, language detection and the ES/EN switch, no English left on any tab, Spanish dates/months/schedules, and typed names and stored values never translated |
| `projects.test.js` | Future Projects: migration-safe schema change (type/priority backfill, dropping removed fields), status/type/price/date editing, sort + filter combinations, id-collision-proof adds, drag-reorder logic, Tab-to-add-a-row, every gating condition on when drag/Tab-to-add are offered |

## Known limits

This checks logic, data, and wiring. It does **not** render CSS or run a real
WebView2/WKWebView, so purely visual problems (layout, colours, off-screen
elements) and OS-level behaviour still need eyes on a real build. The fake
DOM also doesn't parse `innerHTML` into a real traversable tree, so the
pointer-drag functions that read live element positions/order
(`onProjectDragMove`, the DOM-reading half of `endProjectDrag`) can't be
exercised end-to-end here — only the pure reorder logic they call
(`reorderProjectsByIds`) and the gating logic (`projectDragEnabled`) are
covered. Drag-and-drop itself needs a hands-on check in a real build.

## When you fix a bug

Add a test that fails without the fix. Two real bugs (a `const` read before its
declaration line at startup, and a boot-time save racing the backup file) were
found by exactly this kind of test after ad-hoc checking had missed them.
