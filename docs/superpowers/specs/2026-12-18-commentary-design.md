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

- Sources: the CrossWire Bible Society's public-domain SWORD modules **JFB** (Jamieson, Fausset and Brown, 1871; version
  3.0) and **MHCC** (Matthew Henry's Concise Commentary; version 2.0), both `DistributionLicense=Public Domain`, downloaded
  as `JFB.zip` and `MHCC.zip` from https://www.crosswire.org/ftpmirror/pub/sword/packages/rawzip/ into
  `data/source/commentaries/` (git-ignored). HelloAO's API was checked first: its JFB matches, but its only Matthew Henry is
  the long Complete commentary, so both come from CrossWire for one reader and one format. `COMMENTARY-SOURCES.txt` (shipped
  with the app) records the sources.
- The modules are zCom (MHCC) and zCom4 (JFB): zlib-compressed OSIS text indexed by KJV verse slots. A run of verses that
  share one entry is one note covering that range. A book's or chapter's introduction becomes a note on the chapter's first
  verse. In Matthew Henry's module some sections leave the verses after their first verses empty (John 3:9-21 hold nothing
  after the note on 3:1-8, whose text runs on to verse 21), so for Matthew Henry empty verses after a note in the same
  chapter take that note; for JFB an empty verse has no note.
- `npm run import-commentaries` (an esbuild-bundled script like `import-crossrefs`) reads the two zips and writes a table to
  `resources/bible.db`: `commentary(work TEXT, book_id INTEGER, start_chapter, start_verse, end_chapter, end_verse, text
  TEXT)` with an index on `(work, book_id, start_chapter, start_verse)`. `work` is `jfb` or `mhc`. A note never runs past
  its chapter.
- Text is cleaned to plain paragraphs (blank-line separated) with `**bold**` and `*italic*` spans kept where the source
  marks them (section headings such as "Verses 1-8" and JFB's "14-16. And as Moses, &c.--" are bold, and titles become bold
  paragraphs); literal `*` and `\` are escaped with `\`. All other markup is removed. Notes are never rendered as HTML.
- The import fails if a module's verse slots do not match KJV versification, if a module is not zCom/zCom4 OSIS with ZIP
  compression, or if the verse text changes. `npm run check-commentary` (run by `npm run dist`) checks sample notes.
- `bible.db` grows by about 15 MB. The plan checks that the app still starts and a lookup takes under 20 ms.

### In the app

- Main process: `commentaryFor(work, verse)` returns the note(s) whose range contains the verse, with the range, or
  `[]`. `hasCommentary` tells the window whether the table exists (an older `bible.db` has none).
- A new folding **Commentary** section in the study column, after Cross-references; folded state remembered like the
  other sections.
- It follows the same verse as Cross-references (set by clicking a verse in the reading pane, as the Settings click
  options say). Heading: `Commentary · John 3:16`. With no verse chosen: "Click a verse to see its commentary."
- A switch at the top: **JFB | Matthew Henry** (remembered in study preferences; JFB first).
- The note: JFB shows the note(s) for the verse; Matthew Henry shows the note for the range containing the verse,
  labelled with the range (e.g. `John 3:14-21`). Paragraphs, bold and italics as stored. Long notes scroll inside the
  section. References inside a note are plain text in this version.
- Every note is labelled with the verses it covers (`John 3:14-16`).
- No note: "No note on this verse." No table: "No commentary is installed."
- A credit line at the bottom: `Jamieson, Fausset and Brown, 1871 · public domain` / `Matthew Henry, Concise
  Commentary, 1706–1721 · public domain`.
- The commentary is never sent to the monitor or projector.

## Part 3: Online resources (saved links)

- Settings gets an **Online resources** part: a list of links, each with **Edit** and **Remove**, and an **Add link**
  button. Kept in `user.db`.
- The list starts with two ready-made links (removable like any other; if the user removes both they stay removed):
  - **Guzik (Enduring Word)** — follows the passage. Its address uses the site code `{enduringword}` (`john-3`, `psalm-23`, `1-corinthians-13`, `obadiah-1`),
    because Enduring Word writes Psalms as `psalm`: `https://enduringword.com/bible-commentary/{enduringword}/`.
  - **Chuck Smith (Blue Letter Bible)** — follows the passage:
    `https://www.blueletterbible.org/Comm/smith_chuck/c2000_{c2000}.cfm`. Blue Letter Bible's C2000 pages each cover a group
    of chapters (Psalm 23 is on `Psa/Psa_020`, Jonah is on Obadiah's page), so `{c2000}` comes from a built-in table of
    those pages.
- A link has a **name** (its button label), a **web address**, and **Follows the passage** (a tick box).
- Codes in a following link's address, filled in for the current book and chapter:
  - `{chapter}` → `3`; `{chapter:3}` → `003` (zero-padded to 3 digits)
  - `{book}` → `john`, `1-corinthians`, `song-of-solomon` (lower case, dashes)
  - `{Book}` → `John`, `1 Corinthians`
  - `{osis}` → `John`, `1Cor` (OSIS book codes)
  - `{enduringword}` and `{c2000}` → the two site codes above
  A short help line under the address box lists them. Unknown codes are left as typed and the editor warns about them.
- Under the address the editor shows what it would open for John 3 (`John 3 opens: …`). Each saved link in the list has
  a **Try it** button that opens it for John 3 (the window sends only the link's id, so a link is saved before it is tried).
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
