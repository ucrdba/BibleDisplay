# Compare translations — design

Date: 2026-12-26. Status: design approved in chat, with the list of missing verses added at the user's request; this spec awaits the user's review.

## Goal

A teacher can read the King James Version beside other translations, lined up verse by verse, alone or with the class.

Decided with the user: free translations are built in now, and adding a bought one from a file comes later; ASV, World English
and Berean; side by side, each verse level with its partner; a **Compare** button above the text; a list of every verse that
is "Not in this translation".

## Out of scope

Adding a translation from a file, or from the internet with a key (later, on the same footing); other built-in translations;
searching, Strong's, highlights, notes, audio, printing, exports, handouts and memory verses in anything but the KJV; showing
only another translation without the KJV; marking which words differ; one under the other.

## The translations

All from eBible.org as USFM, looked at on 2026-12-26. Each page says Public Domain.

| | Name in the app | Source |
|---|---|---|
| ASV | American Standard Version (1901) | `eng-asv_usfm.zip` |
| World English | World English Bible Updated | `engwebp_usfm.zip` |
| Berean | Berean Standard Bible | `engbsb_usfm.zip` |

- Two World English editions exist. The Updated one is used: it says "the LORD", like the KJV, where the Classic one says
  "Yahweh". "World English Bible" is a trademark of eBible.org that asks only that a changed text not carry the name, so the
  words are never changed.
- The ASV says "Jehovah".
- Only the World English source marks the words of Jesus. In the ASV and Berean columns they are not red.
- Footnotes, headings and cross-references in the sources are left out.

Compared with the KJV's 31,102 verses:

- **ASV and Berean: the same 16 verses are not there:** Matthew 17:21, 18:11, 23:14; Mark 7:16, 9:44, 9:46, 11:26, 15:28;
  Luke 17:36, 23:17; John 5:4; Acts 8:37, 15:34, 24:7, 28:29; Romans 16:24.
- **World English: 4 of those:** Luke 17:36; Acts 8:37, 15:34, 24:7.
- **World English has Romans 16:25-27 as 14:24-26.** It is lined up with the KJV's 16:25-27, with its own number shown.
- Nothing else is missing, extra or numbered differently. The import stops if a new download changes any of this.
- Verses can also be shorter or divided differently inside, such as 1 John 5:7-8 and Matthew 27:35. They are shown as each
  translation has them, under its own number.

## Compare

- **Compare** is beside **Chapter** and **Selected verses**. It opens a small menu:
  - a tick for each translation, in a fixed order. The KJV is always the first column and has no tick;
  - **The class sees them too**, ticked at first;
  - **Verses not in a translation…**
- With any ticked, the button shows that it is on and names them: "Compare: Berean". With none, everything is as it is today.
- The ticks are remembered. At first none is ticked.
- It works for a chapter, for selected verses and for lesson steps. With a map or the harmony in front, the button is not there.
- Esc or a click elsewhere closes the menu, and that Esc does nothing else.

## In the study window

- One column for each translation, with its name at the top, which stays in view while the text scrolls.
- Each verse is a row: its partners start level with it. A verse that is not there says "Not in this translation", quietly.
- The KJV column works as the text does now: numbers select, words open Strong's, highlights, notes, dictionary, right-click
  menu, the verse being read. In the other columns text can be dragged over and copied, and nothing else; a click on a verse
  number there selects that verse too.
- Verses start on their own lines while comparing, whatever the text layout is.
- Columns are never narrower than 220 pixels; when they do not fit, the text scrolls sideways.
- Changing the ticks keeps the place in the text.

## For the class

- With **The class sees them too**, whatever verses reach the display show in the same columns, under the passage's name and
  the translations' names, in the display's own fonts and colors. Without it the display shows the KJV as today, even with Follow on.
- Turning it on or off, or changing the ticks, follows the usual rules: at once with Follow on, otherwise when sent.
- Two columns keep the text size; with three and four it gets smaller, as in the harmony. A− A+ work.
- While the other translations load, the display keeps what it has; the class never sees half of it.
- Follow audio marks the verse being read across the whole row and dims the others. The Strong's band and its tint work as now.
- The preview and the teacher view show the same as the display. Its "Next" shows the KJV.
- Maps, the harmony and practicing memory verses do not change.

## Verses not in a translation

- A window that lists every such verse in Bible order: its reference, the KJV's words, and which translations do not have it.
  A choice at the top shows all three translations or one.
- Below the list: that the World English Bible puts Romans 16:25-27 at 14:24-26.
- A line explains it plainly and takes no side: "These translations follow Greek texts without these verses, or put them in a
  footnote."
- A click on a verse closes the window and opens its chapter there. **Copy list** copies it as text.
- It lists whole verses only, and says so. It works from the data, so a translation added later is in it too.

## How it is built

- `data/import-translations.ts` with `data/lib/translations/`: reads the USFM, checks the verses against the KJV and against the
  lists above, and writes one file per translation: `resources/translations/<id>.db`, with its verses, the words of Jesus, and
  its name, short name, copyright line and terms. Verses are kept under the KJV's numbering, with their own number where it
  differs. The sources are git-ignored, in `data/source/translations/`.
- `scripts/check-translations.ts` checks the files before an installer is built.
- `src/main/translations.ts` lists the files found and reads verses. It does not know which ones are built in, so a file added
  later is the same to it. `resources/bible.db` is not touched.
- `src/shared/compare.ts`: pure rules that pair verses into rows, and list the missing ones.
- `CompareView.tsx` for the study window and `CompareRows.tsx` for the display and its previews.
- `DisplayState` gets an optional part for the other translations; `usePresenting` stays the only code that sends.
- `StudyPrefs`: the ticks and "the class sees them too", checked when read. A ticked translation that is not there any more is ignored.
- `TRANSLATIONS-SOURCES.txt` names the sources and terms, and goes with the app.

If a translation's file cannot be read, its column says so and the KJV still shows. The app and its installer grow by a few megabytes.

## Testing

- **Import:** small USFM samples for notes, words of Jesus, poetry and an empty verse; then every verse of the three, the counts
  above, and no leftover markup in any text.
- **Rules:** pairing across chapters, a missing verse, Romans 16:25-27, a passage of several parts; the list; bad saved settings.
- **The study window:** ticks, their memory, the place kept, clicks in the KJV column still doing what they did, and nothing
  sent to the display when the class does not see them or Follow is off; a slow load overtaken by a later one.
- **The real app:** rows measured to be level in the study window and on the display; two, three and four columns, light and
  dark, looked at; a lesson, Follow audio and the teacher view with Compare on; the list, and opening Acts 8:37 from it.
- Every existing test still passes, and breaking the main rules on purpose is caught.

Help, README and release notes explain it. It goes in the next version after 0.1.39.
