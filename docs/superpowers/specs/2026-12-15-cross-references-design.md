# Cross-references — design

Date: 2026-12-15. Branch: `feature/cross-references` (from `feature/chapter-audio`).

## 1. Purpose

Show the verses related to a verse, ranked by usefulness, in the study window. Used both while preparing a
lesson (read around a related verse) and live in class (jump to it, or add it to the selection and present it).

## 2. Scope

In:

- OpenBible.info cross-references, imported into `resources/bible.db` at build time.
- A **Cross-references** section in the side panel for the verse last clicked (or last shown).
- Clicking a reference opens it in the reading pane; **+** adds it to the selection.
- Credit, license file, Help and README.

Out (later, if wanted):

- Treasury of Scripture Knowledge phrase groups.
- Cross-references on the display itself, or merged lists for several verses.
- Downloading or updating the data inside the app.
- Showing vote counts.

## 3. Source

- OpenBible.info cross references, <https://www.openbible.info/labs/cross-references/>, download
  <https://a.openbible.info/data/cross-references.zip> (2 MB zip, one file `cross_references.txt`).
- License: Creative Commons Attribution 4.0 (<https://creativecommons.org/licenses/by/4.0/>). Credit required.
- Format: tab-separated, header line `From Verse	To Verse	Votes	#www.openbible.info CC-BY <date>`, then one
  row per reference, e.g. `John.3.16	Rom.5.8	1003`. Verses are OSIS (`Book.Chapter.Verse`); a target may be a
  range `1John.4.9-1John.4.10`, which may cross into another chapter (`Matt.5.48-Matt.6.1`). The file read on
  2026-12-15 (dated 2026-12-14) has 344,799 rows; 88,150 targets are ranges; 3,314 rows have votes ≤ 0.
- The developer downloads the zip once and unpacks it to `data/source/crossrefs/cross_references.txt`
  (`data/source/` is git-ignored). The README says how.

## 4. Import (`npm run import-crossrefs`)

`data/import-crossrefs.ts`, with its rules in `data/lib/crossrefs/` so they can be tested without files.

Table, added to `resources/bible.db` (replaced on each run):

```sql
CREATE TABLE cross_refs (
  from_book INTEGER NOT NULL, from_chapter INTEGER NOT NULL, from_verse INTEGER NOT NULL,
  to_book INTEGER NOT NULL, to_chapter INTEGER NOT NULL, to_verse INTEGER NOT NULL,
  to_end_chapter INTEGER NOT NULL, to_end_verse INTEGER NOT NULL,
  votes INTEGER NOT NULL
);
CREATE INDEX cross_refs_from ON cross_refs (from_book, from_chapter, from_verse);
```

Book numbers are the app's own book ids (OSIS names mapped through `data/lib/osis.ts`). A single-verse target
has `to_end_*` equal to its start.

Rules:

1. Skip the header line. Any other line that does not have three tab-separated fields, a whole-number vote and
   parseable OSIS references is counted as unreadable and reported; the import fails if there are more than 10.
2. Drop rows with votes ≤ 0.
3. Drop rows whose from-verse or any target verse is not in the KJV text in `bible.db` (count and report them).
4. Drop a reference to its own from-verse (a target range that starts and ends on the from-verse).
5. A range whose end comes before its start is unreadable (rule 1). A range that runs into another book (18 rows,
   e.g. `2Chr.36.22-Ezra.1.3`) is dropped and counted.
6. Duplicates (same from-verse and same target range) are merged, keeping the higher vote count.
7. The script prints: rows read, kept, and dropped by reason.

## 5. Check before building

`scripts/check-crossrefs.ts` (`npm run check-crossrefs`), run by `npm run dist` after the audio check. It fails
the build unless:

- `cross_refs` exists and has more than 300,000 rows;
- John 3:16's first reference (by the order in §6) is Romans 5:8;
- Genesis 1:1 has a reference to 2 Peter 3:5.

## 6. Order

Most votes first; ties in Bible order of the target (book, chapter, verse, then end). The same verse always
gives the same list.

## 7. Main process and IPC

- `getCrossRefs(verse: VerseRef): Promise<CrossRef[] | null>` on the control API. `null` means the table is
  missing (an older `bible.db`).
- `CrossRef` (in `src/shared/crossRefs.ts`): `{ target: VerseSpan; text: string }`, where `text` is the KJV text of the
  whole target (verses joined with a space, without verse numbers).
- One SQL query per call: the from-verse's rows in the §6 order, joined to the verse text. The argument is
  validated (a real book, chapter and verse) before the query; an invalid one returns `[]`.
- No cache: a lookup takes about a millisecond.

## 8. The panel (`CrossRefsPanel.tsx`)

> Changed later by `2026-12-15-settings-window-design.md`: a row click now shows the reference (it becomes
> the selection, so Follow decides the display) or, in Add mode, adds it; **+** is hidden in Add mode.

A **Cross-references** section in the side panel, beside Strong's, Maps and Search.

Which verse it shows (`crossRefVerse`, in the study window, not saved):

- The verse whose number was last clicked in the reading pane, or the verse last clicked in Browse (any
  click: plain, Ctrl or Shift).
- When a reference is typed and **Show** is pressed (or a Recent or Imported entry, or a search hit, is
  shown), the first verse of what was shown.
- Otherwise it keeps its verse. Opening another chapter by Browse or Prev/Next does not change it.

Contents:

- Heading: "Cross-references: John 3:16".
- The first 10 references in §6 order. Each row: the reference in the app's usual style ("Romans 5:8",
  "1 John 4:9-10", "Matthew 5:48-6:1", the same labels the verse list uses), then the start of its text on one line, cut with "…"; the whole text
  as a tooltip; and a **+** button (aria-label "Add Romans 5:8 to the selection").
- If there are more than 10: **Show all (23)**, which expands the list; then **Show fewer**. It goes back to
  10 when the verse changes.
- Clicking a row opens the target's chapter in the reading pane (Chapter view), scrolled to the target's
  first verse, as Browse opens a chapter. It does not change the selection, so it never sends anything to
  the display.
- **+** adds the target as one more passage at the end of the selection (as picking verses would). If it is
  already in the selection, nothing changes. If presenting with Follow ticked, the display updates as for any
  selection change.
- Empty states:
  - no verse yet: "Click a verse number to see its cross-references."
  - no references: "No cross-references for 3 John 1:15."
  - table missing: "Cross-references aren't available in this copy."
  - lookup failed: "Couldn't load cross-references." and a **Retry** button.
- A line at the bottom: "Cross references: OpenBible.info (CC BY)", with the OpenBible page's address as its
  tooltip (plain text, like the map credits; the app has no way to open web links).
- A late answer for a verse that is no longer chosen is ignored (`useCrossRefs.ts`).

## 9. Help, README and license

- Help: a short **Cross-references** section: what the list is, that it is ranked by OpenBible.info users'
  votes, what clicking and **+** do, and the credit.
- README: a bullet under the study features, and the import steps under Development.
- `CROSSREFS-LICENSE.txt`, installed with the app: "Cross references from OpenBible.info
  (https://www.openbible.info/labs/cross-references/), licensed under CC BY 4.0
  (https://creativecommons.org/licenses/by/4.0/). Bible Display ranks them by OpenBible.info's vote counts and
  leaves out references with no positive votes or to verses not in the KJV."

## 10. Testing

- Import rules (§4): a plain row, a range, a range into the next chapter, a verse not in the KJV, votes 0 and
  negative, a self-reference, duplicates (higher votes kept), unreadable lines and the limit of 10.
- The query (§7): order and tie-break, the text of a range, an invalid verse, the missing table.
- The check script (§5): passes on a good table, fails on each missing condition.
- The panel: list of 10, Show all / Show fewer, the four empty states, Retry, + aria-labels.
- The study window: clicking a verse number fills the panel; Show follows the first shown verse; opening a
  chapter with Browse or Prev/Next does not change it; a row opens the chapter at the target; + adds a passage once; with Follow ticked, opening a
  row sends nothing and + does; a late answer is ignored.
- The real app, with the user watching: John 3:16, a verse with a range target, a verse with none, + while
  presenting.
