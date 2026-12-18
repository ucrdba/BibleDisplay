# Lesson export (Word and PDF), and removing the AI prompt — design

Date: 2026-12-18. Branch: `feature/lesson-export`, from `feature/videos` (it changes two instruction videos).
Merge order: `feature/videos` first, then this.

## Goal

A teacher can save a lesson as a Word document or a PDF: their own teaching notes, or a handout for the class. The
chatbot route to building a lesson (Copy AI prompt and Paste lesson) is removed; lessons are built only with
Add to lesson.

## Part 1: remove the AI prompt and Paste lesson

- Remove the **Copy AI prompt** and **Paste lesson** buttons from the Lesson list, and the code behind them:
  `src/shared/aiPrompt.ts` (and its test), `extractLessonText` in `src/shared/lesson.ts`, and the paste and copy
  handlers in `useLessonFiles.ts` (including the "Copied…" notice).
- The empty Lesson tab text names only **New** and **Open…**.
- Help → Lessons loses the chatbot paragraph.
- `parseLesson` stays: Open… still reads lesson files with it.
- Tests: remove the AI and paste cases from the unit tests and `e2e/lessons.spec.ts`; nothing else changes.

## Part 2: Export a lesson

### Where

A new **Export…** button in the Lesson list, next to Save As…, greyed out while the lesson has no steps. It opens a
small dialog in the study window:

- **Format:** Word (.docx) or PDF — Word chosen at first; the last choice is remembered for the session.
- **Include my notes** — a tick box, ticked at first.
- **Open it when saved** — a tick box, ticked at first: when the file is written it opens in the program Windows
  uses for that type (Word, or whatever opens .docx; the default PDF reader for .pdf). Both tick boxes are remembered
  for the session.
- **Export…** and **Cancel**.

Export… first warns if any step cannot be shown (a ⚠ step: a reference that does not exist or a map that is not
found): "2 steps can't be shown (⚠). They will appear as "not found". Export anyway?" Then a save dialog opens with
the lesson title as the file name (`<title>.docx` or `<title>.pdf`, characters Windows forbids replaced). When the
file is written the app shows "Saved: <file name>", as Save verse list… does, and opens it if Open it when saved is
ticked; on failure it shows the error and leaves
no half-written file.

### What the document contains

In step order, on A4/Letter pages (the same page size and fonts as Export the Bible):

1. The lesson **title** as the document heading.
2. The **opening note**, if notes are included and it is not empty.
3. Each step:
   - **Passage step:** the reference as a heading (as written in the lesson, e.g. "John 10:11-16"), then the King
     James text with verse numbers (a chapter-crossing or multi-passage reference shows each part in order), then
     the step's note if notes are included.
   - **Map step:** the map's name as a heading, then the map picture filling the text width — cropped to the step's
     saved view when the step was zoomed — then the map's credit line (as shown in the app) and the note if notes
     are included.
   - **A step that cannot be shown:** its heading as written, then "(not found)".

Notes are never included when the tick box is off; nothing else changes between the two.

### How it is built

- The renderer sends `{ lesson, format: 'docx' | 'pdf', includeNotes }` over a new IPC call; the main process asks
  for the file name, then builds and writes the file.
- `src/main/lessonExport/buildLessonDoc.ts` turns the lesson into a neutral document (title, blocks of heading /
  verses / image / note / not-found). Verse text comes from the Bible database the way the reading pane gets it. Map
  pictures are loaded from the bundled maps folder, cropped to the saved view and scaled to at most 1600 px wide
  with Electron's `nativeImage`, and kept as JPEG — about 1 MB per map.
- `src/main/lessonExport/lessonPdf.ts` draws the document with pdfkit (already a dependency).
- `src/main/lessonExport/lessonDocx.ts` writes it with the `docx` package (new runtime dependency, plain
  JavaScript). The Word file uses real headings and paragraphs, so it can be edited.
- Opening uses Electron's `shell.openPath` in the main process, and only for the file the export just wrote (the
  renderer cannot ask to open any other path).
- Both writers write to a temporary file beside the target and rename it on success.

### Errors

- No steps: the button is greyed out.
- Steps that cannot be shown: the warning above; they appear as "(not found)".
- The file cannot be written (for example, open in Word): the app's error notice names the reason; no partial file.
- Save dialog cancelled: nothing happens.
- The file was saved but cannot be opened (no program for that type): the file stays; the notice says it was saved
  and that Windows has no program to open it.

## Part 3: the instruction videos

- Video 12 becomes **"Lessons 2: saving a lesson as Word or PDF"** (slug `lessons-export`, target 1½ min), shown
  with the demo lesson: Export…, the two formats, Include my notes, the "not found" warning, saving. The save dialog
  is stubbed to a folder under `videos/recordings`; the saved file is not opened on screen.
- Video 00 (overview): the AI scenes are replaced by one or two scenes on Export….
- Video 11's closing line no longer points to a chatbot video.
- `videos/voiceover.md` is regenerated; the user re-records only the changed scenes.

## Testing

- `buildLessonDoc`: notes on and off, opening note, passage text with verse numbers, a cropped map view, a bad
  reference and a missing map, step order.
- Writers: the PDF opens and contains the title, a reference, verse text, and one image per map step; the .docx
  unzips and its `word/document.xml` contains the same text, with notes only when included.
- The dialog: greyed-out button, format, notes and open choices, the warning, Cancel.
- Opening: the main process opens only the path it just wrote (unit test with `shell.openPath` stubbed); the e2e test
  stubs opening so no program starts.
- `e2e/lessons.spec.ts`: export the demo lesson to Word and PDF (save dialog stubbed) and check the files exist and
  are not empty.
- `npm test`, `npm run typecheck`, `npm run e2e` all pass.

## Out of scope

Printing a lesson directly, other formats, choosing fonts or page size, and editing the exported text in the app.
