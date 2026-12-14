# Export the Bible — Design Spec

**Date:** 2026-12-14
**Status:** Approved

## 1. Purpose

Let the operator save the whole Bible, any set of books, or any typed passages to a file without
first putting them on the display. PDF is the main format; a large-print size serves people who
need bigger type.

## 2. Scope

**In scope**
- An Export window for choosing what to export, the format and the text size.
- PDF export in Standard and Large print sizes.
- Optional Strong's numbers after the words in PDFs.
- Plain-text export of the same selections.
- Progress, cancel, and safe file writing.

**Out of scope**
- Word, CSV and JSON formats; highlights in exports; Strong's numbers in plain text; Strong's
  definitions (a possible later appendix, which needs embedded Hebrew and Greek fonts); other page sizes, fonts
  or layouts; a table-of-contents page; a direct Print button (open the PDF and print it);
  remembering the last export's choices.
- The preview's right-click **Save verse list…**, **Save verse text…** and **Print…** are unchanged.

## 3. Behavior

### 3.1 Export window

- An **Export…** button beside **? Help** opens a modal dialog. It is disabled until the Bible index
  has loaded.
- **What to export**, one of:
  - **Books** (default): a checklist of the 66 books under Old and New Testament headings, with
    buttons **Whole Bible**, **Old Testament**, **New Testament**, **Gospels** and **None**. Each
    button replaces the current ticks. Nothing is ticked at first. Books always export in Bible
    order.
  - **Passages**: a box that takes the same references as the verse box, parsed by
    `parseReferences`, with the same error messages. Passages export in the order typed;
    repeats and overlaps are kept.
- Switching modes keeps what was entered in the other mode, but only the visible mode is exported.
- **Format:** PDF (default) or Plain text.
- **Text size:** Standard (default) or Large print. Hidden for plain text.
- **Include Strong's numbers:** a checkbox, off by default. Hidden for plain text, and when the Bible
  database has no Strong's data (`hasStrongs` is false).
- **Export…** is enabled only when at least one book is ticked, or the passages box has at least one
  valid reference and no errors.
- **Size warning:** for a Large print PDF of more than 7,500 verses, the window shows "Large print of
  this much text can run to thousands of pages." It does not block the export. (The New Testament
  has 7,957 verses.)

### 3.2 Saving

- Export opens the system Save dialog. Suggested names, with `.pdf` or `.txt`:
  - `KJV Bible`, `KJV Old Testament`, `KJV New Testament`, `KJV Gospels` for those exact sets;
  - the book name for one book, e.g. `KJV Genesis`;
  - `KJV selected books` for other sets; `KJV passages` for passages.
  - Large print PDFs add ` - Large print`; PDFs with Strong's numbers then add ` - Strong's`.
- Canceling the Save dialog returns to the Export window with its choices intact.
- While exporting, the choices are disabled and the window shows a progress bar (verses done of
  total) and **Cancel**.
- On success the window shows `Saved: <file name>`. On failure it shows `Could not export: <reason>`.
  After a cancel it shows `Export canceled`. In each case the choices become available again.

### 3.3 Keyboard

- While the window is open, the app's global shortcuts do nothing. In particular, Esc must never
  clear the display.
- Esc closes the window when idle and does nothing during an export. The ✕ button is disabled during
  an export.

## 4. PDF layout

US Letter portrait, black on white, built-in Times fonts. The Bible text uses only ASCII, `’` and
`—`, all covered by those fonts, so nothing is embedded.

| | Standard | Large print |
|---|---|---|
| Columns | 2, with a 0.25 in gutter | 1 |
| Margins | 0.75 in | 0.75 in |
| Verse text | 9.5 pt, 11.5 pt line pitch | 18 pt, 25 pt line pitch |
| Verse numbers | 7.5 pt bold | 18 pt bold |
| Strong's numbers (when included) | 6 pt | 12 pt |
| Chapter or passage heading | 12 pt bold | 24 pt bold |
| Book title | 20 pt bold | 32 pt bold |
| Page heading and page number | 9 pt | 14 pt |

- **Books mode:** each book starts on a new page with its title across the full page width, then a
  `Chapter N` heading before each chapter (`Psalm N` in Psalms). Text fills the left column, then the
  right, then the next page.
- **Passages mode:** each passage has its label as a heading (e.g. `John 3:16-18`) and follows the
  previous passage without a page break.
- **Verses:** each starts on its own line with its number. In a passage that crosses chapters, the
  first verse of each later chapter is numbered `chapter:verse`, as in the existing exports.
- Jesus' words are red (`#c00000`).
- **Strong's numbers**, when included, print raised and gray (`#555555`) right after their word and
  before any punctuation, with the H or G prefix, e.g. `God` then `H430`. They stay gray within Jesus'
  words. When consecutive tagged words separated only by spaces share a number, it prints once, after
  the last of them. A number never wraps onto a different line from its word. Line pitch does not
  change.
- **Breaks:** a verse may split across columns or pages. A heading is never left at the bottom of a
  column without at least one line of the verse after it.
- **Page heading**, on every page, from the first and last verses with any text on that page:
  - one chapter: `GENESIS 12`
  - several chapters of one book: `GENESIS 12–13`
  - several books (Passages mode only): `JOHN 3 – ROMANS 8`
  - If passages are out of Bible order, it still names the first and last shown.
- **Page number** centered at the bottom, counting from 1.
- **Bookmarks:** each book, with its chapters nested beneath it; or each passage.

## 5. Plain text

UTF-8 with CRLF line endings, matching **Save verse text…**. Passages use the `toVerseText` format.
Books write the book name, then for each chapter a `Genesis 1` line followed by its numbered verses,
with a blank line between chapters.

## 6. Architecture

- **`src/shared/exportSelection.ts`**: pure functions for the book sets, request validation, suggested
  file names and the size warning. Used by the window and the main process.
- **`src/shared/exportLayout.ts`**: pure page layout. It takes verses, page settings and a
  `measure(text, font, size)` function, and yields pages of positioned text runs, page headings and
  bookmark targets, one page at a time. It has no PDF or Electron dependency.
- **`src/main/export/pdfWriter.ts`**: draws those pages with PDFKit and supplies `measure`.
- **`src/main/export/textWriter.ts`**: writes plain text.
- **`src/main/export/exportWorker.ts`**: a worker thread. It opens its own read-only `bible.db`, reads
  one book or passage at a time, streams output to disk and posts progress.
- **`src/main/export/exportJob.ts`**: starts and cancels the worker, owns the temporary file and
  allows one export at a time.
- **`src/renderer/src/control/ExportPanel.tsx`**: the window.
- **IPC:** `exportBible(request)` returns saved, canceled or error; `cancelExport()`; and an
  `onExportProgress` event. The main process validates the request and opens the Save dialog, so the
  renderer never supplies a file path.
- **New dependency:** `pdfkit` (MIT), with `@types/pdfkit` for development.

The worker keeps layout work off the main process, so the display and controls stay responsive during
an export.

## 7. Errors and cleanup

- Output goes to a uniquely named temporary file in the destination folder and is renamed over the
  chosen name only once complete. An existing file is untouched until then.
- On cancel or failure, the worker stops and the temporary file is deleted.
- If the final rename fails (typically because the old PDF is open in another program), the message
  is "The file is in use. Close it and try again, or choose another name."
- Closing the app during an export cancels it and cleans up the same way.
- A worker crash is reported as an export failure, not left as a stuck progress bar.

## 8. Testing

- **Selection:** book sets, Bible order, file names, warning threshold, rejection of invalid requests.
- **Layout**, with a fixed-width fake `measure`: wrapping, columns, verse splits, headings kept with
  their verses, page headings for all three forms, red-letter runs across line breaks,
  Strong's numbers (placement, shared numbers printed once, never split from the word), and every
  verse's words present once and in order.
- **Writers:** a small PDF export has the expected page count, text, red color and bookmarks; the text
  format matches exactly.
- **Job:** cancel and failure remove the temporary file and keep an existing file; a second export is
  refused while one is running.
- **Window:** mode switching, when Export is enabled, progress, and Esc never clearing the display.
- **Whole Bible:** export both sizes, and Standard with Strong's numbers; confirm all 31,102 verses are present, and record time, file size
  and page count. Check sample pages by eye.
- **Installed build:** export from the packaged app, since the worker and PDFKit's font files load
  differently there, and confirm the display still scrolls smoothly during a whole-Bible export.

## 9. Documentation

Add exporting to the README and the Help window.
