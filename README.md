# Bible Display

Read, search and study the KJV Bible in one window, and show verses on a second monitor when you choose to. Jesus' words are in red, and your highlights are saved.

## Using it

### The window

- **Find** (left) has **Browse**, **Search** and **My Work**. The middle is for reading. **Study** (right) has **Strong's**, **Cross-references**, **Notes**, **Commentary**, **Dictionary** and **Topics**. Click a section's name to open or close it; **«** and **»** fold a whole column away. Drag a Study section by its name, or right-click the name, to change the order; it is remembered. **⧉** beside a section's name opens it in its own window.
- **Pop-out windows**: any section (Browse, Search, My Work, Display, Maps, Strong's, Cross-references, Notes, Commentary, Dictionary, Topics) can open in its own window with **⧉** and works there as in the column. The column shows **In its own window** with **Show** and **Bring back**; closing the window also brings it back. They reopen where you left them, never on the monitor or projector the display is using.
- **Chapter** shows the whole chapter with the selected verses marked; **Selected verses** shows only those. **‹** and **›** open the chapters before and after. Moving around never changes the selection.
- The selected passages are listed above the text: click one to go to it, **✕** to remove it. Click a verse number to select it (**Ctrl+click** adds or removes, **Shift+click** selects a range).
- **Dark** / **Light** changes the look of this window. **Text style** sets the reading text, and separately the fonts, colors and monitor of the display.
- **Ctrl − / Ctrl +**: reading text size. **PgUp/PgDn**, **↑/↓**, **Home/End**: scroll the reading pane. **Esc**: clear the verse box and the selection; the chapter stays open (when the book suggestions are open, Esc just closes them). While presenting, Esc leaves the focus out of the verse box so N, P and B keep working; Esc twice goes into the box.
- **Copy and paste**: drag over words in the reading pane, Strong's, Cross-references, Notes, Commentary, Dictionary or Topics, then **Ctrl+C** or right-click → **Copy**. With verses selected and no words dragged over, **Ctrl+C** (or right-click → **Copy verses**) copies them with their reference and numbers. Right-click → **Copy all** copies a whole Strong's, Cross-references, Notes, Commentary or Dictionary section. Boxes you type in have Cut, Copy and Paste on the right-click menu.
- **F1** or **? Help**: shows how to use everything. **Release notes** at its top lists what changed in each version, and **Save as PDF…** saves all of Help to read in its own window or print. Help has instruction videos (Help → Videos, and ▶ Watch how links under each topic). Developers: see `videos/README.md` for making them.

### Finding verses

- Type references and press **Enter**: `jn 1:3-5, mk 3:1-3, luke 1:2`, `ps 23`, `jn 1:50-2:3`, `jn 3:16, 18`, `jude 5`.
- Add `..` after a verse for the rest of the chapter: `luke 1.18.., john 3.16` is Luke 1:18-80 and John 3:16.
- List verses with periods: `ps 23.1.3.4` is Psalm 23 verses 1, 3 and 4. Between two numbers `..` is a range, and at the end it runs to the end of the chapter: `lk 1.1..5.7..` is Luke 1:1-5 and 1:7-80.
- A period works like a colon, so you don't need Shift: `gen 1.1`, `jn 1.3-5`, `jn 1.50-2.3`.
- Books: full names, 3-letter codes (`gen`, `mar`, `joh`), common short forms (`jn`, `mk`, `ps`), or any unique start of a name. Numbered books: `1 john`, `1jn`, `1 joh`.
- Type-ahead: start typing a book; ↑/↓ to choose, Tab or Enter to accept, Esc to close.
- Browse: click a book or chapter to read it, or a verse to select it. **Ctrl+click** adds or removes verses (across chapters and books); **Shift+click** selects a range from the last verse clicked; **Ctrl+Shift+click** adds a range. Double-click a chapter to select all of it.
- Search: press **Ctrl+F** and type. Modes: **All words** (any order; `"quoted phrase"`; `faith*` for word starts), **Exact phrase** (`still wat`), **Any word**, and **Regex** (patterns; Help teaches them with examples to copy). Limit it to the Old or New Testament, the Gospels, or one book. Click results to open them (Ctrl/Shift+click for several). In the verse box, `?still waters` or `/still\s+wat/` opens a search.
- Lessons: the **Lesson** tab in My Work holds a lesson, a list of passages, maps and slides with private notes. Build it with **Add to lesson** while you read, save it as a `.txt` file (`Lesson: <title>`, then one reference or `map: <map name>` per line, with `> ` notes), and step through it with **N** / **P** or a clicker's Page Down / Page Up while presenting. **Export…** saves a lesson as a Word document or a PDF, with or without your notes. **Handout…** makes a page to print for the class from the lesson, with blanks to fill in (click the words, or **Suggest blanks**), your questions and a word list, and a separate answer sheet, as Word or PDF. They are kept in the lesson file as `#handout` lines. Old verse lists open as lessons. **Recent** keeps the references you typed and showed; click a line to open it, **Ctrl+click** and **Shift+click** select several, right-click (or **Delete**) deletes, and **Clear list** empties it (it asks first).
- Slides in a lesson: **New slide…** makes one with a heading, points and a picture, arranged by the app, shown whole or one point at a time (**N** / **P**). **Add slides from a file…** brings in a PowerPoint file (with its notes; PowerPoint must be installed), or the pages of a PDF, or pictures, from any slide program. A lesson with pictures is saved as one `.lesson` file (a zip of `lesson.txt` and the pictures); without them it stays a `.txt` file, with `slide: <heading>`, a `# slide:` line of choices and `- ` points. PDF files are read with Mozilla's PDF.js: see `PDFJS-LICENSE.txt`.
- Yearly reading plan: the **Plan** tab in My Work takes you through the Bible in a year, with the Old and New Testament together or straight through, from any start day and with a free day each week if you want one. Tick off each day, move the unread days on if you fall behind, and print the plan as Word or PDF for the class.
- Memory verses: the **Memory** tab in My Work keeps verses to learn by heart. Practice hides a few more words at each step, for you alone or on the display for the class, and verses you know come back less and less often. **Print cards…** saves them as cards to cut out, as Word or PDF.

### Studying

- Strong's: click a word in the text to see its Strong's Hebrew or Greek entry; click H/G numbers in an entry to follow them, and **Back** to return.
- **Word study**: above a Strong's entry, **Used in N verses** lists every verse with that Hebrew or Greek word and how the KJV translates it. Click a translation to list only its verses, or narrow the list to a testament, the Gospels or a book. A click opens a verse; **+** adds it.
- **Cross-references**: the verses related to the verse you last clicked or showed, ranked by OpenBible.info's votes. Click one to show it (with Follow on it goes to the display); **+** adds it to the selection (or, if Settings makes a click add it, the click does and **+** is hidden). See `CROSSREFS-LICENSE.txt`.
- **Notes**: your own private notes on a verse or a passage, marked **✎** in the text. Right-click a verse → **Add note…**. They save as you type, references in them are links, and **All notes** lists and searches them. **Save all notes…** and **Bring in notes…** back them up to a text file; the app also keeps 10 daily copies in `%APPDATA%\BibleDisplay\Notes copies`. Notes never go to the display or into prints and exports.
- **Commentary**: Jamieson, Fausset and Brown or Matthew Henry's Concise Commentary on the verse you last clicked or showed, both public domain (see `COMMENTARY-SOURCES.txt`). Buttons above the notes open your online resources (Guzik and Chuck Smith to start with) at that verse's chapter in your web browser; add your own in Settings, with codes such as `{book}` and `{chapter}` for links that follow the passage.
- **Dictionary**: Easton's and Smith's Bible dictionaries, both public domain (see `DICTIONARY-SOURCES.txt`), with Hitchcock's name meanings. Click a word in the text, right-click it → **Look up**, or type a name. To rebuild it, put CrossWire's `Easton.zip`, `Smith.zip` and `Hitchcock.zip` in `data/source/dictionaries/` and run `npm run import-dictionaries`.
- **Topics**: Nave's Topical Bible and Torrey's New Topical Textbook, both public domain (see `TOPICS-SOURCES.txt`). Type a subject, or see which subjects cite the verse you last clicked or showed. **▸** writes a point's verses out, and **+** adds them all to the selection. To rebuild it, put CrossWire's `Nave.zip` and `Torrey.zip` in `data/source/topics/` and run `npm run import-topics`.
- **Roll up all**, at the top of **Find** or **Study**, folds all that column's sections to their names; **Open again** opens the ones that were open.
- Drag the edge beside **Find** or **Study** to widen or narrow it (← → when the edge has focus; double-click for the standard width).
- **Settings** (top row): choose whether clicking a cross-reference, a search result or a verse in Browse replaces the selection or adds to it (in Browse, Shift+click then adds the range too), whether the display shows the logo or a blank screen when it has no verses, whether the audio goes on to the next chapter, and which online resources appear in the Commentary section.
- **Maps**: 81 Bible maps (Biblica Open Bible Maps and G. A. Smith's 1915 atlas). The maps for the chapter you are reading are listed first; open one in a tab, zoom and drag, and send it to the display. See `MAPS-LICENSE.txt` for their terms. To rebuild the map pictures: `npm run import-maps`.
- **Harmony**: the life of Christ in order, with what each Gospel tells of an event side by side, for you or on the display. The order is that of A. T. Robertson's harmony of 1922, public domain (see `HARMONY-SOURCE.txt`); the titles are the app's own, in `data/harmony/titles.txt`. After changing one, or to rebuild it, put Project Gutenberg's `pg36264.txt` in `data/source/harmony/` and run `npm run import-harmony`.
- **Compare**, above the text: the American Standard Version, the World English Bible and the Berean Standard Bible beside the King James Version, each verse level with its partners, for you and, if you like, the class. **Show other translations** in its menu hides them all and brings the same ones back; **Verses not in a translation…** lists the verses the others do not have. All three are public domain, from eBible.org (see `TRANSLATIONS-SOURCES.txt`). To rebuild them, unzip `eng-asv_usfm.zip`, `engwebp_usfm.zip` and `engbsb_usfm.zip` into folders of those names in `data/source/translations/` and run `npm run import-translations`.
- Highlight: drag across words, then pick a color in the toolbar that pops up, or **B** for bold and **U** for underline (**Ctrl+B**, **Ctrl+U**), with or without a color. **Remove all** clears the selected part.
- Right-click the text to **Save verse list…** (re-importable), **Save verse text…** (full text), **Print…**, **Add to Recent**, or **Clear** the selected verses.
- **Export…**: save the whole Bible, any books you tick, or passages you type (`ps 23, jn 3:16-18`) as a PDF or plain text. PDFs come in **Standard** (two columns) or **Large print** (18 point), with Jesus' words in red, the book and chapter at the top of every page, and bookmarks; tick **Include Strong's numbers** to print them after the words. The display is not affected while you export.

### Presenting

- **Present** opens the display on your second monitor (or in a window, with only one) and shows the selected verses. With more than one monitor connected, choose which one in the list beside **Present** (or under **Text style → Display**), also while presenting. It fills the monitor, except on the one the study window is on, where it opens in a window you can move and resize. While there are no verses on it, the display shows the Bible Display logo, or a blank screen if you choose that in **Settings**.
- Reading and searching then stay private. **Send to display** or **Ctrl+Enter** replaces what is on the display; **Follow** starts ticked and sends every change at once; untick it to keep your reading private until you send. The choice is remembered.
- **Follow audio** (off at first): while the audio plays, the display shows the chapter being read, dims all but the verse being read, and scrolls along. Another passage or map sent meanwhile stays until Play is pressed again or the next chapter starts.
- **Blank** or **B** hides the verses for a moment and shows the logo (or the blank screen). **▲ ▼** scroll the display, as does the mouse wheel over its small picture. **A− A+** change its text size.
- Tick **Show on display** in Strong's to send the open entry too, in a band under the verses, with the word tinted.
- **Teacher view** (or **T**): fills the study window with what the class sees, the lesson step's private note in large letters, the next step, and a clock with the minutes left until a time you set. **Esc** goes back and clears nothing; **/** goes back to the verse box. The class never sees it.
- **Stop** closes the display, so that monitor shows the Windows desktop. For a short pause use **Blank**.

### Listening

- The bar under the reading pane plays the chapter being read: **▶/⏸** or **Ctrl+Space**, drag to jump, volume and mute (click **🔊**), speed 0.75×–1.5×. The volume is remembered; the mute is not. Opening another chapter stops it; **Auto-continue** goes on into the next chapter. In **Selected verses** view only the selected passages are played, one after another (this needs verse times, unless a passage is a whole chapter). Audio changes the display only with **Follow audio**.
- **The verse being read** is marked in the reading pane and kept in view while the chapter's audio plays (when the recording has verse times); scroll away and the text stays put until you click the reference on the audio bar. **Track verse** on the audio bar, or Settings, turns it off and on. The display shows it only with **Follow audio**.
- **Play from a verse**: right-click a verse of the chapter playing in the audio bar → **Play from verse N**; it always starts at a verse's beginning. Wrong place? While it plays, right-click → **Verse N starts here** (saves the spot you hear), **Start ½ second earlier/later** (saves it and plays from the new start, so you can hear it), or **Use the automatic time**; corrections are saved in this computer's settings. LibriVox verse times ship with the app (`resources/audio/librivox-verses.json`, built by `npm run import-verse-times`).
- **Verse times for your own recordings** (e.g. Scourby): audio settings → My recordings → **Find verse times…**. The first time it downloads the speech pack (about 250 MB: embedded Python, faster-whisper and the `base.en` model) into `%APPDATA%\BibleDisplay\speech`, checks its SHA-256, and keeps it. It then reads each recording without verse times in the background, at low priority, with Pause, Stop and carry-on; **a whole Bible takes several hours (about 5 on a fast desktop, overnight on most laptops)**. Verse starts are found from the words heard and moved to the pauses between verses. They are saved in `Bible Display verse times.json` beside the recordings (or, if that folder can't be written to, in `%APPDATA%\BibleDisplay\verse-times`). Recordings are matched by size and a fingerprint of their first and last 64 KB (`src/main/audio/fingerprint.ts`), not their date, so the file can be given to any teacher with the same recordings. Developers can make the same file with the larger `small.en` model: `npm run own-verse-times -- "<recordings folder>"` (about 15–16 hours for a whole Bible).
- **⚙ Audio settings**: download the free LibriVox KJV reading (Michael Armenta, public domain, 2.9 GB) once into a folder you choose (`Documents\Bible Display Audio` unless you change it); if it stops, press **Download** again: files already downloaded are kept, and the file that was cut off starts again. Or choose a folder of your own chapter recordings (`Genesis 01.mp3`, `Psalm 023.mp3`, `Jude.mp3`…). Pick the preferred voice; the other reads the chapters it lacks. The LibriVox reading leaves out Exodus 22, 2 Chronicles 4 and 8, and Job 14. See `AUDIO-LICENSE.txt`.

## License

Copyright © 2026 Landmark Missionary Baptist Church of Banning CA. Free to install, use, copy, and share; may not be sold or modified. See [LICENSE.txt](LICENSE.txt). The King James Version text is in the public domain.

## Development

New to the code? Start with the [developer's manual](docs/developer-manual.md): setup, building, testing, releasing, and where everything is.

```bash
npm install          # also rebuilds better-sqlite3 for Electron
npm run dev          # run the app
npm test             # run tests (inside Electron's Node)
npm run typecheck
npm run dist         # bump the patch version, then build the Windows installer into release/
```

### Release notes

Help → **Release notes** shows `src/shared/releaseNotes.ts`. Before `npm run dist`, add the next version's notes at the top of that file; the build stops if they are missing (`npm run check-release-notes`).

### Publishing the speech pack

`npm run build-speech-pack` builds `release/speech/bible-display-speech-1.zip` (embedded Python 3.11, faster-whisper without onnxruntime, the `base.en` model, `data/audio/find-words.py`) and checks that it runs. Upload the zip to the GitHub release `speech-pack-1`, then copy `release/speech/speech-pack.json` to `resources/audio/` and commit it; the app downloads from the address in that file and checks its SHA-256. Until then "Find verse times" is not offered (`npm run check-audio` notes this).

### Rebuilding the Bible database

`resources/bible.db` is generated from the public-domain KJV OSIS file at
https://github.com/seven1m/open-bibles (`eng-kjv.osis.xml`). To regenerate it, save that file as
`data/source/eng-kjv.osis.xml` and run `npm run import-kjv`.

### Rebuilding the audio timing table

`resources/audio/librivox-files.json` (the LibriVox files and their chapters) comes from `npm run import-librivox-list`.
`resources/audio/librivox-timings.json` (where each chapter starts) comes from `npm run import-audio-timings`, which
downloads the reading into `data/source/audio/` and finds the chapter announcements with Whisper. Set Whisper up once:

    py -3.11 -m venv data\source\audio\.venv
    data\source\audio\.venv\Scripts\pip install faster-whisper

Corrections go in `data/audio/timing-fixes.json`. `npm run check-audio` checks both files (`npm run dist` runs it).

### Adding Strong's numbers and dictionaries

`resources/bible.db` also holds Strong's numbers for each KJV word and the Strong's Hebrew and Greek dictionaries (all public domain). To rebuild them, put these in `data/source/` and run `npm run import-strongs` (it never changes the verse text):

- `eng-kjv2006_usfm/` — unzip https://ebible.org/Scriptures/eng-kjv2006_usfm.zip
- `StrongHebrewG.xml` — https://raw.githubusercontent.com/openscriptures/strongs/master/hebrew/StrongHebrewG.xml
- `strongsgreek.xml` — from https://raw.githubusercontent.com/openscriptures/strongs/master/greek/StrongsGreekDictionaryXML_1.4.zip

Use these XML files, not Open Scriptures' JSON versions (those carry a CC-BY-SA license).

`resources/bible.db` also holds cross-references from OpenBible.info (CC BY 4.0). To rebuild them, download
https://a.openbible.info/data/cross-references.zip, unpack `cross_references.txt` into `data/source/crossrefs/`, and run
`npm run import-crossrefs`. `npm run check-crossrefs` checks them (`npm run dist` runs it).
