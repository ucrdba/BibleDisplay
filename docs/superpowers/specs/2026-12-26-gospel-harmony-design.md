# Harmony of the Gospels — design

Date: 2026-12-26. Status: design approved in chat; this spec awaits the user's review.

## Goal

A teacher can go through the life of Christ event by event, compare what Matthew, Mark, Luke and John each say, and put the
accounts side by side in front of the class.

Decided with the user: for the teacher and the class, who sees the accounts the teacher ticks; the whole life of Christ in
order, including events only one Gospel tells; short, plain titles, which the user checks first; it opens like the maps, with
a section in the Study column and a tab in the middle.

## Out of scope

Matching verse to verse across the columns; a side-by-side step in a lesson; printing or exporting the columns; other
harmonies, or changing the order; Robertson's notes, dates and own titles; more than one event open at a time.

## The source

A. T. Robertson, *A Harmony of the Gospels for Students of the Life of Christ* (Harper & Brothers, 1922), from Project
Gutenberg, eBook 36264, which lists it as public domain in the USA. Only the order, the headings of the periods and the
references are taken, from its "Analytical Outline". The verses are the app's own King James text.

Checked against `resources/bible.db` while writing this:

- 14 parts and 185 entries: 184 numbered events, the 128th in two halves (128a and 128b).
- Every reference is to real verses.
- Every verse of the four Gospels has a place except Matthew 17:21 and Mark 11:26. The Revised Version, which Robertson
  prints, leaves them out. The app adds them where the verse before them is.
- Some events also have a passage in Acts or 1 Corinthians. Event 182, the appearance to James, has only that.
- Part I, "The Sources of the Gospels", is Luke 1:1-4 alone.

Long events that the outline divides, such as the Sermon on the Mount and the first great group of parables, keep their parts.
Each part is an entry of its own under its event, so "The mustard seed" can be opened, or the whole group.

### Titles

Each event, part and period gets a short, plain title in the King James's own words where it can: "Feeding the five thousand",
"The bread of life". Titles say what happens, and do not take a side. **The user reads the full list, beside the references,
and corrects it before it goes into the app.**

## The Harmony section

- A new folding section in the Study column, after Maps. It starts folded, remembers its state, can be moved like the others,
  and opens in its own window with ⧉. For someone who has used the app before, it is at the bottom of the column, so the order they have stays.
- With a Gospel chapter open, "For Mark 6" lists that chapter's events first.
- A box, **Search events**: finds words in the titles, and a reference such as `mk 6:41`.
- The whole list, in order, under the period headings. Each event shows its title and the Gospels that tell it: `Mt Mk Lk Jn`.
- A click selects an event and shows its references. **Open**, a double-click or Enter opens it. **Show on display** is there
  while presenting, and opens it and shows it to the class in one step. This is how Maps works.
- A credit line: `Order: A. T. Robertson, A Harmony of the Gospels, 1922 · public domain`, and under it: "Others put some events in a different order."

Right-click a verse in the text that is in the harmony: **Show in harmony** opens its event. When several have the verse, the
one with the shortest passage around it is opened.

## The Harmony tab

- A tab in the middle beside **Text** and a map's, with a × to close. The open event and the tab in front are remembered.
- At the top: the title, **Previous event** and **Next event**, and a tick box for each account. Previous and Next go through
  the events, not their parts; from a part they go to the next part, then on.
- The accounts are columns in the order Matthew, Mark, Luke, John, then Acts and 1 Corinthians when there are any. Each has
  its reference at the top, which opens that chapter in the text at the first verse.
- An event with one account is one column. Verses that are not next to each other are in one column with a gap between them.
- Verse numbers, red letters, highlights, text size and theme are those of the text. A click on a word looks it up in Strong's and the
  dictionary, as there. Words can be dragged over and copied.
- All accounts are ticked when an event opens. The last one ticked cannot be unticked. Ticks are for this event only.
- The columns scroll together. On a narrow pane they keep a readable width, and the pane scrolls sideways.
- **Add to lesson** adds each ticked account as a step of its own, in order.

## On the display

- The event's title, then the ticked accounts in equal columns, each under its reference. They scroll together, with the
  same keys and clicker as verses.
- The fonts and colors are those of the display. The text gets smaller as columns are added, to a floor that can still be
  read; the display's own size setting makes it larger or smaller as now.
- The rules are those for a map: **Send** shows what is in front, **Follow** shows it at once, **Show on display** in the
  section opens an event and shows it in one step. The preview shows the same as the display.
- A tick changes the display only with Follow on or when it is sent.
- Practicing memory verses still holds the display. With Follow audio on, the audio's chapter takes the harmony's place, as it does a map's.
- The class never sees the list, the search or the tick boxes. No verse is marked as being read in the columns.
- The Strong's band is not shown with columns.

## Data

- `npm run import-harmony` reads the outline from `data/source/harmony/` (not in git) and the titles from `data/harmony/titles.txt` (in git), and
  writes `src/shared/harmony.json`: parts, events and spans. It is small, needs no database, and is built into the app.
- It stops, changing nothing, if the outline does not have 14 parts and 185 entries, a reference is not a real verse, an entry has no title, or a
  Gospel verse has no place.
- `npm run check-harmony` checks the same from the finished file, and runs as part of `npm run dist`.
- `HARMONY-SOURCE.txt`, shipped with the app, names the source and its terms.

## Errors

- The accounts cannot be loaded: "Couldn't load the accounts." with **Retry**. The display stays as it was.
- A remembered event that is no longer in the list is forgotten, and the text is in front.

## How it is built

| Unit | What it does |
|---|---|
| `src/shared/harmony.ts` | The list, search, events for a chapter or verse, previous and next. No window or database. |
| `data/import-harmony.ts`, `scripts/check-harmony.ts` | Outline and titles to `harmony.json`; the check. |
| `Shown.columns`, `DisplayState.columns` | The title and accounts on the display, beside `map`. `usePresenting` stays the only code that sends. |
| `src/renderer/src/verse/ColumnsView.tsx` | Draws the columns, for the display, the preview and the tab. |
| `HarmonyPanel.tsx`, `HarmonyView.tsx`, `useHarmonyTab.ts` | The section, the tab, and which event is open. |

## Testing

- Unit: the outline's odd references (`Matt. 24, 25`, `John 14`, `Matt. 7:13-8:1`, `Matt. 21:18-19, 12-13`); all Gospel verses covered; search;
  the event for a verse; previous and next at both ends and through parts; ticks; what is sent, and that nothing is until it should be.
- The real app: open an event from the list, a verse and the remembered state; two and four accounts on the display; Follow on and off;
  scrolling to the end of a long event; the section in its own window; light and dark.
- By eye: four accounts on a 1920 × 1080 display, and the tab in a small window.
- Help, README and release notes describe it.
