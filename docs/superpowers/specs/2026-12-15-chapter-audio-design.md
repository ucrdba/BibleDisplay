# Chapter Audio — Design Spec

**Date:** 2026-12-15
**Status:** Draft, for review

## 1. Purpose

Let a teacher listen to the chapter being read, in class over the room's speakers or alone for
study. Two voices are supported: the free LibriVox KJV reading, downloaded once inside the app, and
recordings the user already owns, read from a folder they choose.

## 2. Scope

**In scope**
- A slim audio bar at the bottom of the reading pane that plays the chapter in the reading pane.
- Two sources: **LibriVox** (the complete KJV read by Michael Armenta, LibriVox project 10501,
  public domain) and **My recordings** (a folder of chapter files the user owns, e.g. a Scourby set).
- A preferred voice in settings; the other voice fills chapters the preferred one lacks.
- A one-time, resumable download of the 127 LibriVox files into a folder the user chooses
  (default `Documents\Bible Display Audio`).
- A chapter timing table for the LibriVox files, built once with Whisper speech recognition and
  shipped in the installer.
- An Audio settings window, saved audio settings, Help and README text, and `AUDIO-LICENSE.txt`.

**Out of scope**
- Verse-by-verse highlighting (follow-along). The timing job keeps word timings so it can be added
  later without re-running Whisper.
- Any change to the display, and playing sound through anything but the study computer's default
  output.
- Downloading from sites without written permission (including the Scourby site the user found).
- Playlists, reading plans, and audio in the installer.
- A macOS version (see the decision of 2026-12-15).

## 3. Sources

### 3.1 LibriVox

- Project: "Bible (KJV), Complete", https://librivox.org/ (id 10501), Internet Archive item
  `bible_kjv_complete_2001_librivox`. One reader, 100:45:26 in all, 64 kbps MP3, about 2.9 GB.
- 127 files, `bible_001_kjv_64kb.mp3` … `bible_127_kjv_64kb.mp3`, each holding several chapters
  (e.g. 001 = Genesis 1–14). Every chapter from Genesis 1 to Revelation 22 is present.
- Two chapters run across two files: **Deuteronomy 25** (files 018 and 019) and **Acts 10**
  (files 102 and 103).
- Files are downloaded from `https://archive.org/download/bible_kjv_complete_2001_librivox/<name>`.
  The file list, with each file's expected byte size, is generated once from archive.org's item
  metadata and committed as `resources/audio/librivox-files.json`.

### 3.2 My recordings

- Any folder of `.mp3` files, one chapter per file. Subfolders are not scanned.
- Names are matched by the rules in 5.1. The user's Scourby set is the reference case: 1,161 files
  such as `Genesis 01.mp3`, `Psalm 001.mp3`, `Revelations 22.mp3`, and one-chapter books with no
  number (`Obadiah.mp3`, `Philemon.mp3`, `2 John.mp3`, `3 John.mp3`, `Jude.mp3`). It has no Acts.

## 4. Chapter timing table

### 4.1 File

`resources/audio/librivox-timings.json`, committed to git (about 100 KB):

```json
{
  "source": "librivox-10501",
  "chapters": {
    "Gen 1": [{ "file": "bible_001_kjv_64kb.mp3", "start": 12.4, "end": 301.9 }],
    "Acts 10": [
      { "file": "bible_102_kjv_64kb.mp3", "start": 3712.0, "end": 3988.1 },
      { "file": "bible_103_kjv_64kb.mp3", "start": 8.2, "end": 160.5 }
    ]
  }
}
```

- Keys use the app's existing book codes and chapter numbers.
- `start` is where the chapter announcement begins ("Chapter ten"), so the listener hears it.
  `end` is the next chapter's `start` in the same file, or the end of the file.
- Seconds, to one decimal place.

Word timings from Whisper are kept outside git in `data/source/audio/words/<file>.json` for the
later follow-along work.

### 4.2 Building it

`npm run import-audio-timings` (developer only; teachers never run it):

1. Downloads any missing LibriVox files into `data/source/audio/` (git-ignored), with the generic
   User-Agent `audio-import-script/1.0`.
2. Runs Whisper locally (Python, model `small.en`, word timestamps) on each file not yet
   transcribed, saving the transcript next to it, so a re-run only redoes missing files.
3. Finds chapter announcements: a transcript phrase "chapter <number>" (words or digits), and for
   the first chapter of a book also the book's name. For one-chapter books and book starts, the
   book's name is enough.
4. Applies `data/audio/timing-fixes.json`, a hand-written list of corrections (`{ "Acts 10": [...] }`)
   that overrides what was found. It starts empty.
5. Runs the check (4.3) and writes the table only if the check passes; otherwise it lists every
   failing file and chapter.

### 4.3 Check

`scripts/check-audio.ts` (`npm run check-audio`, also run by `npm run dist`, like `check-maps`) fails unless:
- all 1,189 chapters are present;
- each file's chapters are exactly the ones its LibriVox section title names, in Bible order;
- in each file, every `start` < `end`, and parts do not overlap;
- every file named is in `librivox-files.json`;
- the only chapters with two parts are Deuteronomy 25 and Acts 10.

### 4.4 Listening check

Before release, the user listens to the starts of about ten chapters chosen to cover hard cases:
Genesis 1, Deuteronomy 25 (both parts), Psalm 119, Obadiah, Matthew 1, Acts 10 (both parts),
Philemon, 3 John, Revelation 22. Each must begin at the chapter announcement.

## 5. Shared rules (`src/shared/audio.ts`)

Pure functions, no Electron or file access.

### 5.1 Name matching

`matchChapterFile(name: string): ChapterRef | null`

- Only `.mp3` names (any case).
- Pattern: a book name, then optionally a space, dash or underscore and a chapter number with any
  number of leading zeros. A leading book-order prefix such as `01-` or `44_` is ignored.
- Book names: every full name and code the app's reference parser already accepts, plus
  `Psalm`, `Revelations`, `Song of Songs`, `Canticles`, `Philippians`/`Phillipians`.
  Matching ignores case and extra spaces.
- No number: only for a one-chapter book (Obadiah, Philemon, 2 John, 3 John, Jude), meaning
  chapter 1.
- A number larger than the book's chapter count, or an unknown book, gives `null`.

`scanRecordings(names: string[])` returns the matched chapters (a later duplicate of a chapter is
ignored and listed) and the names that did not match.

### 5.2 Choosing the voice

`pickSource(chapter, prefs, have)` returns `{ source: 'own' | 'librivox', filling: boolean } | null`:
the preferred source if it has the chapter; otherwise the other one with `filling: true`; otherwise
`null`.

### 5.3 Settings

```ts
interface AudioPrefs {
  preferred: 'own' | 'librivox'   // default 'librivox'
  ownFolder: string | null        // default null
  ownName: string                 // default 'My recordings'; shown in the bar, e.g. 'Scourby'
  librivoxFolder: string | null   // default null; the dialog suggests Documents\Bible Display Audio
  speed: 0.75 | 1 | 1.25 | 1.5    // default 1
  autoContinue: boolean           // default false
}
```

Stored with the other settings in `user.db`. Normalizing keeps valid values and replaces anything
else with the default.

## 6. Main process (`src/main/audio/`)

### 6.1 Library

`audioLibrary.ts` reports, for each source, which chapters are playable:
- **own:** lists the folder and applies `scanRecordings`;
- **librivox:** a chapter is playable when every file its timing parts name is present in the
  folder with the expected size.

It re-scans when a folder setting changes, when a download finishes, and when the Audio settings
window opens. A missing folder counts as empty.

### 6.2 Download

`librivoxDownload.ts`:
- Downloads the files in `librivox-files.json` order, one at a time, into the LibriVox folder,
  creating the folder if needed.
- Skips files already present with the right size.
- Writes to `<name>.part` and renames when the byte count matches; a wrong size deletes the part
  file and counts as an error for that file.
- Before starting, checks the drive has room for the missing bytes plus 100 MB; if not, it does not
  start and says how much space is needed.
- Retries a failed file up to 3 times, waiting 5 s, 20 s, then 60 s; after that it stops and
  reports the error. Already-finished files are kept.
- Reports progress (files done, bytes done, total bytes) to the study window about twice a second.
- **Cancel**, closing the app, or losing the connection stops it; leftover `.part` files are deleted
  on the next start.

### 6.3 File server

The `bible-audio://` protocol, registered like `bible-map://`:
- `bible-audio://own/<file name>` and `bible-audio://librivox/<file name>`.
- Serves only plain file names directly inside the configured folder (no `/`, `\` or `..`), and only
  `.mp3`. Anything else is 404.
- Supports HTTP Range requests (206 responses), so the player can jump within a file.
- The page's Content-Security-Policy gains `media-src bible-audio:`.

### 6.4 IPC

- `getAudioState()`: prefs, the playable chapters of each source, unmatched and duplicate names,
  and the download state.
- `setAudioPrefs(partial)`, `chooseAudioFolder(kind)` (folder picker, starting at the current or
  default folder), `startLibrivoxDownload()`, `cancelLibrivoxDownload()`.
- Events: `audioStateChanged`, `downloadProgress`.

## 7. The player

### 7.1 What plays

- The chapter in the reading pane; in **Selected verses** view, the chapter of the first selected
  passage. With a map in front, the chapter behind it.
- The source comes from `pickSource`.
- For LibriVox, playback runs over the chapter's timing parts in order (two parts for Deuteronomy 25
  and Acts 10), as one continuous chapter: the progress bar and time cover the whole chapter.
- For My recordings, the whole file.

### 7.2 The bar (`AudioBar.tsx`)

Left to right: **▶/⏸**, the chapter name, a progress bar (click or drag to jump), elapsed / total
time, speed (click steps 0.75×, 1×, 1.25×, 1.5×; pitch kept), the voice name, and **⚙**.

- The voice name is the recordings' name from settings (default "My recordings", e.g. "Scourby")
  or "LibriVox"; when filling a gap it says so: "LibriVox (no Scourby for Acts)", or
  "Scourby (no LibriVox for …)" the other way round.
- No audio set up (no folders and no download): the bar shows **Set up audio…**, which opens the
  settings.
- Chapter in neither source: "No recording for Acts 13", ▶ disabled.
- A file that cannot be played (moved, deleted, damaged): "Can't play this recording", ▶ disabled
  until the chapter changes or the library re-scans.

### 7.3 Behaviour (`useChapterAudio.ts`)

- ▶ starts the chapter, or resumes where it paused.
- Reaching the chapter's end stops, unless **auto-continue** is on: then the reading pane moves to
  the next chapter (Revelation 22 is the last) and it plays.
- Opening another chapter yourself stops playback and leaves the bar ready for the new chapter; it
  never starts by itself.
- Auto-continue moving the reading pane is an ordinary chapter change: it never sends anything to
  the display, whether presenting or not, Follow ticked or not (Follow sends selected verses, and
  moving chapters does not change the selection).
- **Ctrl+Space** plays and pauses (not while typing in a text box).
- Speed is saved and applies at once.

## 8. Audio settings window (`AudioSettings.tsx`)

- **Preferred voice:** LibriVox or My recordings.
- **LibriVox reading (Michael Armenta, public domain):** folder and **Change…**; **Download
  (2.9 GB)** / progress "Downloading 34 of 127 — 1.1 GB of 2.9 GB" with **Cancel** / "Ready: all
  1,189 chapters" / the last error.
- Changing the LibriVox folder never moves files; files already in the new folder are recognised.
- **My recordings:** a name (default "My recordings"), folder and **Choose…**; summary "1,161 chapters found. Missing: Acts" (books
  with no chapters found are named; partly missing books say how many chapters are missing); a
  **Show unmatched files** list.
- **Auto-continue into the next chapter** tick box.

## 9. Help, README and license

- Help and README: a "Listening to the Bible" section covering setup, the bar, the voices and gap
  filling, the download, and Ctrl+Space.
- `AUDIO-LICENSE.txt`, installed with the app: the LibriVox reading is public domain (LibriVox,
  read by Michael Armenta); the timing table is part of Bible Display; "My recordings" are the
  user's own files, which the app plays but never copies or shares.

## 10. Testing

- **Name matching:** the Scourby names (`Genesis 01`, `Psalm 001`, `Revelations 22`, `Jude`,
  `2 John`), other styles (`01-Genesis-01.mp3`, `Gen_1.mp3`, `1 Cor 13.mp3`), and non-matches
  (`notes.mp3`, `Genesis 51.mp3`, `Psalms.mp3`, `cover.jpg`).
- **pickSource:** preferred, filling, neither.
- **Timing check:** catches a gap, an overlap, wrong order, a missing chapter, an unknown file.
- **Download** (fake HTTP server, temp folder): resume after a cut, skip finished files, wrong size,
  retry then give up, cancel, leftover `.part` cleanup, low disk space.
- **File server:** Range requests; refuses `..`, subfolders and non-`.mp3`.
- **Player** (fake audio element): stops at the chapter end, plays both parts of Acts 10 as one,
  auto-continue moves the reading pane, a chapter change stops playback, the display is never sent
  anything.
- **Settings:** round trip and defaults for bad values.
- **Real-app check with the user:** a Scourby chapter, Acts from LibriVox filling the gap,
  Acts 10 across two files, speed, auto-continue, and a short download that is cancelled and
  resumed.
