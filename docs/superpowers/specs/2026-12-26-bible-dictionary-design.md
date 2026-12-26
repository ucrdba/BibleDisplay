# Bible dictionary — design

Date: 2026-12-26. Status: design approved in chat; this spec awaits the user's review.

## Goal

While studying, a teacher can find out who a person was, where a place was, or what a thing such as an ephah is, by clicking
the word, right-clicking it, or typing a name. It works without the internet.

Decided with the user: Easton's and Smith's with a switch between them, Hitchcock's name meanings as a line above; a click
on a word and a right-click item both look it up.

## Out of scope

ISBE; pictures; articles on the display, in lessons or in exports; searching inside the articles; telling which of several
people with one name a verse means; changing or leaving out any article's opinions.

## The sources

CrossWire SWORD modules, all marked `DistributionLicense=Public Domain`, from
https://www.crosswire.org/ftpmirror/pub/sword/packages/rawzip/ :

| Module | Version | Format | Entries |
|---|---|---|---|
| Easton | 2.0.1 | zLD, TEI, UTF-8 | 3,961 |
| Smith | 1.3 | RawLD, ThML | 4,561 |
| Hitchcock | 2.0 | zLD, TEI, UTF-8 | 2,612 |

The zips go in `data/source/dictionaries/` (not in git). `DICTIONARY-SOURCES.txt`, shipped with the app, records the sources
and terms.

These are 19th-century works: some history and archaeology is out of date, and each has its author's views. Easton, a
Presbyterian, argues against baptism by immersion only. The app does not edit articles; it always names the dictionary.

## The Dictionary section

- A new folding **Dictionary** section in the Study column, after Commentary. It starts folded, remembers its state, and opens
  in its own window with ⧉.
- At the top, a box: **Look up a name or word**. Typing lists up to 12 matching headings from both dictionaries, those that
  start with the text first, then those with a later word that does. Arrow keys and Enter, or a click, open one. Esc closes
  the list, and does nothing else.
- A switch: **Easton's | Smith's**. The choice is remembered; Easton's is first. When only the other has the article, that one is
  shown with "Not in Easton's; this is from Smith's." (or the reverse) and the remembered choice does not change.
- The heading, then, if Hitchcock has the name, one line: `Meaning (Hitchcock): conqueror of the people`.
- The article, as paragraphs and numbered lists, with italics. Always text, never HTML.
- When a look-up fits several articles, such as Smith's **Mary**, **Mary Magdalene** and **Mary the Virgin**, the closest is
  shown, and "Also:" lists the others as links.
- **Back** returns to the article before, for up to 20 steps. A new look-up from the text or the box is a step too.
- A credit line: `Easton's Bible Dictionary · public domain` or `Smith's Bible Dictionary · public domain`.
- Before anything is looked up: "Click a word in the text, or type a name."
- Words can be dragged over and copied, and right-click has **Copy** and **Copy all**, as in the other sections.

### Links

- A Bible reference in an article is a link that follows the Settings choice for a cross-reference. The section stays on its
  article.
- The sources have some references whose text and target disagree. One is a link only when its target is a real verse and the
  numbers in its text agree with the target; otherwise it is plain text.
- "See" references to another article in the same dictionary are links. One with no such article is plain text.

## Looking up from the text

- **A click** on a word does what it does today for Strong's. If the word also has an article, the Dictionary section shows it;
  if not, the section keeps the last one. A click never unfolds the Dictionary section.
- **Right-click** on a word that has an article: **Look up "Nicodemus"** in the menu. It shows the article and opens the section:
  unfolded and scrolled into view, or its own window brought forward. With no article, the item is not there.

### Which article a word finds

1. **Phrases first.** The longest heading, up to six words, that the verse has at that place: "burnt" in "burnt offering" finds
   *Burnt offering*. A phrase does not run past a comma, stop, colon or semicolon.
2. **The word**, ignoring case, apostrophes and hyphens; then without a possessive ('s); then its singular or plural:
   -s, -es, -ies/-y, and the KJV's *cherubims* and the like.
3. **Little words** such as *a, on, no, so, his, will, put* find nothing, except where the word's Strong's number is that of the
   name: *On* and *No*, the Egyptian cities, and *So*, the king. The list and its numbers are kept in one file.

Headings are matched in the forms the books use: `BAPTISM, CHRISTIAN` is found by "Christian baptism" and "baptism";
`ABIA, ABIAH, OR ABIJAH` by each of the three names. An exact heading comes before one found by such a form.

## Privacy and the display

The dictionary is for the teacher: nothing of it goes to the display, the preview, prints or exports.

## Data

- `npm run import-dictionaries` reads the zips and writes two tables to `resources/bible.db`:

```
dictionary(id INTEGER PRIMARY KEY, work TEXT, heading TEXT, body TEXT)     -- work: easton, smith, hitchcock
dictionary_keys(key TEXT, entry_id INTEGER, rank INTEGER)                  -- rank 0: the heading itself; 1: another form
```

- `body` is JSON made of paragraphs, list items and runs of text (plain, italic, a verse reference, or a link to an article),
  so the window never sees the sources' markup.
- The import is one transaction and leaves the verse text untouched. It stops, changing nothing, if a zip is missing or
  damaged, a tag is unknown, or there are fewer entries than the table above says.
- `npm run check-dictionaries` checks counts and sample articles, and runs as part of `npm run dist`.
- The text is about 7 MB. `bible.db` grows from 51 MB to about 60 MB, inside GitHub's 100 MB limit for a file; it warns
  above 50 MB, as it does now.
- A look-up takes under 20 ms.

## Errors

- A Bible database without the tables: "The dictionary isn't available in this copy." There is no menu item, and clicks work
  as before.
- A look-up fails: "Couldn't load the article." with **Retry**.

## How it is built

| Unit | What it does |
|---|---|
| `data/lib/dictionary/swordLexicon.ts` | Reads zLD and RawLD modules. |
| `data/lib/dictionary/articleText.ts` | Turns TEI and ThML into the article's parts, and checks references. |
| `data/lib/dictionary/buildDictionary.ts` | Headings, their other forms, and the tables. |
| `src/shared/dictionary.ts` | Article types; which headings to try for a word in a verse; the little words. |
| `src/main/bibleDb.ts` | `dictionaryFind`, `dictionaryEntry`, `dictionarySuggest`. |
| `src/renderer/src/control/useDictionary.ts` | The article shown, Back, and overtaken look-ups. |
| `src/renderer/src/control/DictionaryPanel.tsx` | The section. |

Existing files change only to connect these: the panel and pop-out lists, study preferences, `ReadingPane`, `PreviewMenu`,
`ControlScreen`, the API, Help, `README.md` and the 0.1.34 release notes.

## Testing

Tests are written first.

- **Import:** small samples of each format; every tag the sources use; a reference that disagrees with its target; a "See"
  with no article; a damaged zip changes nothing.
- **Finding:** Nicodemus, Pharisee and Pharisees, burnt offering, cherubims, Aaron's; "on" and "no" in ordinary use, and as the
  cities (Genesis 41:45, Nahum 3:8); a phrase cut by a comma; Smith's Marys.
- **Whole Bible:** every name in the KJV is looked up once, and the ones with no article are listed for review.
- **Window:** a click with and without an article; the menu item; the switch and its message; the box; Back; a slow look-up
  overtaken by a newer one; the Settings choice; an older database.
- **The real app:** click, right-click with the section folded and popped out, the article in view without scrolling, copying,
  and no trace on the display.
