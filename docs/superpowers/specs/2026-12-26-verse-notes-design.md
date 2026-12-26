# Notes on verses — design

Date: 2026-12-26. Status: design approved in chat; this spec awaits the user's review.

## Goal

A teacher can write a private note on a verse or a passage and see it again whenever they come back to it, in any lesson.
Notes are the teacher's own writing, kept for years, so losing one is the worst thing this feature could do.

Decided with the user: a note belongs to one verse or a passage; it is plain text with clickable Bible references; notes
live on one computer, with backups to a file.

## Out of scope

Bold, lists and pictures; tags; notes on the display; notes on a map or a word; copying between computers automatically;
notes in the PDF, Word and text exports. Lesson step notes stay as they are and are separate.

## The Notes section

- A new folding **Notes** section in the Study column, after Cross-references and before Commentary. It remembers whether it
  is folded and opens in its own window with ⧉, like the others.
- It follows the same verse as Cross-references and Commentary. A switch at the top: **This verse | All notes**.

### This verse

- Lists every note whose passage has the verse, in Bible order by where the passage starts, shorter passages first, then
  oldest first. Each shows its passage (a link that opens it) and its text.
- **Add note** starts a note. Its passage is the selected passage that has the verse, or else the verse alone. The passage
  is shown above the box; when it is longer than one verse, a link beside it, **Only John 3:16**, narrows it to the verse.
- With no verse chosen: "Click a verse to see its notes." With none written: "No notes on John 3:16."
- A note's passage cannot be changed afterwards; copy the text into a new note instead.

### All notes

- Every note in Bible order, with a box to search them. The search ignores upper and lower case and looks in the text and
  the passage name. It says how many there are ("12 notes", "3 of 12 notes").
- Notes can be changed and deleted here too.
- At the bottom: **Save all notes…**, **Bring in notes…** and **Automatic copies** (see Backups).

### Writing and changing

- Click a note's text to change it. Enter starts a new line. Esc, or clicking elsewhere, finishes; both keep what was typed.
- Notes save by themselves: half a second after typing pauses, and at once on finishing, on moving to another verse, on
  folding or popping the section out or back, and on closing the app. No typing may be lost in any of these.
- If saving fails, the section says "Could not save this note" with **Try again**, and the box keeps the text.
- A note left empty is not kept: a new one is dropped, and an existing one counts as deleted.
- A note holds up to 20,000 characters; the box takes no more.
- **Delete** removes a note at once, without asking. "Note deleted" with **Undo** stays in the section until it is
  dismissed, another note is deleted, or the app closes. Undo brings back the same note, dates included.
- The study window's keys (N, P, B, Page Up/Down, Ctrl+Space) do nothing while typing in a note.

### References in a note

- While a note is not being changed, Bible references in it are links. A click follows the Settings choice for a
  cross-reference (show it instead, or add it to the selection).
- Recognized: a book name or one of the app's short forms, starting with a capital or a number, then chapter and verse
  (`Romans 5:8`, `1 Cor 13:4-7`, `Jn 3:16, 18`); and a full book name with a chapter alone (`Romans 8`).
- Only references that exist become links: `Romans 99:1` stays plain text. Web addresses stay plain text.
- Clicking a link does not start changing the note. Text can be dragged over to copy it, as in Cross-references.

## In the text

- A small **✎** after the verse number marks the verse where a note starts, in Chapter and Selected verses views. One mark
  per verse, however many notes start there; its tooltip says how many. It shows even with verse numbers turned off.
- Clicking it makes that verse the one the sections follow, opens the Notes section (unfolding the column or bringing its
  window forward if need be) and does not change the selection.
- The right-click menu gets **Add note…** for the verse clicked. It opens the Notes section with the box ready.
- The ✎ is left out of copied text.

## Privacy

Notes and the ✎ appear only in the study window and its pop-outs: never on the display, in the small preview, or in
anything printed, exported or saved as verse text. The right-click **Copy all** on the Notes section copies what it lists.

## Storage

A new table in `user.db`, beside the highlights, created if it is missing, so older settings files need no conversion:

```
notes(id INTEGER PRIMARY KEY AUTOINCREMENT, book_id, start_chapter, start_verse, end_chapter, end_verse,
      text TEXT, created_at TEXT, changed_at TEXT)
```

- An index on `(book_id, start_chapter, start_verse)`. A passage lies within one book and may run over chapters.
- The main process checks every note it is given (a real passage, text that is not blank and not too long) and is the only
  part that writes. All windows read the notes through the study window's one list, so they never disagree.
- An older version of the app ignores the table and leaves it alone.

## Backups

### The file

A UTF-8 text file, readable in Notepad, using the same `>` lines as lesson files:

```
Bible Display notes

John 3:16
> The whole gospel in one verse.
> See Romans 5:8.

John 3:1-8
> Nicodemus came by night.
```

- **Save all notes…** asks where; the suggested name is `Bible Display notes 2026-12-26.txt`.
- **Bring in notes…** reads such a file and adds each note not already here. "Already here" means the same passage and the
  same text, ignoring spaces at the ends of lines and blank lines at the end. It never changes or deletes a note, so an
  older version of a note comes in beside the newer one. The whole file goes in, or, if writing fails, none of it.
- Afterwards it says what happened: "Added 12 notes. 30 were already here." Passages it could not read are counted and the
  first few are named. A file without the first line is refused: "This is not a Bible Display notes file."
- Dates are not in the file; a note brought in is dated that day.

### Automatic copies

- When the app starts, if there are notes and no copy for that day, it writes the same kind of file to
  `%APPDATA%\BibleDisplay\Notes copies\`, and keeps the 10 newest. With no notes it writes nothing and removes nothing, so an
  empty or replaced settings file can never push out good copies.
- Each is written under a temporary name and then renamed, so a copy is never half written. A failure is logged and does not
  stop the app.
- **Automatic copies** opens that folder. To get notes back, use **Bring in notes…** on one of the files.
- These copies are on the same computer. Help says plainly to save a copy to a USB stick or OneDrive as well.

## How it is built

| Unit | What it does |
|---|---|
| `src/shared/notes.ts` | The note type, checking, order, which notes cover a verse, search, and writing and reading the file. No windows or database. |
| `src/shared/findReferences.ts` | Finds the references in a piece of text, using the existing parser to check each one. |
| `src/main/notesDb.ts` | The table: list, add, change, delete, restore, bring in. |
| `src/main/notesCopies.ts` | The daily copies. |
| `src/renderer/src/control/useNotes.ts` | The study window's one list of notes, saving while typing, delete and undo. |
| `src/renderer/src/control/NotesPanel.tsx` | The section: This verse, All notes and the note box. |

Existing files change only to connect these: the panel and pop-out lists, `ReadingView` (the ✎), `PreviewMenu`,
`ControlScreen`, the API, `HelpPanel`, `README.md` and the 0.1.33 release notes. `VerseView`, which draws the display and the
preview, is not touched.

## Testing

Tests are written first.

- **Shared:** which notes cover a verse (one verse, a passage, over chapters, a neighbour just outside); order; search; the
  file written and read back gives the same notes, including blank lines, lines starting with `>`, a line that looks like a
  reference, and Hebrew and Greek; a damaged file and the wrong kind of file; finding references, real and not.
- **Main process:** add, change, delete, undo; bad input refused; bringing in twice adds nothing the second time; a failure
  half way leaves nothing; an old settings file gets the table; the daily copy is made once, 10 are kept, and none without
  notes.
- **Window:** saving after a pause and at each of the moments listed above; a failed save keeps the text; the passage rule
  and **Only John 3:16**; links follow the Settings choice; N, P and B typed in a note stay in the note.
- **The real app:** write a note, close the app straight away, open it again and find the note; the ✎ in the text; the
  display, the preview, copied verses, and the text and PDF exports have no trace of a note; save, delete and bring back
  from the file; the section in its own window.
