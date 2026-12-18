# Commentary, online resources and resizable columns — design

Date: 2026-12-18. Branch: `feature/commentary`, from `feature/lesson-export` (which waits on the instruction-video
audio). Merge order: `feature/videos`, `feature/lesson-export`, then this.

## Goal

While studying, a teacher can read a public-domain commentary on the verse they are looking at, open their favourite
online commentaries at the current chapter, and widen the study columns to make room.

Three parts, built in this order:

1. Resizable columns in the study window.
2. The built-in commentary (Jamieson, Fausset and Brown; Matthew Henry's Concise) in a Commentary section.
3. Saved links to online resources, managed in Settings and shown in the Commentary section.

## Part 1: Resizable columns

The study window has three columns: Find (290 px), the reading pane (the rest) and the study column (320 px). Find and
the study column can fold to a 30 px strip.

- The edge between Find and the reading pane, and the edge between the reading pane and the study column, are drag
  handles (pointer ↔). Dragging changes the side column's width; the reading pane takes the difference.
- Limits: a side column is at least 220 px; the reading pane keeps at least 360 px. When the window is too small for
  the saved widths, the side columns shrink (never below 220 px) before the reading pane goes below 360 px.
- Double-clicking a handle puts that column back to its standard width (290 or 320 px).
- Folding is unchanged: a folded column is the 30 px strip; unfolding brings back its saved width. A folded column's
  edge is not a handle.
- Keyboard: each handle is focusable (`role="separator"`, `aria-orientation="vertical"`, `aria-valuenow` = width) and
  the Left/Right arrow keys move it by 16 px (Home resets it).
- The two widths are saved with the study preferences in `user.db` and restored at start; bad saved values fall back
  to the standard widths.

## Part 2: The built-in commentary

### Data

- Sources: public-domain texts of Jamieson, Fausset and Brown (1871) and Matthew Henry's Concise Commentary. The
  preferred source is the HelloAO Free Use Bible API data (bible.helloao.org, marked public domain). If its "Matthew
  Henry" is the Complete commentary rather than the Concise one, the Concise text comes from another public-domain copy
  (CrossWire's MHCC module or CCEL). The plan's first task confirms the sources and records them in
  `data/source/README` with their licence notes.
- `npm run import-commentaries` (an esbuild-bundled script like `import-crossrefs`) reads the downloaded source files
  from `data/source/commentaries/` (not shipped) and writes a table to `resources/bible.db`:
  `commentary(work TEXT, book_id INTEGER, start_chapter, start_verse, end_chapter, end_verse, text TEXT)` with an index
  on `(work, book_id, start_chapter, start_verse)`. `work` is `jfb` or `mhc`.
- JFB notes are mostly per verse; Matthew Henry Concise notes cover ranges of verses. Both are stored as ranges.
- Text is cleaned to plain paragraphs (blank-line separated) with `*italic*` spans kept where the source marks them;
  all other markup is removed. Notes are never rendered as HTML.
- Every range is checked against the KJV verse counts; the import prints the notes it could not place and fails if
  more than 1% of either work cannot be placed.
- `bible.db` grows by about 25 MB. The plan checks that the app still starts and a lookup takes under 20 ms.

### In the app

- Main process: `commentaryFor(work, verse)` returns the note(s) whose range contains the verse, with the range, or
  `[]`. `hasCommentary` tells the window whether the table exists (an older `bible.db` has none).
- A new folding **Commentary** section in the study column, after Cross-references; folded state remembered like the
  other sections.
- It follows the same verse as Cross-references (set by clicking a verse in the reading pane, as the Settings click
  options say). Heading: `Commentary · John 3:16`. With no verse chosen: "Click a verse to see its commentary."
- A switch at the top: **JFB | Matthew Henry** (remembered in study preferences; JFB first).
- The note: JFB shows the note(s) for the verse; Matthew Henry shows the note for the range containing the verse,
  labelled with the range (e.g. `John 3:14-21`). Paragraphs and italics as stored. Long notes scroll inside the
  section. References inside a note are plain text in this version.
- No note: "No note on this verse." No table: "No commentary is installed."
- A credit line at the bottom: `Jamieson, Fausset and Brown, 1871 · public domain` / `Matthew Henry, Concise
  Commentary, 1706–1721 · public domain`.
- The commentary is never sent to the monitor or projector.

## Part 3: Online resources (saved links)

- Settings gets an **Online resources** part: a list of links, each with **Edit** and **Remove**, and an **Add link**
  button. Kept in `user.db`.
- The list starts with two ready-made links (removable like any other; if the user removes both they stay removed):
  - **Guzik (Enduring Word)** — follows the passage: `https://enduringword.com/bible-commentary/{book}-{chapter}/`
  - **Chuck Smith (Blue Letter Bible)** — follows the passage, using Blue Letter Bible's own book codes
    (`https://www.blueletterbible.org/Comm/smith_chuck/c2000_{blb}/{blb}_{chapter:3}.cfm`).
- A link has a **name** (its button label), a **web address**, and **Follows the passage** (a tick box).
- Codes in a following link's address, filled in for the current book and chapter:
  - `{chapter}` → `3`; `{chapter:3}` → `003` (zero-padded to 3 digits)
  - `{book}` → `john`, `1-corinthians`, `song-of-solomon` (lower case, dashes)
  - `{Book}` → `John`, `1 Corinthians`
  - `{osis}` → `John`, `1Cor` (OSIS book codes)
  - `{blb}` → `Jhn`, `1Cr` (Blue Letter Bible codes)
  A short help line under the address box lists them. Unknown codes are left as typed and the editor warns about them.
- Under the address the editor shows what it would open for John 3 (`John 3 opens: …`) and a **Try it** button.
- A fixed link (Follows the passage unticked) opens its address exactly as typed.
- In the Commentary section, under the JFB / Matthew Henry switch, each link is a small button (`Guzik ↗`). A
  following link opens the chapter of the verse the section follows; with no verse chosen, the chapter shown in the
  reading pane; with neither, the button is disabled.
- Opening: the window sends the link's id and the chapter; the main process builds the address from the saved link,
  and opens it with `shell.openExternal` only if it starts with `http://` or `https://`. The window never sends an
  address to open.
- Names up to 40 characters, addresses up to 500; at most 20 links. Bad saved entries are dropped when read.

## Errors

- No commentary table: the section says so; links still work.
- A link whose address is not http(s): the editor refuses to save it ("The address must start with http:// or
  https://").
- Opening fails (no browser): the section shows "Could not open the link."

## Testing

- Import: a small sample of each source format → rows with the right ranges; an unplaceable note is reported.
- `commentaryFor`: per-verse note, a range containing the verse, a verse with no note, no table.
- Address filling: each code, 1–3 John and Song of Solomon names, three-digit chapters, unknown codes, fixed links.
- The open call: only saved links, only http(s), the main process builds the address.
- Column edges: dragging, the limits, double-click reset, arrow keys, folded columns, saved widths restored.
- Renderer tests for the Commentary section and the Settings list; an e2e test that clicks a verse, switches
  commentaries, opens a link (browser stubbed) and resizes a column.
- `npm test`, `npm run typecheck`, `npm run e2e` all pass; a packaged build starts and shows a note.

## Help and README

A Help topic for the Commentary section, online resources and resizable columns; the README's feature list gains a
line. No instruction video changes in this work.

## Out of scope

Clickable references inside notes, other commentaries, searching the commentary, showing it on the display, notes in
the reading pane, and lesson export of commentary.
