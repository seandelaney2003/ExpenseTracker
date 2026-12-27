# Expense Tracker — User Guide

A self-contained, offline-first budgeting app that tracks income and expenses week by week, ending every **Friday**, and rolls those weeks up into monthly and yearly views. It runs entirely in the browser — no account, no server, no internet connection required after the page loads.

This guide explains how the tool works and how a new user should set it up and use it day to day.

---

## 1. What this tool is

- Two self-contained HTML files — open either in any modern browser (desktop or mobile) and it runs. No installation, no login, no build step.
  - **`home.html`** — the introduction/landing page: what the tool is, how it works, and a link into the app.
  - **`guide.html`** — the illustrated User Guide for buyers: a Quick start at the top, then benefits, a workflow diagram, step-by-step setup, every tab explained, backups, FAQ and glossary. Opened from the **Guide** button in the app's top bar and the welcome page. Its pictures live in **`guide-images/`**. A **Listen** button reads the guide aloud in a natural recorded voice ("Heart") that ships with the app in **`guide-audio/`** (offline, nothing sent anywhere): the paragraph being read is outlined, the spoken word is highlighted, and the page scrolls to follow along. The player at the bottom has play/pause, previous/next paragraph, stop, speed and voice; the Voice menu also offers the computer's own voices. Clicking any paragraph reads from there, and **Esc** stops. A paragraph with no recording (for example, one edited since the last recording) is read by the computer's voice instead.
- **Re-recording the narration** — after editing `guide.html`, run `tools\voice\.venv\Scripts\python scripts\record-guide-audio.py` from the project folder. It re-records only the paragraphs whose text changed (each file is named after a fingerprint of its paragraph's text) and deletes recordings that are no longer used. It uses the free [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) voice model (Apache 2.0 licence, which allows commercial use) through the `kokoro-onnx` Python add-on. Both live only in `tools/voice/` on this computer: a Python environment in `tools/voice/.venv` and the 340 MB voice files in `tools/voice/models` (git-ignored, not shipped). To set them up on another computer: `python -m venv tools\voice\.venv`, then `tools\voice\.venv\Scripts\python -m pip install kokoro-onnx soundfile`, then download `kokoro-v1.0.onnx` and `voices-v1.0.bin` from the [kokoro-onnx model-files-v1.0 release](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) into `tools/voice/models`. Pronunciation fixes for the audio only (for example "$450" → "450 dollars") are in the `speakable()` function of the script.
  - **`index.html`** — the actual tracker. This is the single source of truth for the app's code — every other packaging of it (desktop, mobile) wraps this exact file rather than maintaining a separate copy.
- **Updating the guide's pictures** — after a layout change, run `node scripts/make-guide-screenshots.js` from the project folder. It opens the app in a throwaway Microsoft Edge profile with made-up sample data (dated as if today were March 17, 2027), and overwrites the pictures in `guide-images/`. Your own data is never touched. If the image sizes change, update the matching `width`/`height` in `guide.html` (`npm test` reports any picture that's missing).
- **Spanish (Español)** — the app, the welcome page and the guide all come in Spanish (neutral Latin American). The **ES / EN** button in the app's top bar (and on the welcome page) switches language and remembers the choice; the first time, the app follows the computer's language. The choice is stored separately from the budget data, so it's never part of a backup, and switching never changes any names you typed (a brand-new setup in Spanish just starts with Spanish starter names). Where things live: the app's Spanish wording is in the `STRINGS.es` list at the top of `index.html`'s script (page text is marked with `data-i18n` in the HTML, and code uses `tr('key')`); the welcome page's is in the small script near the end of `home.html`; the Spanish guide is **`guia.html`**, which shares **`guide.css`** and the read-aloud player **`guide-reader.js`** with `guide.html`. Spanish screenshots: `node scripts/make-guide-screenshots.js es` (into `guide-images-es/`). Spanish narration (voice "Dora"): `tools\voice\.venv\Scripts\python scripts\record-guide-audio.py --lang es` (into `guia-audio/`). `npm test` checks that every English phrase has a Spanish version and that no English is left on any screen. **Have a native Spanish speaker review the wording before selling.**
- **`desktop-app/`** — packages `index.html` as an installable Windows/Mac/Linux desktop app (via Tauri). Not needed to just use the tracker in a browser. See `desktop-app/README.md` for build instructions — installers can be built locally, or via the included GitHub Actions workflow (recommended, and required on Windows machines with Smart App Control enabled, which blocks local Rust builds).
- All data is stored locally in the browser's `localStorage`. Nothing is sent anywhere. Data does not sync between devices or browsers automatically (see [Backing up and moving your data](#11-backing-up-and-moving-your-data)).
- Built around a simple idea: **every week ends on a Friday.** All income and expenses are organized into these Friday-ending weeks, which roll up into months.
- Six tabs in the app, reached from the bottom navigation bar: **Home**, **Weekly**, **Monthly**, **Budget**, **Summary**, **Projects**.

---

## 2. Downloading and installing

There are two ways to use the app — pick whichever fits:

- **No install** — just open `index.html` in any modern browser. That's the whole app; nothing to download or set up.
- **Desktop app** — an installable Windows/Mac/Linux version of the exact same app, with its own icon and window (built with [Tauri](https://tauri.app)).

### Getting the desktop app

1. Go to the [Releases page](https://github.com/seandelaney2003/ExpenseTracker/releases) and open the **latest release** (the one at the top).
2. Under **Assets**, download the file for your OS:

   | OS | File | Notes |
   | --- | --- | --- |
   | Windows | `Expense.Tracker_<version>_x64-setup.exe` | The standard installer — use this one. |
   | Windows | `Expense.Tracker_<version>_x64_en-US.msi` | Alternative installer format (same app). |
   | macOS | `Expense.Tracker_<version>_aarch64.dmg` | Apple Silicon (M1/M2/M3/M4) Macs only — current builds don't cover Intel Macs. |
   | Linux | `Expense.Tracker_<version>_amd64.AppImage` | Portable — no install needed, see below. |
   | Linux | `Expense.Tracker_<version>_amd64.deb` | For Debian/Ubuntu-based distros. |

3. Install it:
   - **Windows** — run the downloaded `.exe` (or `.msi`) and follow the installer.
   - **macOS** — open the `.dmg` and drag **Expense Tracker** into **Applications**.
   - **Linux (AppImage)** — make it executable and run it directly: `chmod +x Expense.Tracker_*.AppImage && ./Expense.Tracker_*.AppImage`
   - **Linux (.deb)** — `sudo apt install ./Expense.Tracker_*.deb` (or `sudo dpkg -i`).
4. Launch it. The first time, it opens to an intro screen — tap **Open the Tracker** to get into the app itself. After that, it remembers you've already been through it and opens straight to the tracker on every future launch. (You can still get back to the intro/guide page anytime via the **?** button in the app's header.)

### A warning you'll probably see the first time

The app isn't code-signed yet, so both the browser download and the OS may flag it the first time — this is expected, not a sign anything is actually wrong:

- **Browser download blocked** ("Dangerous download blocked" in Chrome/Edge) — click the download in your browser's download bar/menu and choose **Keep** / **Download anyway**.
- **Windows SmartScreen** ("Windows protected your PC") — click **More info**, then **Run anyway**.
- **macOS Gatekeeper** ("can't be opened because Apple cannot check it for malicious software") — right-click (Control-click) the app in Applications, choose **Open**, then confirm **Open** in the dialog. Only needed the first time.

---

## 3. Core concepts

These ideas show up across every tab, so understanding them first makes the rest of the app self-explanatory.

### Categories
Every income source and every expense is a **category** (e.g. "Paycheck 1," "Mortgage," "Streaming"). Categories are created and configured on the **Budget** tab.

### Recurring vs. Variable
Each category is either:
- **Recurring** — you set one amount, and it applies automatically going forward. You choose how often it repeats (see Frequency, below).
- **Variable** — turn "Recurring" off for anything that changes every time (e.g. balancing your checking account manually). Variable categories have no default amount; you type a fresh number each period.

### Frequency (recurring categories only)
A recurring category can repeat:
- **Weekly** — every Friday
- **Biweekly** — every other Friday, counted from a date you pick
- **Monthly** — a specific Friday of the month (1st, 2nd, 3rd, 4th, or last)
- **Quarterly** — the same "which Friday" rule, but only once every 3 months, starting from a month you choose
- **Bi-annually** — same, but every 6 months
- **Yearly** — same, but once every 12 months

Weeks where a category isn't scheduled to happen plan for **$0** automatically. If you know a specific week will be different anyway (an extra payment, a skipped bill), you can still type an amount into that one week — that single week's number always wins over the recurring plan.

### Checking things off
Every income and expense line has a checkbox next to it, in both the Weekly view and the Monthly spreadsheet. Checking a box means "this actually happened." The moment you check it, the app **freezes** the amount as the actual value for that week — so if you later change the recurring plan amount in Budget, weeks you've already checked off won't silently change. You can still type a different **Actual** amount if what really happened doesn't match the plan (in the Weekly tab).

### Accounts vs. Categories
There are two separate things being tracked:
- **Categories** (Income/Expense) — the money flowing in and out each week.
- **Accounts** — your actual balances. Out of the box there are six: **Checking, Savings, Other Bank, Credit Card 1, Credit Card 2, Other**, but the list is fully yours to edit in the Budget tab — rename any of them, add new ones (a second savings account, a loan, another card), or remove ones you don't use. These are updated whenever you check your real bank/card balances, not every week necessarily. Any account marked **Debt** is treated as money owed — just type what you owe as a plain number (e.g. `450`); the app always makes it negative automatically, so you never need to type a minus sign.

### Due day
Any category (income or expense) can have an optional **Due day** (1–31) — a reference reminder for when it actually lands in real life, independent of which Friday it's budgeted under. It shows as a small badge next to the category name, and on the Monthly calendar it appears on that specific day of the month.

### Groups
Expense categories are organized into groups (Housing, Utilities, Transportation, Food, Insurance, Subscriptions, Childcare, Savings, Personal, Other) so a long list stays easy to scan. Change a category's group anytime in Budget.

---

## 4. The Home tab

The dashboard, meant to be checked at a glance.

- **What You Have Today** — your real balances right now (every account added together; debts subtract automatically). Tap **Update Balances** to enter fresh numbers.
- **This Month** — shows *starting balance (today) → income left to collect → expenses unpaid → expenses already paid → what you'll have left after everything still due this month comes in and goes out.*
- **This Week** — the estimated net for the current week (planned income minus planned expenses) versus the actual net from items you've checked off so far.
- **Projected Balances** — a forward-looking estimate for the next several months, built from each category's own schedule (so a quarterly bill only counts in the months it's actually due).

Every card on this tab has a short explanation printed underneath it describing exactly how its numbers are calculated.

---

## 5. The Weekly tab

A single week at a time, laid out as a simple checklist.

- **Income** and **Expenses**, each showing every category with a checkbox, a **Plan** amount, and an **Actual** amount.
- **Tick all**: the box at the top of the Income list and the Expenses list (next to "Category") ticks every item scheduled that week in one go, locking in each one's amount exactly like ticking it by hand. Click it again to untick them all. It shows a tick when everything is done, a dash when only some are, and is greyed out if nothing is scheduled. Items not scheduled that week (a faded $0) and projects are left alone.
- Expense categories are grouped under headers, same as Budget.
- A small badge next to a category name shows its **Due day** and/or its **frequency** if it isn't the default (Monthly).
- At the bottom, an **Account Balance Snapshot** — enter your real balances as of this Friday. This is the same data shown everywhere else; updating it here updates Home, Monthly, and Budget too.
- Use the arrows at the top to move week to week, or **Jump to current week**.

## 6. The Monthly tab

The most detailed view, in two parts.

### Calendar
A full month grid. Every day can show items due that day:
- **Individual days** show each due item's amount **separately**, small and un-added (e.g. two bills due the same day show as two small numbers, not one combined total). Hover or tap the day to see the full list plus its total in a tooltip.
- **Fridays** show your whole week's total, genuinely added up, marked with **Σ** so it's unmistakably a sum rather than an individual item.
- An **amber dot** on a Friday means that week has an unpaid expense. A **green dot** means something is also specifically due that exact day.
- Tap any day to jump straight down to that week in the spreadsheet below.
- Tap the **ⓘ** icon in the corner of the calendar card for a built-in explanation of all of the above.

### Spreadsheet view
A grid: categories down the side, the month's Fridays across the top, grouped under **Income** and **Expenses** (with expense sub-groups), ending in **Net Total** and **Running Balance** rows.
- Check items off directly in the grid, same as the Weekly tab.
- Amber cells are unpaid expenses that need attention.
- A green-outlined cell with a ↺ button means that week's amount was manually changed from the recurring plan — tap ↺ to revert it.

Above the grid, a summary card shows Starting balance, Estimated ending balance, Actual balance, and Variance for the month, with its own explanation underneath.

## 7. The Budget tab

Where everything is configured.

- **Accounts** — quick-entry boxes for each account, always for the current week. **Double-click** an account's name (or tap the pencil icon) to rename it, tap **+ Add account** to create a new one, toggle **Debt** if it's a balance owed (a card, a loan), and use the **×** button to remove one you don't need.
- **Income Categories** and **Expense Categories** — add, rename, delete, and configure every category:
  - **Recurring** toggle
  - **$ amount**
  - **Due day**
  - **Frequency** (and its supporting controls — which Friday, biweekly anchor date, starting month)
  - **Group** (expenses only)
- **Data** — **Export backup** (downloads a JSON file of everything), **Import backup** (restores from one), and **Reset all data** (wipes the browser's copy — export first if you want to keep it).

### A note on category names
Category names are locked by default to prevent accidental edits. **Double-click** the name (or tap the pencil icon) to unlock it for renaming; it saves automatically when you tap away or press Enter.

---

## 8. The Summary tab

A one-screen snapshot of your Budget, with charts. There's nothing to fill in: it reads what you entered in Budget and updates each time you open it.

- **Your average month**: income, spending, savings, and what's left over (or how far short you are), with yearly totals.
- **What you spend money on**: a ring chart of your expense groups. Point at a slice to see its amount. With more than six groups, the smallest are combined as "Everything else".
- **Biggest expenses**: your six largest bills.
- **Full breakdown**: every group per month, per year, and as a share of your income ("Of pay"). Click a group to see the bills inside it.
- **Where your income comes from** and **Accounts**: your income sources and latest balances.

How it counts:

- It shows what you **plan** to spend. It doesn't use what you ticked or typed in Weekly and Monthly.
- It shows an **average** month. A $1,200 yearly bill counts as $100 a month, and a weekly amount counts 52 times a year, so it won't match every month on Home or Monthly.
- Anything in the **Savings** group counts as savings, not spending.
- Items with **Rec** switched off have no regular amount, so they're left out and listed at the bottom.

---

## 9. The Future Projects tab

A list for things you're thinking about or working on — a renovation, a trip, anything you don't want to forget. While a project is Someday/Maybe or Planning it stays here and doesn't touch your money. Once it's **In Progress**, it becomes an expense on its date (see *Projects on your calendar* below).

- Tap **+ Add project** to create one.
- **Double-click** the title (or tap the pencil icon) to rename it, same as category and account names.
- **Type** — pick from **Home Improvement**, **Vacation**, **Vehicle**, **Rental Property**, or **Other**, or just type your own — anything you type is remembered and offered as a suggestion on every other project too. Made one by accident? Click **Manage types** above the list and hit the **×** on it. If any projects are using it you'll be asked first, and their Type is cleared.
- **Status** — a dropdown: **Someday/Maybe**, **Planning**, **In Progress**, or **Complete**. Marking a project Complete gives its title a strikethrough so finished projects stay visible but clearly out of the way.
- **Est.** and **Actual** — optional whole-dollar price fields, so you can compare what you guessed a project would cost against what it actually ran.
- **Date** — an optional estimated date for the project. An In Progress or Complete project without a date isn't counted anywhere, so its Date field is outlined in amber until you fill it in.
- Use the **×** button to remove one you no longer want to track.

**Projects on your calendar.** Set a project to **In Progress** and give it a date, and it's counted as an expense:

- It appears on that exact day in the **Monthly** calendar, and under **Projects** in the **Weekly** tab and the Monthly spreadsheet.
- It's included in that week's and month's totals, **Expenses Unpaid** on Home, and your **forecast**.
- The amount is the **Actual** price if you've entered one, otherwise the **Est.** price.
- **In Progress** means not paid yet. **Complete** means paid: it moves to **Expenses Paid** and counts in the Actual columns.
- Move it back to Someday/Maybe or Planning, or delete it, and it comes off the calendar.
- Like everything else in the app, it belongs to the week ending on the Friday on or after its date. So a project dated Tuesday the 30th can count in next month's totals.
- To change it, edit it here. In Weekly and Monthly it's shown read-only.
- **Summary** leaves projects out, because it shows a typical month.
- **Watch for double counting.** If you also have a Budget line for the same spending (for example "Home projects"), both will count.

Widen the window and each project collapses onto a single line, turning the list into a table you can scan a column at a time. In a narrow window the fields wrap underneath the title instead.

**Keyboard entry.** Fields tab in a natural left-to-right order: Title, Type, Status, Estimated price, Actual price, Date. Press **Tab** from the Date field of the last project in the list and a new project is added automatically with its title ready to type — so a whole list can be typed in without reaching for the mouse. This only kicks in when no filter is hiding where the new project would land.

**Priority and drag-to-reorder.** Every project has a priority — shown as a **#1, #2, ...** badge — that starts out matching the order you added things in. Drag the handle (⠿) on the left of a project to reorder the list into whatever order actually matters to you. Dragging only works in the default view: sorted by **Priority**, ascending, with no filter active — switching the sort or direction, or applying a filter, hides the drag handle rather than let a drag silently not do what it looks like it's doing.

**Sorting and filtering** — above the list:
- **Sort by** any field (Priority, Date added, Title, Status, Estimated price, Actual price, Estimated date), with a button next to it to flip between ascending and descending. Projects with no price or date set always sort to the end, in either direction.
- **Filter by status** with a dropdown, and **search** by title — both apply together.

---

## 10. How to fill in the information — a step-by-step first run

**Step 1 — Set up your categories (Budget tab).**
Go to Budget. The app ships with a starter set of common categories (Paycheck 1/2, Mortgage, Electric, Food/Groceries, etc.) — rename, delete, or add to them until the list matches your real bills and income sources. For each one:
1. Turn **Recurring** on if it's a stable, repeating amount; leave it off if it changes every time.
2. Enter the **$ amount** (whole dollars).
3. Pick the **frequency** (Weekly/Biweekly/Monthly/Quarterly/Bi-annually/Yearly) and the supporting detail (which Friday, which month, etc.).
4. Optionally set a **Due day** and a **Group** for expenses.

**Step 2 — Enter your starting balances (Budget tab, Accounts section, or the Update Balances button on Home).**
The starter accounts are Checking, Savings, Other Bank, Credit Card 1/2, and Other — rename, add, or remove them first if your real accounts don't match. Type in what's actually in each one; for anything marked **Debt** just enter the amount you owe (no minus sign needed).

**Step 3 — Check the Monthly spreadsheet and calendar.**
With categories and their schedules set, the whole month should already be populated with planned amounts. Skim it to make sure the numbers and timing look right — this is your budget forecast before anything has actually happened yet.

**Step 4 — The weekly/monthly routine, going forward.**
Every time you get paid or pay a bill:
1. Open **Weekly** (or the **Monthly** spreadsheet) and check the box for whatever just happened.
2. If the actual amount differs from the plan, type the real number into **Actual**.
3. When you check your bank or card balance, update it — either in the Weekly tab's snapshot, the Budget Accounts section, or the **Update Balances** button on Home.
4. Check **Home** anytime for the current picture: what you have today, what's left to collect and pay this month, and where you're projected to land.

That's the entire loop: set it up once, then check boxes and update balances as life happens. The app does the adding, subtracting, and forecasting.

---

## 11. Backing up and moving your data

Because everything lives in the browser's local storage, it is tied to **one browser on one device**. To move data to a new device, a different browser, or just keep a safety copy:

1. Budget tab → **Export backup**. This downloads a `.json` file with everything.
2. On the new device/browser, open the app, go to Budget tab → **Import backup**, and select that file.

There is no automatic cloud sync. Export regularly if the data matters to you.

---

## 12. Good to know

- All dollar amounts are whole dollars — no cents. Every dollar field shows a `$` prefix and has no spinner arrows; type the number directly.
- Pressing Tab moves between fields in order, the same as any form.
- The app works fully offline once the page has loaded once.
- It's a single HTML file with no external dependencies, so it's easy to host anywhere (a static file host, a USB drive, a local folder) or wrap in a lightweight mobile app shell later.
- The dark, green color theme is fixed — it always looks the same regardless of a device's light/dark system setting, so it looks identical on every computer it's installed on.
