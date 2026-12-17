# Lesson playlists: design

Date: 2026-12-16. Branch: `feature/lessons` (from `main` at 0.1.17).

## 1. Why

A teacher prepares a class at home and teaches it in front of the room. Today the app can import one
list of references and click through it, but a list cannot hold maps or notes, cannot be saved back,
and has no "next" key. A lesson is an ordered list of passages and maps, each with an optional private
note, kept in its own file and stepped through with one key or a presentation clicker. A teacher can
also have any chatbot write the lesson, because the file is plain text.

## 2. Scope

In:
- Lessons replace the **Imported** list: the **Imported** tab in Lists becomes **Lesson**.
- A plain-text lesson file format (section 3); old verse-list `.txt` files open as lessons.
- Building a lesson in the app: add the selected verses or the open map, move, delete, notes, rename.
- New, Open…, Save, Save As…, **Copy AI prompt** and **Paste lesson**.
- Teaching: going to a step opens it and sends it to the display; N / P always step; Page Down /
  Page Up step while presenting, as a Settings choice ticked by default; a private note strip.
- Moving an existing imported list into a lesson on first start.
- Help, README and Settings changes.

Out (ideas for later, not built now):
- An AI built into the app (an API key or a local model). Teachers use any chatbot instead.
- A "next step" preview on screen, slide-show style.
- Text-only steps shown on the display (titles, questions).
- Several lessons open at once, or a library of lessons inside the app.
- Keeping comments and blank lines when the app saves a file.

## 3. The lesson file

A lesson is a UTF-8 plain-text file, saved with the `.txt` extension so that it opens in Notepad.
Example:

```
Lesson: The Exodus
ex 14:21-31
> Ask who remembers how the sea was parted.
map: The Exodus and Conquest of Canaan @ 0.42 0.31 0.20 0.15
> Trace the route from Goshen to Sinai.
ex 15:1-2

# A comment.
```

Reading rules, line by line, after trimming each line:
- A blank line, or a line starting with `#`, is ignored.
- `Lesson: <title>` (case-insensitive `lesson:`), only as the first line that is not blank or a
  comment, sets the title. Without it the title is the file name without `.txt`; a pasted lesson with
  no title is "Untitled lesson".
- A line starting with `>` is a note. Its text (after `>` and one space, if present) belongs to the
  step above. Several note lines for one step are joined with a line break. Note lines before the
  first step form the lesson's **opening note**.
- `map: <name>` (case-insensitive `map:`) is a map step. An optional ` @ cx cy w h` (four numbers)
  after the name is the saved view, in the same units as `MapView` (`src/shared/maps.ts`). If the
  numbers are missing or not valid, the whole map shows and there is no problem mark.
- Any other line is a passage step: its text is a reference as typed in the verse box.
- The file's byte-order mark is ignored, and `\r\n`, `\r` and `\n` all end a line.
- The size limit is the import list's 1 MB (`IMPORT_MAX_BYTES`); decoding uses `decodeTextFile`. The
  step count limit is the import list's `IMPORT_LIMIT`.

Every line of an old verse list is therefore a passage step, so old lists open unchanged.

Writing rules (Save, Save As…): `Lesson: <title>` first, then the opening note as `> ` lines, then
each step on its own line followed by its note as `> ` lines (one per line of the note). A map step is
written as `map: <catalog title>`, plus ` @ cx cy w h` with each number rounded to 4 decimal places
when the step has a view. Lines end with `\r\n`. Comments and blank lines are not kept. Reading what
was written gives back the same lesson.

Problems never stop a file from opening. They mark a step with ⚠ and a reason:
- a passage the verse-box parser rejects: the parser's own message;
- a map name that matches no map in the catalog, ignoring case and repeated spaces:
  `Map not found: "<name>"`.

## 4. The Lesson tab

The **Imported** tab in Lists becomes **Lesson** (tab id `lesson`), in the same place.

- **Top:** the lesson title, with **•** after it when there are unsaved changes, and the buttons
  **New**, **Open…**, **Save**, **Save As…**, **Copy AI prompt** and **Paste lesson**. Double-click the
  title to rename it; Enter keeps, Esc cancels.
- **The opening note**, if any, in small grey text under the title.
- **Steps:** a numbered list. A passage step shows its reference as the reading pane names it
  (`Exodus 14:21-31`); a map step shows 🗺 and the catalog title. The note follows in small grey text.
  A step with a problem shows ⚠, with the reason on hover. The current step is highlighted.
- **Selecting:** click selects a step and goes to it (section 6); Ctrl+click and Shift+click select
  several without going anywhere, as in Recent.
- **Changing:** drag a step to move it. **Delete**, or **Delete** in the right-click menu, removes the
  selected steps. **Add note** / **Edit note** in the right-click menu, or a click on a note, edits the
  note in place: Enter keeps, Esc cancels, an empty note removes it.
- With no lesson, the tab says: "No lesson open. Click **New**, **Open…** or **Paste lesson**, or use
  **Add to lesson** while you read."

**Add to lesson**, a button at the top of the reading pane and an item in its right-click menu:
- With Chapter or Selected verses in front, it adds the selected verses as one passage step, written as
  the canonical reference of the selection (`toReferenceText`, the text Add to Recent saves). It is
  greyed out with no verses selected.
- With a map in front, it adds that map with its current view.
- The new step goes right after the current step, or at the end if none is current, and becomes
  selected (not current).
- With no lesson open, it first starts a new "Untitled lesson".

## 5. Files, keeping and the AI prompt

- **The open lesson is kept in the app** (user database): its title, opening note, steps, file path
  (or none) and whether it has unsaved changes. It is still there after a restart, as the Imported list
  was. Each change is saved to the database at once.
- **Save** writes to the lesson's file, or does Save As… if it has none. **Save As…** asks for a file
  with the Windows save dialog (`.txt`, suggested name: the title). After a save, the • goes away and
  the file name becomes the remembered path; the title stays as it is.
- **Open…** uses the Windows open dialog (`.txt`). The file's text is read with the section 3 rules.
- **New** starts an empty "Untitled lesson" with no file.
- **Paste lesson** reads the clipboard's text and opens it as a new lesson with no file and unsaved
  changes. Empty clipboard text: "The clipboard has no text to paste."
- Before **New**, **Open…** or **Paste lesson** replaces a lesson with unsaved changes, a message asks
  `Save changes to "<title>"?` with **Save**, **Don't save** and **Cancel**. Save that is cancelled or
  fails also cancels the replace.
- Errors (the file cannot be read, is over 1 MB, or cannot be written) show a plain message under the
  buttons, as the Imported list's errors do; nothing else changes.
- **Copy AI prompt** puts text on the clipboard, and shows "Copied. Paste it into a chatbot, fill in the
  first line, and paste its answer back with Paste lesson." The text:
  - a first line to fill in: `Write a Bible lesson on ___ for ___, using the King James Version.`;
  - the format rules of section 3, written for a chatbot, with the example;
  - that references must be real KJV verses in forms such as `jn 3:16-18` or `ps 23`, one per line;
  - the exact titles of every map in the catalog, and that only these may follow `map:`;
  - that the answer must be only the lesson text, in a code block.
  Paste lesson reads only the first code block when the clipboard text has one, since a chatbot usually
  puts words before and after it.

**Moving the Imported list over.** On the first start of this version, if the old `imported` table has
rows and no lesson is kept, they become a lesson titled "Imported list", with each line as a passage
step, no file, and no unsaved-changes mark. The `imported` table is then dropped, and the import IPC
calls (`importList`, `listImported`, `clearImported`, `removeImported`) are removed.

## 6. Teaching

- **Going to a step:** a click on a step, **N** (next) or **P** (previous). With the Settings choice
  ticked, **Page Down** / **Page Up** do the same, but only while presenting; otherwise they scroll as
  now. None of these keys step while focus is in a text entry (the same rule as B and Ctrl+Space).
  When a step is current, the steps list scrolls to show it.
- **A passage step** opens its chapter in the reading pane with those verses selected (replacing the
  selection) and, while presenting, sends them to the display, even with Follow off.
- **A map step** opens the map in the reading pane at the saved view (or the whole map) and, while
  presenting, sends it to the display.
- **Not presenting:** a step only opens, for rehearsing.
- Going to a step does not add it to the Recent list, as an Imported-list click does not today.
- **A step with ⚠** opens nothing and sends nothing; the display keeps what it had.
- **The note strip:** while a step is current, a thin strip above the reading text, in this window
  only, shows `Step 3 of 8` and then that step's note (or its problem for a ⚠ step). It is never sent
  to the display.
- **Edges:** with no current step, N goes to step 1 and P does nothing. At the last step N does nothing
  and the strip says `End of lesson` after the step number. At step 1, P does nothing.
- **Elsewhere mid-lesson:** typing a verse, searching or opening a map works as now, and with Follow on
  goes to the display as now. The current step stays marked, and N continues from it. Changing the
  steps keeps the same step current if it is still there; if it was deleted, there is none.
- **Blank:** B works as now. A step sent while blanked waits behind the logo.
- Opening, pasting or starting a new lesson clears the current step.

## 7. Settings

Settings gains, under the existing choices: **"Page Down / Page Up step through a lesson while
presenting"**, a checkbox, ticked by default, saved at once with the other click choices.

## 8. Help and README

- Help's "Imported and Recent lists" section becomes **"Lessons and the Recent list"**: the Lesson
  tab, building a lesson, the file format in brief with an example, Copy AI prompt and Paste lesson
  ("check what a chatbot writes: the ⚠ marks show references that don't exist"), teaching with N / P
  and a clicker, the note strip, and that old verse lists open as lessons.
- Help's keyboard list adds N / P, and Page Down / Page Up while presenting a lesson.
- Help's Settings section adds the new choice.
- README: lessons replace the imported list, the format in brief, and Copy AI prompt.

## 9. How it is built

- `src/shared/lesson.ts`: the `Lesson` and `LessonStep` types; `parseLesson(text, fallbackTitle)` and
  `formatLesson(lesson)`. Pure functions.
- Checking steps, in the renderer: passages through the existing reference parser; map names against
  the maps catalog. A function `lessonProblems(lesson, catalog, parse)` returns each step's problem or
  none, so it can be tested without React.
- `src/shared/aiPrompt.ts`: `lessonPrompt(mapTitles)` returns the Copy AI prompt text.
- Main process: the user database keeps the open lesson (as JSON in the settings table, key `lesson`);
  the Imported-list move; IPC to get and set the kept lesson, open a lesson file, and save a lesson to
  a path or through the save dialog. Main writes only to a path it got from a dialog or from the kept lesson; any other
  path goes through the save dialog. Clipboard reads and writes go through main's Electron `clipboard`,
  since the sandboxed preload cannot use it.
- Renderer: a `useLesson` hook (the lesson, current step, selection, unsaved flag, add / move / delete /
  note / rename, next / previous); a `LessonList` component that replaces `ImportedList`; a
  `LessonNoteStrip` component; the keys in the existing shortcut handling; the Settings checkbox.
- `ControlScreen` wires a step to the same open-and-send paths that a Recent click, the map Show on
  display, and Send use today.

## 10. Testing

- `parseLesson` / `formatLesson`: old verse lists; titles with and without `Lesson:`; notes, joined
  notes and the opening note; maps with a view, without one, and with a bad view; comments, blank
  lines, BOM and line endings; size and step limits; write-then-read gives the same lesson.
- `lessonProblems`: a bad reference gives the parser's message; a map name matches ignoring case and
  spaces; an unknown map gives `Map not found`.
- `lessonPrompt`: contains every map title and the format rules.
- User database: keeping a lesson; the Imported-list move (rows become steps, the table is dropped;
  no move when a lesson is already kept).
- `useLesson`: add after the current step or at the end; move; delete keeps or clears the current
  step; notes; next / previous edges; unsaved flag.
- `LessonList`: steps, ⚠, notes, the current mark, buttons, the save-changes question.
- Keys: N / P; Page Down / Page Up only while presenting and only with the setting ticked; nothing
  while typing.
- Teaching: a passage step selects and sends even with Follow off; a map step opens and sends; ⚠ sends
  nothing; not presenting sends nothing.
- Help and Settings tests for the new text.
- Last, a check in the real app with the user: build a lesson, save and reopen it, have a chatbot write
  one with Copy AI prompt and paste it, and step through it with a clicker while presenting.
