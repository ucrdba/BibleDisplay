# Yearly reading plan — design

Date: 2026-12-26. Status: design approved in chat; this spec awaits the user's review.

## Goal

Read the whole Bible in a year: the app shows today's reading, opens it, and keeps the days that are ticked off. The plan
can also be printed, as a clean copy for the class.

Decided with the user: a choice of two orders; both for the user's own reading and to print; real dates from any starting
day, with a button to move the unread days on; every day, or one free day a week.

## Out of scope

Reminders; several plans at once; plans shorter than a year or of part of the Bible; the order events happened in; the plan
on the class display; following the plan by audio on its own (the audio bar plays an opened chapter as always).

## The readings

- A plan has **365 readings**, or **313** with a free day each week. Either way it takes 365 days when none is missed. In a
  leap year it ends a day before the year does.
- **Old and New Testament together:** each day has a passage from each, both in Bible order.
- **Straight through:** Genesis to Revelation.
- The chapters are shared out so that the days are as equal as possible in **words**, in order, with none left out or read
  twice. Measured on the app's Bible: nearly every day takes 9 to 13 minutes at 200 words a minute, or 10 to 15 with a free
  day; the longest is 17.
- Chapters stay whole, with one exception. The New Testament has 260 chapters, fewer than the days, so in the "together"
  order its longest chapters are read over two days (105 of them, or 53 with a free day). The cut is after the verse that
  passes half the chapter's words: "Matthew 25:1-25", then "Matthew 25:26-46".
- A reading is written as short references, one for each book: "Genesis 1-2", "Matthew 1".
- The same choices always give the same readings. A started plan keeps its own copy of its readings and dates, so a later
  version of the app can never change a plan someone is following.

## The Plan tab

**Plan** is the third tab in Lists, after Lesson and Recent, also when Lists is in its own window.

### No plan yet

- **Order**, **Start on** (a date) and **Free day** (None, Sunday … Saturday; None at first). The suggested date is today on
  January 1, otherwise the next January 1. Any date may be chosen, past ones too.
- One line says what it gives: "365 readings, January 1 to December 31, 2027. About 11 minutes a day."
- **Start plan** and **Print plan…**. Printing does not start a plan.
- If the start date is the free day, the first reading is the day after.

### Following a plan

- At the top, **Today** with the date, today's passages and a tick, **Read**. A free day says "Free day" and names the next
  reading. Before the start it says when the plan begins. After the last reading: "You have read the whole Bible."
- Progress: "41 of 365 read".
- **Behind** is the number of unread readings dated before today: "3 days behind", with **Go to the first one** and **Move the
  unread days to start today**. Nothing is said when none are.
- Below, the whole year by month: each day's date, its passages and its tick. The current month is open and the others are
  folded; today is marked. The tab opens at the top, with today's reading in view. Any day can be ticked or unticked, also ahead of time.
- A day has **one tick for all its passages**.
- A click on a passage opens its first chapter in the reading window, in Chapter view, at its first verse. **It never changes
  what the class sees.** It does not go into Recent, and it does not tick the day.
- The day changes at midnight without a restart.
- **Move the unread days to start today** gives the unread readings, in order, the dates from today on, skipping free days.
  Days already read keep their dates. A line says when the plan now ends, with **Undo** until something else changes.
- **New plan…** asks first: "Start a new plan? Your 41 ticks will be cleared." with **New plan** and **Cancel**. Then the
  choices above are shown, with **Cancel** still keeping the old plan until **Start plan**.

## Printing

**Print plan…** opens a small window like Export for lessons:

- **Title** ("Bible reading plan" at first, up to 100 characters, remembered), such as the church's name.
- **Show** dates, or day numbers ("Day 1"). With day numbers a free day is not mentioned, as there are no weekdays.
- **Word** or **PDF**, and **Open it when saved**, remembered for the session. The file is printed from there.
- It prints the plan being followed, or the one chosen on the tab before a plan is started. **No ticks are ever printed**: every
  reading has an empty box.
- For a plan being followed the dates are the ones it began with, not moved ones: a printed copy is for others.
- Letter pages, black on white, three columns, one line for a reading (its box, date, passages), and month headings with the
  year. With day numbers the headings are "Days 1-30" and so on. A month heading never stands alone at the foot of a column.
  About 4 pages. If a line is too long it wraps under its passages.
- The suggested file name is the title. "Saved: …" and errors are as for lesson export.

## How it is built

- `src/shared/readingPlan.ts` (pure): the choices, sharing out the chapters, dates, behind, moving, reading a kept plan
  safely. It is given the number of words in each verse; it does not read the Bible itself.
- The main process counts the words once when a plan is first asked for, and makes the plan. Two calls: `makePlan(choices)`
  and `exportPlan(request)`; `getPlan` and `setPlan` keep the one being followed in the `settings` table under `readingPlan`.
  A kept plan that cannot be read is treated as none, and its text is left in the database until a new plan is started.
- `src/main/planExport/`: PDF with pdfkit and Word with docx, sharing how a file is asked for, saved and opened with lesson
  export.
- `src/renderer/src/control/`: `usePlan.ts`, `PlanPanel.tsx`, `PlanPrintDialog.tsx`, `plan.css`. `ListTabs` gets the tab.
- Dates are kept as `YYYY-MM-DD` and counted as calendar days in the computer's own time zone, so daylight saving time can
  never skip or double a day.

## If something goes wrong

- The plan cannot be made: "Couldn't make the plan." with **Retry**.
- A tick that cannot be saved: "Couldn't save your plan." stays until a later save works; the ticks on screen are kept.
- The print file cannot be saved: "Could not save: …", as for lessons.

## Tests

- **Readings**, on the real Bible, for both orders with and without a free day: every verse once, in order; 365 and 313
  readings; no empty day; no day over 18 minutes; in "together" both testaments every day; the same result twice; the number
  of New Testament chapters over two days.
- **Dates**: leap years, a start on the free day, both daylight saving changes, any start day, behind, moving with ticks
  scattered about, moving on a free day, before the start, after the end.
- **Kept plan**: there and back unchanged; damaged data gives no plan and is not overwritten.
- **Files**: every reading once in the Word and PDF text; dates or day numbers; the title; never a tick; at most 5 pages.
- **Window**: starting, ticking, behind, moving and undo, a new plan asks first, midnight, and that opening a passage while
  presenting does not change the display.
- **Real app**: start a plan, tick, restart, still there; open a passage; save both kinds of file and read them back. The
  printed pages are looked at, in Word too.

## Help

A "Yearly reading plan" part in Help, a line in the README, and the release notes of the next version.
