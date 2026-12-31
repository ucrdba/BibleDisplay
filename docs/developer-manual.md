# Bible Display developer's manual

How to set up, build, test, change and release Bible Display, and where everything is.

It describes version 0.1.55. For what the app does and how people use it, see the [README](../README.md).

## Contents

1. [The app in one page](#1-the-app-in-one-page)
2. [Set up a computer](#2-set-up-a-computer)
3. [Run the app](#3-run-the-app)
4. [Test the app](#4-test-the-app)
5. [Build and release the installer](#5-build-and-release-the-installer)
6. [How the app works](#6-how-the-app-works)
7. [Where everything is](#7-where-everything-is)
8. [The user's data](#8-the-users-data)
9. [The Bible data and how to rebuild it](#9-the-bible-data-and-how-to-rebuild-it)
10. [Common changes, step by step](#10-common-changes-step-by-step)
11. [Instruction videos](#11-instruction-videos)
12. [Problems and fixes](#12-problems-and-fixes)

## 1. The app in one page

Bible Display is a Windows desktop program. The teacher reads, searches and prepares in the **study window**. The class sees only the **class screen**, a second window on a monitor or projector, or shared in Zoom or Google Meet.

| Part | What it is built with |
|---|---|
| Desktop program | Electron 44 |
| Windows and controls | React 19, TypeScript 7, plain CSS |
| Building the code | electron-vite (Vite) |
| Databases | SQLite, through `better-sqlite3` |
| Word and PDF files | `docx` and `pdfkit`; PDF.js reads PDFs |
| Tests | Vitest for parts, Playwright for the whole app |
| Installer | electron-builder, which makes an NSIS installer |

It works without the internet. It goes online only when the user asks for something that needs it: downloading the LibriVox audio or the speech pack, or opening a link in the web browser.

### Quick start

```powershell
git clone https://github.com/ucrdba/BibleDisplay.git
cd BibleDisplay
npm ci
npm run import-maps      # downloads the map pictures, which are not in git
npm run typecheck
npm test
npm run build
npx electron . --user-data-dir="$env:TEMP\bible-display-dev"
```

## 2. Set up a computer

### What to install

| Tool | Needed for | Notes |
|---|---|---|
| Windows 10 or 11, 64-bit | Everything | The app is made for Windows only. |
| Git | Everything | |
| Node.js | Everything | Version 24.15 or newer in the 24 line. Built and tested with 24.20. Some of the test packages refuse older ones. |
| PowerPoint | The PowerPoint import, and filming video 28 | The rest of the app works without it. |
| ffmpeg | Making the instruction videos | `winget install Gyan.FFmpeg` |
| Python 3.11 | Rebuilding the audio timing tables or the speech pack | Not needed for ordinary work. |

### Install the packages

```powershell
npm ci
```

`npm ci` installs exactly the versions in `package-lock.json`. Use `npm install` only to add or update a package. Afterwards, a `postinstall` step prepares `better-sqlite3` for Electron.

### What a fresh clone does not have

These are left out of git (see `.gitignore`) because they are large or can be made again:

| Folder or files | What it is | How to get it |
|---|---|---|
| `resources/maps/*.jpg` | The 81 map pictures | `npm run import-maps` (downloads from Wikimedia Commons, which limits the speed) |
| `videos/out/` | The finished instruction videos | Copy it from the main computer, or make them again (section 11) |
| `videos/audio/` | The narration recordings | **Not in git, so back it up:** it can't be made again without recording. |
| `data/source/` | The downloads the Bible data is built from | Only needed to rebuild the data (section 9) |
| `out/`, `release/` | The built code, and the installers | `npm run build`, `npm run dist` |

The databases (`resources/bible.db`, `resources/topics.db` and `resources/translations/*.db`) **are** in git, so the app runs right after a clone. Without the map pictures, the maps are listed but can't be shown, and `e2e/lessons.spec.ts` and `e2e/slides.spec.ts` fail. Without the videos, Help has no videos.

## 3. Run the app

> **Use a separate settings folder.** Without one, a development run uses `%APPDATA%\BibleDisplay`, the same folder as the installed program: your real notes, lessons and highlights. Only one copy can use a folder at a time, so if the installed program is open, yours just brings that one to the front and closes.

### The built app, with its own settings

This is the safest way to try a change:

```powershell
npm run build
npx electron . --user-data-dir="$env:TEMP\bible-display-dev"
```

Delete that folder to start again as a new user. Close the app first.

### With changes showing as you save

```powershell
npm run dev
```

Changes to the windows appear at once. After a change to the main process (`src/main`) or the preload script (`src/preload`), stop it with **Ctrl+C** and start it again. This command uses your **real** settings folder, so close the installed program first.

### Look inside a window

The app has no menu, so the usual shortcut for the developer tools does nothing. Start it with a debugging port instead:

```powershell
npx electron . --user-data-dir="$env:TEMP\bible-display-dev" --remote-debugging-port=9222
```

Then open `chrome://inspect` in Chrome and click **inspect** under the window you want. If it isn't listed, click **Configure…** and add `localhost:9222`. Messages from the main process appear in the terminal.

## 4. Test the app

### Three kinds of checks

| Check | Command | What it covers |
|---|---|---|
| Types | `npm run typecheck` | TypeScript in the app, the tests and the tools |
| Unit tests | `npm test` | Almost 2,000 tests of single parts, with stand-ins for the rest. About half a minute |
| Whole-app tests | `npm run e2e` | Builds the app, starts it, and clicks and types as a person would |

Run all three before a release. While working, run the types and the tests near your change.

### Unit tests

They use Vitest, running inside Electron's own Node so that `better-sqlite3` loads.

```powershell
npm test                                       # all of them
npm test -- tests/shared/parser.test.ts        # one file
npm test -- tests/renderer                     # one folder
npm test -- -t "part of a test's name"         # by name
npm run test:watch                             # again after every save
```

| Folder | What it tests |
|---|---|
| `tests/shared/` | The rules in `src/shared`: references, search, lessons, plans |
| `tests/main/` | Databases, files, windows, audio, and Word and PDF output |
| `tests/renderer/` | React components and hooks, in jsdom (a pretend browser) |
| `tests/data/` | The importers, and the real databases in `resources/` |
| `tests/videos/` | The video tools |
| `tests/helpers/` | Shared stand-ins |

The most useful helpers:

- `tests/helpers/fakeControlApi.ts`: a pretend `window.bible`, so a component runs without the main process. **When you add a call to `ControlApi`, add it here too.**
- `tests/helpers/studyWindow.tsx`: draws the whole study window for a test.
- `tests/helpers/fixtureBible.ts`: a small Bible database.
- `tests/helpers/renderHook.tsx`: runs one hook on its own.

A few tests skip themselves when files are missing, such as the map pictures or `data/source/topics`.

### Whole-app tests

They use Playwright, but need no browser download: they start the Electron app in `out/`.

```powershell
npm run e2e                                    # build, then run them all, one after another
npm run build                                  # build first when running only some
npx playwright test e2e/lessons.spec.ts        # one file
npx playwright test -g "part of a test's name" # by name
npx playwright show-report                     # what failed, with a trace of each step
```

**They test the built app.** After changing code, build before running `npx playwright test`, or you will be testing the old version.

Each test starts with its own temporary settings folder, and its own Documents folder (`e2e/support/ownDocuments.cjs`), so your own data is not touched. `e2e/support/standIns.ts` replaces the open and save dialogs, and stops files and web pages from really opening. Windows open on your screen while they run; leave the mouse and keyboard alone.

Two tests are special:

- `e2e/zoom.spec.ts` checks that the class window keeps drawing while another window covers it. Playwright hides that problem, so this test drives the app through `e2e/support/coveredDisplay.cjs` instead. It must really cover the window, so run it alone.
- `e2e/find-verse-times.spec.ts` uses `e2e/fixtures/fake-find-words.cjs` in place of the real speech tool.

### What the tests can't tell you

Try these by hand when you change something near them:

- a real projector, and switching it between Duplicate and Extend
- a real Zoom or Google Meet meeting, with sound
- importing a real PowerPoint file, with PowerPoint installed
- installing over an older version

## 5. Build and release the installer

### Only the code

`npm run build` writes the built app to `out/`. It makes no installer.

### The installer

1. **Commit your work**, and run all the checks in section 4.
2. **Write the release notes.** Add a block for the **next** version at the top of `src/shared/releaseNotes.ts`, and commit it. The build stops if it is missing.
3. **Build:**

   ```powershell
   npm run dist
   ```

   This checks the data, raises the version number in `package.json` by itself (0.1.55 becomes 0.1.56), builds the code and makes the installer. **Never raise the version by hand first**, or it will be raised twice.
4. **Check the result** in `release/`:
   - `BibleDisplay Setup <version>.exe` is the installer, about 430 MB with the videos.
   - `win-unpacked\` is the same program, not packed. Start the `.exe` in it with `--user-data-dir=<folder>` to try the packaged app without installing it.
   - `latest.yml` holds the installer's SHA-512 checksum.
5. **Commit the new version number** and push:

   ```powershell
   git add package.json package-lock.json
   git commit -m "chore: release 0.1.56"
   git push origin main
   ```

6. **Share the installer.** It is too big for email, so upload it, for example to Google Drive.

If the build fails after the version was raised, put both files back before trying again: `git checkout -- package.json package-lock.json`. That throws away any other uncommitted change in those two files.

### What `npm run dist` checks first

| Check | Stops the build when |
|---|---|
| `check-release-notes` | The next version has no release notes |
| `check-maps` | A map picture is missing |
| `check-audio` | The LibriVox list or timing tables are wrong |
| `check-crossrefs`, `check-commentary`, `check-dictionaries`, `check-topics`, `check-harmony`, `check-translations` | That data is missing or incomplete |
| `check-videos` | Never: it only **warns** when videos are missing. Read its line, or you may ship an installer without them. |

### Things to know

- **The installer is not signed.** Windows warns about an unknown publisher; people click **More info**, then **Run anyway**. Signing needs a certificate that has to be bought. The word "signing" in the build log does not mean the file is signed.
- **There are no automatic updates.** People run the new installer over the old version. Their settings stay.
- **What goes into the installer** is listed under `build` in `package.json`. Files under `extraResources` are copied beside the program. A new data file must be added there, or it will work in development and be missing once installed.
- **Old installers stay in `release/`** and take several gigabytes. Delete the ones you no longer need.

## 6. How the app works

### Three kinds of code

```mermaid
flowchart LR
  subgraph main["Main process (src/main)"]
    IPC["ipc.ts"]
    DB[("bible.db, topics.db,<br>translations")]
    USER[("user.db")]
  end
  STUDY["Study window<br>ControlScreen"]
  CLASS["Class screen<br>DisplayScreen"]
  STUDY <-->|"window.bible.control"| IPC
  IPC -->|"window.bible.display"| CLASS
  IPC --- DB
  IPC --- USER
```

- **The main process** (`src/main`) opens windows, files and databases. It is the only part that can touch the computer.
- **The windows** (`src/renderer`) are web pages drawn with React. Both load the same page; the address ends in `#/control` or `#/display`, and `main.tsx` draws the right one.
- **The preload script** (`src/preload/index.ts`) is the bridge. It gives the windows one object, `window.bible`, and nothing else.
- **Shared code** (`src/shared`) is used on both sides. It holds the rules and types, and never touches files or the screen, which makes it easy to test.

### From a click to the class screen

1. The teacher types `jn 3:16`. `src/shared/parser.ts` reads it, and `useSelection.ts` asks the main process for the verses.
2. `ControlScreen.tsx` works out what is in front: verses, a map, a slide or the harmony.
3. `usePresenting.ts` decides whether to send it. With **Follow** on it goes at once; otherwise it waits for **Send to display**. This is the only code that tells the class screen what to show.
4. It calls `window.bible.control.present(state)`. The main process keeps that `DisplayState` and passes it on.
5. `DisplayScreen.tsx` draws it. A class screen that opens later asks for the kept state with `display.ready()`.

Private things, such as notes and lesson notes, are never put in a `DisplayState`. Keep it that way.

### Rules that keep it safe

- Windows can't reach Node or files directly, can't leave the app's own page, and can't open other windows, except the pop-outs.
- The main process checks what the windows send. Follow the pattern in `ipc.ts`: take `unknown`, then use a `normalize…` or `is…` function.
- A window never names a file to open or save. It asks; the main process shows the dialog.
- `src/renderer/index.html` holds the Content-Security-Policy: no outside scripts, pictures or sound.
- Pictures, audio and videos reach the windows through the app's own addresses, set up in `src/main/index.ts`:

| Address | What it gives |
|---|---|
| `bible-map://<map id>/` | A map picture |
| `lesson-picture://…` | A picture in the open lesson |
| `bible-audio://<source>/<file>` | A chapter recording |
| `app-video://local/<id>.mp4` | An instruction video or its captions |

### How a verse is named

Most of the code names a verse by three numbers: book (1 to 66), chapter and verse. As text it is `43.3.16`, which is John 3:16. `src/shared/books.ts` lists the books.

## 7. Where everything is

### The top folder

| Path | What it is |
|---|---|
| `src/` | The app |
| `tests/`, `e2e/` | Unit tests, and whole-app tests |
| `data/` | Importers that build the Bible data |
| `resources/` | The finished data that ships with the app |
| `scripts/` | The checks before a release, the icons and the speech pack |
| `videos/` | Scripts and tools for the instruction videos |
| `build/` | The icon: `icon.svg` is the original, and `npm run icons` makes the others |
| `docs/superpowers/specs/`, `docs/superpowers/plans/` | The design and the build plan of each larger feature: why things are as they are |
| `package.json` | Commands, packages, the version and the installer's contents |
| `electron.vite.config.ts` | How the code is built |
| `vitest.config.ts`, `playwright.config.ts` | Test settings |
| `tsconfig.json` | TypeScript settings |
| `LICENSE.txt`, `*-LICENSE.txt`, `*-SOURCES.txt`, `HARMONY-SOURCE.txt` | The app's license, and where the data comes from |

### `src/main`: the main process

| File | What it does |
|---|---|
| `index.ts` | **Starts here.** Opens the databases and windows, sets up the app's own addresses, and closes everything |
| `ipc.ts` | Answers what the windows ask |
| `windows.ts` | Makes the study window and the class screen |
| `displayWindow.ts`, `displayPick.ts`, `placeDisplay.ts`, `homeMonitor.ts` | Opens the class screen, picks its monitor and puts it there |
| `popouts.ts`, `popoutPlace.ts` | Sections in their own windows, and where they open |
| `bibleDb.ts` | Reads `bible.db`: verses, Strong's, cross-references, commentary, dictionaries |
| `topicsDb.ts`, `translations.ts` | Read the topics and the other translations |
| `loadGroups.ts` | Puts verses together with their highlights and marks |
| `userDb.ts` | Reads and writes the user's settings, highlights, lesson, plan and memory verses |
| `notesDb.ts`, `notesIpc.ts`, `notesCopies.ts` | Notes on verses, and their daily copies |
| `recentFile.ts` | Reads a saved Recent list |
| `lessonFiles.ts`, `lessonPackage.ts`, `lessonPictures.ts` | Opening and saving lessons, with pictures |
| `presentations.ts` | Has PowerPoint turn a presentation into a PDF |
| `pdfFiles.ts` | Fonts and character tables for the PDF reader |
| `mapCatalog.ts`, `videoFiles.ts`, `serveFile.ts` | Maps and videos, and sending files to a window |
| `helpPdf.ts`, `fonts.ts`, `openLink.ts`, `textMenu.ts` | Help as a PDF, the font list, web links, and the right-click menu |

| Folder | What it does |
|---|---|
| `audio/` | `audioService.ts` is the center. `audioLibrary.ts` finds the recordings, `librivoxDownload.ts` downloads them, and `verseFinder.ts` with `speechPack.ts` finds verse times |
| `export/` | Exports the Bible as PDF or text, in a worker thread so the app doesn't freeze |
| `lessonExport/` | Lessons and handouts as Word or PDF |
| `memoryExport/`, `planExport/` | Memory cards and reading plans as Word or PDF |

### `src/shared`: rules used everywhere

| File | What it does |
|---|---|
| `recentList.ts` | The Recent list as a file, and how many entries Recent keeps |
| `ipc.ts` | The name of every message between the windows and the main process |
| `api.ts` | The type of `window.bible`: every call a window can make |
| `types.ts` | The main types, such as `DisplayState` |
| `books.ts`, `bibleIndex.ts`, `chapters.ts` | The books, their chapters and verse counts |
| `parser.ts`, `resolve.ts`, `suggest.ts` | Reading what is typed in the verse box, and suggesting books |
| `pickerSelection.ts` | Selecting verses by clicking, Ctrl and Shift |
| `search.ts`, `regexExamples.ts` | Word search |
| `presenting.ts` | What is on the class screen, and whether it has changed |
| `studyPrefs.ts`, `styles.ts`, `theme.ts` | Saved choices, text styles, and the light and dark colors |
| `panels.ts`, `studyOrder.ts`, `popouts.ts`, `sectionSize.ts`, `columns.ts` | The sections: names, order, own windows, text size, column widths |
| `lesson.ts`, `lessonEdit.ts`, `lessonCheck.ts`, `slides.ts`, `handout.ts` | Lessons, slides and handouts |
| `readingPlan.ts`, `memory.ts`, `notes.ts` | The reading plan, memory verses and notes |
| `audio.ts`, `audioTimings.ts`, `audioTrack.ts`, `verseStarts.ts`, `playlist.ts` | Recordings, and where chapters and verses start in them |
| `strongs.ts`, `wordStudy.ts`, `crossRefs.ts`, `commentary.ts`, `dictionary.ts`, `topics.ts`, `compare.ts`, `maps.ts`, `mapView.ts` | One file for each study tool |
| `harmony.ts`, `harmony.json` | The harmony of the Gospels. The `.json` is built; don't edit it by hand |
| `exportSelection.ts`, `exportLayout.ts`, `exportVerses.ts` | Exporting the Bible |
| `lessonExport.ts`, `printHtml.ts`, `importList.ts` | The choices for exporting a lesson, the page for printing verses, and reading text files |
| `segments.ts`, `wordMarks.ts` | Splitting a verse where its red letters, highlights and marks begin and end |
| `findReferences.ts`, `resourceLinks.ts` | Finding Bible references in notes, and links to online resources |
| `classClock.ts`, `listSelection.ts`, `videos.ts` | The teacher view's clock, selecting lines in a list, and the list of Help videos |
| `releaseNotes.ts` | **What changed in each version.** Edit before each release |

### `src/renderer/src`: the windows

| Path | What it does |
|---|---|
| `main.tsx` | Draws the study window or the class screen |
| `control/ControlScreen.tsx` | **The study window.** The largest file: it joins all the sections together |
| `display/DisplayScreen.tsx` | **The class screen** |
| `verse/` | How verses, slides, maps and columns are drawn for the class. `DisplayLayout.tsx` is also used for the small picture in the study window |
| `base.css`, `control/*.css` | The look of the windows |

In `control/`, `…Panel.tsx`, `…Window.tsx` and `…Dialog.tsx` files are what you see. `use….ts` files are hooks that hold the state and load the data.

| To change this | Look here |
|---|---|
| The reading window | `ReadingPane.tsx`, `ReadingView.tsx`, `ReadingVerse.tsx`, `useReading.ts` |
| The verse box | `ReferenceInput.tsx`, `useSelection.ts` |
| Browse and Search | `BrowsePanel.tsx`, `SearchPanel.tsx`, `useSearch.ts`, `searchRunner.ts`, `search.worker.ts` |
| Presenting and Follow | `PresentBar.tsx`, `usePresenting.ts`, `PreviewPanel.tsx`, `MonitorSelect.tsx` |
| Teacher view | `TeacherView.tsx`, `ClassVerses.tsx`, `ClassClock.tsx` |
| The Recent list | `RecentList.tsx`, `SelectableList.tsx` |
| The buttons or drop-down menus of My Work | `WorkChoices.tsx`; the choice is `workButtons` in `StudyPrefs` |
| Lessons and slides | `LessonList.tsx`, `useLesson.ts`, `useLessonFiles.ts`, `SlideWindow.tsx`, `useSlidesFromFile.ts` |
| Handouts | `HandoutWindow.tsx`, `useHandout.ts` |
| Reading plan and memory verses | `PlanPanel.tsx`, `usePlan.ts`, `MemoryPanel.tsx`, `PracticeWindow.tsx`, `useMemory.ts` |
| Audio | `AudioBar.tsx`, `useChapterAudio.ts`, `useAudioDisplay.ts`, `AudioSettings.tsx`, `VerseTimesFinder.tsx` |
| Strong's and word study | `StrongsPanel.tsx`, `StrongsEntryView.tsx`, `WordStudy.tsx` |
| Cross-references, Commentary, Dictionary, Topics, Notes | `CrossRefsPanel.tsx`, `CommentaryPanel.tsx`, `DictionaryPanel.tsx`, `TopicsPanel.tsx`, `NotesPanel.tsx`, each with its `use….ts` |
| Maps, Harmony, Compare | `MapsPanel.tsx`, `MapViewer.tsx`, `HarmonyPanel.tsx`, `HarmonyView.tsx`, `CompareMenu.tsx`, `CompareView.tsx` |
| Highlights, bold and underline | `HighlightToolbar.tsx`, `selection.ts` |
| How sections fold, move and pop out | `Section.tsx`, `ColumnSections.tsx`, `SectionMenu.tsx`, `PopoutWindow.tsx`, `usePopouts.ts` |
| Keyboard shortcuts | `keys.ts` |
| Settings | `SettingsDialog.tsx`, `useStudyPrefs.ts` |
| Help | `HelpPanel.tsx`, `HelpIndex.tsx`, `helpDocument.ts`, `ReleaseNotes.tsx` |

**Pop-outs are drawn by the study window**, in a second window. In a section's code, don't use the global `window` or `document` for sizes, focus or listeners: use the ones from `panelWindow.ts`, or the code will act on the wrong window.

## 8. The user's data

Everything is in `%APPDATA%\BibleDisplay`, unless the app is started with `--user-data-dir`:

| Path | What it holds |
|---|---|
| `user.db` | Settings, highlights, notes, recent references, the open lesson, the plan and memory verses |
| `user.db.bad` | A damaged `user.db` the app set aside before starting a new one |
| `Notes copies\` | Daily copies of the notes; the last 10 are kept |
| `Lesson pictures\` | Pictures in the open lesson |
| `speech\` | The speech pack, once downloaded |
| `verse-times\` | Verse times, when they can't be saved beside the recordings |

LibriVox audio goes to `Documents\Bible Display Audio`, unless the user picks another folder.

`user.db` is a SQLite database:

| Table | What it holds |
|---|---|
| `settings` | One row for each group of choices, as JSON: `study`, `styles`, `audio`, `lesson`, `readingPlan`, `memoryVerses` and others |
| `highlights`, `word_marks` | Colored words; bold and underlined words |
| `notes` | Notes on verses |
| `recent` | References typed and shown |
| `verse_time_fixes` | Verse starts the user corrected |

**Changing what is saved.** People update over older versions, so their old `user.db` must keep working:

- For a new choice, add it to `StudyPrefs` with a default, and read it in the same file's normalizing code. An old file without it then gets the default.
- For a new table, use `CREATE TABLE IF NOT EXISTS`.
- Never rename or remove a saved key without moving the old value over. `moveImportedList` in `userDb.ts` is an example.

## 9. The Bible data and how to rebuild it

You need this only to change the data. The finished files are in git.

| File | What it holds |
|---|---|
| `resources/bible.db` | The KJV, red letters, Strong's, cross-references, commentaries, dictionaries |
| `resources/topics.db` | Nave's and Torrey's topics |
| `resources/translations/*.db` | ASV, World English and Berean, one file each |
| `resources/maps/` | `catalog.json` and the map pictures |
| `resources/audio/` | The LibriVox file list, chapter and verse times, and where to download the speech pack |
| `src/shared/harmony.json` | The harmony of the Gospels |

Each importer reads downloads from `data/source/`. If a file is missing, it stops; most say what to download.

| Command | Put this in `data/source/` | Writes |
|---|---|---|
| `npm run import-kjv` | `eng-kjv.osis.xml` | A **new** `bible.db` |
| `npm run import-strongs` | `eng-kjv2006_usfm/`, `StrongHebrewG.xml`, `strongsgreek.xml` | Strong's, in `bible.db` |
| `npm run import-crossrefs` | `crossrefs/cross_references.txt` | Cross-references, in `bible.db` |
| `npm run import-commentaries` | `commentaries/JFB.zip`, `MHCC.zip` | Commentaries, in `bible.db` |
| `npm run import-dictionaries` | `dictionaries/Easton.zip`, `Smith.zip`, `Hitchcock.zip` | Dictionaries, in `bible.db` |
| `npm run import-topics` | `topics/Nave.zip`, `Torrey.zip` | `topics.db` |
| `npm run import-translations` | `translations/`, with three USFM folders | `translations/*.db` |
| `npm run import-harmony` | `harmony/pg36264.txt` | `harmony.json` |
| `npm run import-maps` | Nothing: it downloads them | The map pictures and catalog |

> **`import-kjv` deletes `bible.db` and starts over.** Afterwards run `import-strongs`, `import-crossrefs`, `import-commentaries` and `import-dictionaries` again, or those tools will be empty.

After an import, run the matching check (such as `npm run check-topics`) and `npm test -- tests/data`. Download addresses, the audio timing tables and the speech pack are covered in the [README](../README.md#development).

Before adding data, check its license, and record where it came from in a `*-SOURCES.txt` file. Everything included now is public domain or free to share with credit.

## 10. Common changes, step by step

### Add a call from a window to the main process

1. Name it in `src/shared/ipc.ts`.
2. Add it to `ControlApi` in `src/shared/api.ts`.
3. Pass it on in `src/preload/index.ts`.
4. Answer it in `src/main/ipc.ts`, checking what it is given.
5. Add it to `tests/helpers/fakeControlApi.ts`.

`npm run typecheck` points out a step you missed in 2, 3 or 5.

### Add a setting

1. Add it to `StudyPrefs`, its default and its reading code in `src/shared/studyPrefs.ts`.
2. Show it in `SettingsDialog.tsx`, and use it in `ControlScreen.tsx`.
3. Test that old saved settings, without it, still load.

### Add a keyboard shortcut

1. Add it in `src/renderer/src/control/keys.ts`, and handle the new action in `ControlScreen.tsx`.
2. Make sure it does nothing while someone is typing.
3. List it under the shortcuts in `HelpPanel.tsx`.

### Add a section to Find or Study

1. Add its name to `src/shared/panels.ts`, `studyOrder.ts`, `popouts.ts` and `sectionSize.ts`.
2. Add where its folded state is saved: `PANEL_KEYS` in `src/main/userDb.ts`.
3. Write its `…Panel.tsx`, and its `use….ts` if it loads data.
4. Place it in `ControlScreen.tsx`.
5. Check it in its own window, at the largest text size and in the dark theme.

### Finish any change

1. Add or update tests.
2. Update `HelpPanel.tsx` if people will notice the change, and the README if it lists the feature.
3. Run the types, the unit tests and the whole-app tests near it.
4. Commit with a prefix: `feat:`, `fix:`, `docs:`, `test:`, `refactor:` or `chore:`. Add files by name rather than with `git add -A`, which would also add personal files in the folder.

## 11. Instruction videos

The app films itself from the scripts in `videos/scripts/`, and recorded narration is laid under each scene. The full steps are in [videos/README.md](../videos/README.md).

| Command | What it does |
|---|---|
| `npm run videos:voiceover` | Writes `videos/voiceover.html`, the words to record, with changes in red |
| `npm run videos:record -- 13` | Films video 13. Leave the mouse and keyboard alone |
| `npm run videos:build -- 13` | Joins the picture and the narration |
| `npm run videos:page` | Makes `release/Bible Display Videos.zip`, which plays in a web browser |

`videos/list.ts` lists the videos, and which Help topic each belongs to. If a change moves or renames a button, check whether a video shows it.

## 12. Problems and fixes

| What you see | Why, and what to do |
|---|---|
| The app opens and closes at once, or the installed one comes to the front | Another copy is using the same settings folder. Close it, or use `--user-data-dir`. |
| An error that names `better-sqlite3`, or a wrong `NODE_MODULE_VERSION` | The database package doesn't match Electron, or plain Node was used. Run `npm ci`, and use `npm test` rather than `npx vitest`. |
| Whole-app tests ignore your change | They test the built app. Run `npm run build` first. |
| Playwright or Electron starts as plain Node, with no window | `ELECTRON_RUN_AS_NODE` is set in your terminal. Clear it: `Remove-Item Env:ELECTRON_RUN_AS_NODE`. |
| `Map pictures missing` | Run `npm run import-maps`. |
| `check-release-notes` stops the build | Add the next version to `src/shared/releaseNotes.ts`. |
| It works in development but not once installed | A file is probably missing from `extraResources` in `package.json`. Try `release\win-unpacked`. |
| A menu or a click acts on the wrong window in a pop-out | The code used the global `window`. See the end of section 7. |
| A whole-app test fails now and then | Close other programs and run that file alone. The lesson tests are sensitive to a busy computer. |
| Git says line endings will change | Files in this project have mixed line endings. Keep the ones a file already has, so a small change stays small. |
