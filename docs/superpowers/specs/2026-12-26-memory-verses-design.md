# Memory verses — design

Date: 2026-12-26. Status: design approved in chat; this spec awaits the user's review.

## Goal

Keep a list of verses to learn by heart, and practice them by hiding a few more words at a time: alone in the study window, or
with the class on the display. The verses can be printed as cards to cut out.

Decided with the user: one list for both uses; words disappear a few at a time all through the verse, leaving blanks; the user
says how it went ("I knew it" / "Not yet") and the app chooses when a verse comes back; cards to print.

## Out of scope

Typing the verse; first letters as a hint; a printed plain list; lists for each student; several lists; reminders; dated backup
copies of the list; practice steps inside a lesson.

## The Memory tab

**Memory** is the fourth tab in Lists, after Lesson, Recent and Plan, also when Lists is in its own window. At the narrowest
column width the tabs wrap onto a second line rather than being cut off.

- **Add these verses** adds the selected passages, each as one entry. It is off when none are selected. Right-clicking verse
  text also offers **Add to memory verses**: the selected passage if the click is in one, otherwise the verse clicked.
- An entry is a verse or a passage of **up to 12 verses**. A longer one is not added: "Choose up to 12 verses at a time."
- A passage already in the list is not added again: "John 3:16 is already in your list."
- **Due today** comes first, the longest overdue at the top, then **Later**, the soonest first, each with when it is due
  ("tomorrow", "in 5 days", "March 3"). A new entry is due today. Overdue entries just stay in Due today; nothing scolds.
- A click on a reference opens it in the reading window, for the user alone: not on the display, not in Recent.
- Each entry has **Practice** and a remove button. Removing has **Undo** until something else changes.
- **Practice due verses** goes through all that are due, one after the other. **Print cards…** is described below.
- With an empty list, one line says how to add a verse.

## Hiding the words

- There are **five steps** from the whole verse to all words hidden. Each hides about a fifth of the words, spread through the
  passage. Names and the longer, telling words go first and the small ones ("the", "so") last.
- A passage of fewer than five words has as many steps as it has words.
- The same passage always hides its words in the same order. A word once hidden stays hidden at the later steps.
- A hidden word leaves a line exactly as wide as the word, so nothing moves. Punctuation, verse numbers and the reference
  stay.

## Practicing alone

- **Practice** opens a window over the study window with the reference, the verse, and **Hide more**, **Go back** and **Show
  all**. Right and Left arrow, and Page Down and Page Up, do the first two. Esc closes the window.
- **I knew it** and **Not yet** can be clicked at any step. They save the answer, then go on to the next due verse, or close
  the window when only one was opened or none is left ("Done for today").
- Closing without an answer changes nothing.

### When a verse comes back

- **I knew it** on a due verse: after 1 day, then 3, 7, 14, 30, 60 and 120 days; after that every 120 days.
- **Not yet**: tomorrow, and the waits start again from 1 day.
- **I knew it** on a verse practiced early starts the same wait again from today, without making it longer, so clicking through the list
  in one evening does not push everything months ahead.
- Days are calendar days on this computer's clock. The list changes at midnight without a restart.

## With the class

- **Practice with the class** is in the practice window. It is off, with "Click Present first", when not presenting.
- The display then shows only this passage under its reference, in the usual text style, starting with the whole verse. Words of
  Jesus and highlights keep their colors; a blank's line has the ordinary text color, so it gives nothing away.
- The user's window always shows the full text, with the words hidden from the class marked, and the step ("2 of 5").
- **Hide more**, **Go back**, **Show all** and the same keys change the display at once. Page Down and Page Up do this
  whatever the lesson setting says, and never step the lesson or scroll. Up and Down arrow scroll the display, for a passage
  that is longer than the screen. **B** still blanks the display.
- **Finish** (or Esc) puts back what was on the display before, blanked or not. If presenting stops meanwhile, practice with
  the class ends too.
- While it runs, Follow and the audio cannot change the display. Starting it pauses audio that is playing.
- **I knew it** and **Not yet** are not shown, and the user's own schedule does not change. The class never sees the list, the
  due dates or the buttons.

## Printing cards

**Print cards…** opens a small window like Print plan:

- The verses with a tick each, all ticked at first, and **Select all** / **Select none**. Save is off with none ticked.
- **Word** or **PDF**, and **Open it when saved**, remembered for the session. The file is printed from there.
- Letter pages, black on white, two columns of four cards, with thin lines to cut along. Each card has the passage and, below
  it, its reference. The text is made smaller to fit, down to 9 points.
- A passage that does not fit at 9 points gets a card across the whole width, and as tall as it needs. A card is never split
  over two pages unless it is longer than a page.
- The cards are in Bible order. No due dates or blanks are printed. The suggested file name is "Memory verses".

## How it is built

- `src/shared/memory.ts` (pure): the entries, adding and removing, the schedule, reading a kept list safely, and the order in
  which words are hidden. It uses the word finding and the word weights in `src/shared/handout.ts`.
- An entry keeps only its passage, its place in the waits and its due date. The text always comes from the Bible.
- The list is kept in the `settings` table under `memoryVerses`, with `getMemory` and `setMemory`. A kept list that cannot be
  read is treated as empty; its text is copied to `memoryVerses.damaged` before a new list is written over it.
- `DisplayState` gets an optional list of hidden words (verse key and word number). `VerseView` draws them see-through with a
  line below, which is what keeps their width.
- `usePresenting` stays the only code that tells the display what to show. It gets a way to begin, change and finish practice,
  and keeps what was shown before.
- `src/main/memoryExport/`: PDF with pdfkit and Word with docx, sharing how a file is saved and opened with the reading plan.
- `src/renderer/src/control/`: `useMemory.ts`, `MemoryPanel.tsx`, `PracticeWindow.tsx`, `CardsPrintDialog.tsx`, `memory.css`.
- The app's own words use American spelling: "Practice".

## If something goes wrong

- The list cannot be saved: "Couldn't save your memory verses." stays until a later save works; the list on screen is kept.
- A verse's text cannot be loaded: "Couldn't open the verse." with **Retry**.
- The cards cannot be saved: "Could not save: …", as for lessons.

## Tests

- **Hiding**: every word hidden once by the last step; steps nearly equal; earlier words stay hidden; the same order twice;
  small words last; passages of one to four words; words with apostrophes and hyphens; several verses.
- **Schedule**: each wait; Not yet; practicing early; overdue; both daylight saving changes; the end of a year.
- **List**: duplicates, more than 12 verses, undo, there and back unchanged, damaged data kept aside.
- **Display**: only this passage; the lines do not move from step to step; Follow, audio and the lesson keys do not change it;
  Finish puts back verses, a map, a blank screen and nothing; own practice never reaches it.
- **Files**: each ticked passage once in the Word and PDF text, with its reference; eight short verses on one page; a long
  passage whole.
- **Real app**: add, practice, answer, restart, still there; practice with the class on the real display window; save both
  kinds of file. The pictures and the printed pages are looked at, in Word too.

## Help

A "Memory verses" part in Help, a line in the README, and the release notes of the next version.
