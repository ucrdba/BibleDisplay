# Topics (a subject index) — design

Date: 2026-12-29. Status: design approved in chat; spec approved 2026-12-29, brought up to date with a trial import the same day.

## Goal

A teacher can look up a subject, such as *Forgiveness*, and get the verses about it, even those that do not use the word. They
can also see which subjects cite the verse they are on. It works without the internet.

Decided with the user: both Nave's and Torrey's; a Topics section of its own in the Study column; typing a subject, and also
the subjects for the verse; references first, with a point opening to show its verses written out; a **+** for a whole point;
the data in a file of its own.

## Out of scope

Adding or changing topics; printing or exporting a topic; topics on the display; searching the wording of the points; written-out
verses in a translation other than the KJV; right-click look-up of a word as a topic.

## The sources

CrossWire SWORD modules, both marked `DistributionLicense=Public Domain`, from
https://www.crosswire.org/ftpmirror/pub/sword/packages/rawzip/ , downloaded and read on 2026-12-29:

| Module | Version | Format | Subjects | References |
|---|---|---|---|---|
| Nave (*Nave's Topical Bible*) | 3.0 | zLD, TEI, UTF-8 | 5,322 | 77,935, and 4,368 links to subjects |
| Torrey (*New Topical Textbook*) | 1.3 | RawLD, ThML | 628 | 21,687 `<scripRef>` groups |

The zips go in `data/source/topics/` (not in git). `TOPICS-SOURCES.txt`, shipped with the app, records the sources and terms.

These books have their authors' views. Torrey's *Baptism*, for example, has "Regeneration, the inward and spiritual grace of"
and "Remission of sins, signified by". The app does not edit the text, and always names the book.

## The Topics section

- A new folding **Topics** section in the Study column, after Dictionary. Like the others it can be moved, sized with Ctrl + mouse
  wheel or its name's menu, and opened in its own window with ⧉. It starts folded and remembers its state. A saved order from
  an older version gets it at the bottom.
- From top to bottom: the search box, the subjects for the verse, the **Nave's | Torrey's** switch with **Back**, then the open
  subject, then a credit line: `Nave's Topical Bible · public domain` or `Torrey's New Topical Textbook · public domain`.
- Words can be dragged over and copied, and right-click has **Copy** and **Copy all**.

### Looking up a subject

- The box is labelled **Look up a subject**. Typing lists up to 12 subjects from both books: those that start with the text
  first, then those with a later word that does. A name both books have is listed once. Arrow keys, Enter, a click and Esc work as
  in the Dictionary's box. When nothing matches: "No subject with that name."
- Subjects are matched without regard to capitals, accents, apostrophes or hyphens. `PRAYER, ANSWERS TO` is shown as
  *Prayer, Answers to*.
- The switch is remembered; Nave's is first. When only the other book has the subject, that one is shown with "Not in Nave's;
  this is from Torrey's." (or the reverse), and the remembered choice does not change.
- **Back** returns to the subject before, for up to 20 steps.
- Before anything is opened: "Type a subject, or click a verse to see its subjects."

### Subjects for the verse

- The verse is the one the Cross-references section uses. The heading is **Subjects for John 3:16**.
- It lists the subjects of both books that cite the verse, each with a small *Nave's* or *Torrey's* mark.
- The order is by the shortest passage in the subject that holds the verse, then by name. A reference to a whole chapter or book,
  or a passage running into another chapter, does not count.
- The first 8 are shown, then **Show all (N)** and **Show fewer**.
- A click opens the subject in that book, scrolled to the first point that cites the verse, with that point marked. This does not
  change the remembered switch.
- Moving to another verse changes the list and leaves the open subject alone.
- With none: "No subject cites Obadiah 1:2." (an example of the wording, not a claim about that verse). Nave's cites 30,074 of the
  31,102 verses, with a median of 4 subjects each.
- The list folds with an arrow beside its heading, and remembers that.

### Points

- A subject is a list of points, some under headings. Nave's `→` lines are headings when a list follows them, and points
  otherwise; its few numbered lines ("1. Desert of…") are read the same way. Torrey's `-` lines are headings when `.` lines follow them, and points otherwise. A heading may have references of its
  own.
- A subject with more than 30 points opens with its headings folded, each showing its number of points. The heading that holds a
  point opened from a verse is unfolded.
- Each point shows its wording and then its references, shortened as the book has them: `Ps 10:17; 65:2`. A reference is a link
  that follows the Settings choice for a cross-reference. Resting the mouse on it shows its words.
- An arrow opens a point to show its verses written out from the KJV, each reference with its own **+**. As in Cross-references,
  that **+** is left out when Settings already make a click add the verse. More than one point can be open.
- A passage over 5 verses shows the first 5 and then "… to verse 29". A point with over 50 references shows the first 50 and
  **Show more**, 50 at a time.
- Points open and headings unfolded are forgotten when another subject is opened.

### The + on a point

- It adds all the point's passages to the selection, in the book's order, as **+** on a cross-reference does for one. The reading
  window goes to the first.
- Over 25 references, it becomes "Add 40 passages? **Add** · **Cancel**" in place. There is no dialog.
- Over 100 references it is not there. The passages can still be added one by one.
- A point with no references that open has none.
- What the display shows changes only as it already does when verses are added to the selection.

### Links

- "See" references to a subject the same book has are links. Any other "See" is plain text, including Nave's "above" and "below"
  where they name no subject.
- A reference is a link only when all of it is real in the KJV; otherwise it is plain text, and the import lists it. Torrey's
  has 45 distinct forms that need care: passages running over chapters and even books ("2Sa 2:4-1Ki 2:11") and misprints
  ("1Sa 2:,12,17"). Misprints are not guessed at.
- In both books `Jud` is Judges and `Jude` is Jude.
- In the books of one chapter Nave's module links only "Jude 1", to verse 1, with the real verse after the link. The import links
  the verse that is printed.

## Privacy and the display

The section is for the teacher. No subject, point or list goes to the display, its previews, prints or exports. Only verses the
teacher presents do.

## Data

- `npm run import-topics` reads the zips and writes `resources/topics.db`, which is in git. `resources/bible.db` is only read, to
  check references. The file is 11.8 MB.

```
about(key TEXT PRIMARY KEY, value TEXT)                                   -- format = 1
topics(id INTEGER PRIMARY KEY, work TEXT, heading TEXT, body TEXT)        -- work: nave, torrey
topic_keys(key TEXT, work TEXT, heading TEXT, rank INTEGER)               -- rank 0: the name itself; 1: another form
cites(verse INTEGER, topic_id INTEGER, point INTEGER, span INTEGER)       -- verse: book*1000000 + chapter*1000 + verse
```

- `body` is JSON made of headings, points, text, references and links, so the window never sees the sources' markup.
- `cites` has one row for each verse and subject: the shortest passage that holds the verse, and its first point.
- The import writes a new file and puts it in place only when complete. It stops, changing nothing, if a zip is missing or damaged,
  a tag is unknown, or there are fewer subjects than the table above says. Nave's has two
  entries each named *Reverence* and *Sin* (one is the Desert of Sin). Each pair becomes one subject, the longer entry's points
  first, so nothing is lost.
- `npm run check-topics` checks the format, counts, sample subjects and that every cited verse exists. It runs as part of
  `npm run dist`.
- Opening a subject or listing a verse's subjects takes under 50 ms in the main process.

## Errors

- No `topics.db`, or one of another format: "Topics aren't available in this copy." Nothing else in the app is affected.
- A subject fails to load: "Couldn't load the subject." with **Retry**. The verse's list has the same with "the subjects".
- An answer overtaken by a newer request is dropped.

## How it is built

| Unit | What it does |
|---|---|
| `data/lib/dictionary/swordLexicon.ts` | Already reads both formats; used as it is. |
| `data/lib/topics/naveTopic.ts`, `torreyTopic.ts` | Turn one book's markup into headings, points, references and links. |
| `data/lib/topics/buildTopics.ts`, `checkTopics.ts` | Write and check the file. |
| `data/import-topics.ts`, `scripts/check-topics.ts` | The commands. |
| `src/shared/topics.ts` | Types; finding subjects by what is typed; the limits above; ordering a verse's subjects. |
| `src/main/topicsDb.ts` | Opens the file read-only: `rows`, `topic`, `forVerse`. |
| `src/renderer/src/control/useTopics.ts` | The open subject, Back, the verse's list, and overtaken answers. |
| `src/renderer/src/control/TopicsPanel.tsx`, `TopicPoint.tsx`, `topics.css` | The section, and one point. |

The box with its list of matches is moved out of `DictionaryPanel.tsx` into `NameBox.tsx`, and both sections use it; the Dictionary
behaves as before. The verses of an opened point, and the words shown for a reference, come from the existing
`loadGroups` call.

Existing files change only to connect these: the panel, pop-out and study-order lists, study preferences, `ControlScreen`, the
API, `package.json` (commands, `extraResources`, `dist`), Help, `README.md` and the 0.1.43 release notes.

## Testing

Tests are written first.

- **Import:** small samples of each book; headings and points; "See" with and without a subject; `Jud` and `Jude`; ranges over
  chapters and books; the misprints; a damaged zip changes nothing.
- **Whole books:** every reference in both is checked against the KJV, and those left as plain text are listed for review. The
  words of every point match the source, so nothing is lost.
- **Finding:** Forgiveness, Prayer and *Prayer, Answers to*; a name in one book only; a later word.
- **For a verse:** John 3:16 has the ten Nave's subjects found on 2026-12-29 and Torrey's; the order; a verse with none.
- **Window:** the switch and its message; Back; folded headings; opening a point; both kinds of **+**, at 25, 26, 100 and 101
  references; the Settings choice; a slow answer overtaken; an app with no topics file.
- **The real app:** search and open a subject; click a verse and open one of its subjects at the marked point; add a whole point and
  present it; the largest subject (*Jesus, the Christ*) opens without a noticeable wait; the pop-out, text size and section
  order; nothing of Topics on the display.
- Every existing test still passes.

The instruction videos do not show Topics; filming one is a separate job.
