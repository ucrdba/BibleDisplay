# Teacher view — design

Date: 2026-12-26. Status: design approved in chat; this spec awaits the user's review.

## Goal

While presenting, the teacher sees one screen that can be read at a glance while standing: what the class sees, the step's
private note in large letters, what comes next in the lesson, and the time.

Decided with the user: it fills the study window (not a window of its own); Esc goes back, and **/** goes straight to the
verse box; "next" is the next step of the lesson, and the display keeps showing whole passages as it does now; the clock
shows the time of day and the minutes left until an end time.

## Out of scope

One verse at a time on the display; a teacher view in its own window or on a third monitor; writing or changing notes in it;
showing the private notes on verses; a stopwatch; sounds.

## Opening and closing

- While presenting, **Teacher view** is in the bar with **Send to display** and **Blank**. **T** opens it too, when nothing is
  being typed. Without presenting there is no button and T does nothing.
- It fills the study window. Maximize that window to fill the screen; the app does not do so itself.
- Its keys and buttons that go back, and what they do:

| | Study window | The class |
|---|---|---|
| **Esc**, or **Back to study window** | As it was left; nothing is cleared | No change |
| **/** | The same, with the cursor in the verse box and its text selected | No change |

- After that, Esc in the study window works as it does today: once clears, twice goes into the verse box. The Esc that closes
  the teacher view does not count as the first of the two.
- If presenting ends for any reason (the display is closed), the study window comes back.
- It is closed whenever the app starts or presenting starts. It is never opened by itself.
- While practicing a memory verse with the class it cannot be opened: that has its own controls.

The study window behind it is kept as it is, not rebuilt: its scroll places, the audio, unsaved typing and pop-out windows all
stay. It cannot be clicked, tabbed into or read by a screen reader meanwhile.

## What it shows

**Top line:** the time, the time left, and "Step 3 of 8 · " with the lesson's title.

**The class sees** (left, a little under half): the same live picture as in the Display section, larger, with what is on the
display named under it. It shows a blanked display as blank, with the word "Blank". The wheel and its scrollbar scroll the
display.

**My note** (right, top, the larger part): the current step's note, starting at 28 pixels, with its line breaks. **A− A+**
beside its heading change its size from 18 to 72, and it is remembered. A long note scrolls. Without a note: "No note for this
step". A step that cannot be shown gives its warning here, as the strip does today.

**Next** (right, bottom): the next step's reference and the beginning of its verses, as many lines as fit; for a map, its name
and a small picture. A step that cannot be shown gives its warning, so the teacher knows before getting there. On the last
step: "Last step". Before the first step is taught: the first step, and under My note
the note about the whole lesson.

**Bottom line:** Previous, Next, Blank, ▲ ▼, A− A+ (the display's text size) and Back to study window. Stop is not here, so
that it cannot be hit by mistake.

- If the teacher shows something that is not in the lesson, the picture shows it. The note and the next step stay, so N
  carries on from there.
- Without a lesson, or with an empty one, the note and next step are left out and the picture has the whole width.
- In a window too narrow for two columns (under 900 pixels), they go one under the other and the page scrolls.
- It uses the study window's light or dark look.

## Keys in it

| Key | Does |
|---|---|
| N, P, and Page Down / Page Up (a clicker, if on in Settings) | Next and previous step, as now |
| ↑ ↓ Home End | Scroll the **display** (in the study window they scroll the text) |
| Page Down / Page Up, when they do not step the lesson | Scroll the display a page |
| Ctrl + and Ctrl − | The size of the note |
| B, Ctrl+Space | Blank; play or pause the audio, as now |
| Esc, / | Back, as above |
| Ctrl+F, F1 | Back to the study window, then as now |
| Ctrl+Enter | Nothing: what would be sent is out of sight |

Going to a step does what it does today, so the class sees it at once even with Follow off, and the study window behind has it
open. A button that was clicked does not keep the focus, so the keys go on working.

## The clock

- The time of day, large, in the usual way for the app's language (10:22 AM).
- Beside it, **Set when class ends**, or once set, "23 minutes left". A click opens a small box with a time and **Clear**.
  Enter or a click elsewhere keeps the time, and Esc closes the box only.
- Minutes are rounded up: "1 minute left" lasts until the end time. For the last 5 minutes it changes color and is bold.
  At the end time it says "Class is over"; from one minute after, "3 minutes over". The words change too, so the color is never the only sign.
- The end time is remembered as a time of day. As it is kept from week to week, the time left shows only from 3 hours before
  it to 1 hour after it; otherwise it shows "Class ends 10:45". A class over midnight works.
- It is right after the computer sleeps or its clock is changed, since it is worked out from the time each time, never counted.

## How it is built

- `src/shared/classClock.ts`: pure rules. The end time and the time now give the words to show, and whether it is nearly over.
- `src/shared/studyPrefs.ts`: `classEnds: string | null` ("10:45") and `teacherNoteSize: number`, checked when read; older
  settings get none and 28.
- `src/renderer/src/control/TeacherView.tsx` with `teacherView.css`: draws it from what it is given.
  `ClassClock.tsx`: the time, the time left and the box to set it. `useNextStep.ts`: loads the next step's verses.
- `keys.ts`: T and /, and which keys mean something else while it is open.
- `PresentBar.tsx`: the button. `ControlScreen.tsx`: whether it is open, and the study window's part made inert behind it.
- The picture is the existing `PreviewPanel`. Each one gives its Strong's word mark a name of its own, so closing the teacher
  view does not clear the mark in the Display section.
- Nothing is sent to the display by any of this. `usePresenting` stays the only code that does so.

If the next step's verses cannot be loaded, its reference still shows. A step that has changed or been moved meanwhile never
shows the verses of another.

## Testing

- **Rules:** the time left at each edge (3 hours, 5 minutes, 1 minute, the end, 1 minute and 1 hour over, midnight); bad saved
  settings; keys in and out of the teacher view, and while typing.
- **The study window:** opening and closing by button and key; only while presenting; Esc does not clear and does not count
  toward the second Esc; / goes to the box; the display is sent nothing by opening, closing or setting the clock; N, P, Blank
  and scrolling; note, next step, map, last step, missing step, off-lesson passage, no lesson; the display closing.
- **The real app**, with the display open: teach a lesson through from the teacher view and see that the display has each step; the
  words of the note and next step are in view at a common laptop size (1366 × 768); light and dark, looked at.
- Every existing test still passes, and breaking the main rules on purpose is caught.

Help, README and release notes explain it. It goes in 0.1.39.
