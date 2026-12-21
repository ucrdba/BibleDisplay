# Start the audio on any verse

## Goal

Right-click a verse and the chapter audio plays from the start of that verse, never from the middle of one. This works for
the LibriVox reading (every teacher) and for the user's own Scourby recordings on this computer. A verse start that is wrong
can be corrected while listening.

## What was measured (2026-12-20)

On 22 Scourby chapters (705 verses) and 36 LibriVox chapters, compared with verse starts taken from Whisper's word times:

- Finding verse starts from pauses and verse lengths, inside the app: 75–78% right (within 0.7 s). Even a perfect choice of
  pause would reach only about 94%, since some verses run on without a pause. Not good enough: not built.
- Speech recognition (faster-whisper, small.en) aligned to the KJV text: 95% of verse starts pinned directly by their first
  words; the rest are filled in from their neighbours. Runs at about 4.7× real time on this computer.

## Where verse starts come from

**LibriVox.** A build script reads the Whisper transcripts already made for the chapter timings
(`data/source/audio/words/*.json`), aligns each chapter's words to its verse text, and writes
`resources/audio/librivox-verses.json`. It ships in the installer (the reading is public domain).

**The user's own recordings.** A script run once on this computer transcribes every recording in the own-recordings folder
with faster-whisper (the existing `data/source/audio/.venv`), aligns them the same way, and writes
`Bible Display verse times.json` into that folder, beside the recordings. It is never part of the installer (the recordings
are copyrighted), and it moves with the folder if the folder is copied to another computer. The script can stop and carry on:
a recording already done (same name, size and fingerprint) is skipped. About 15–16 hours for the whole Bible on this
computer.

Other teachers' own recordings get no verse starts for now: they play from the start of the chapter as today.

## Aligning words to verses

One function, used by both scripts (TypeScript, in `data/lib/audio/`):

- Input: the chapter's words with times (from Whisper) and the chapter's verse texts.
- Words are compared letters only, lower case. The transcript is matched to the verse words in order (longest common runs).
- A verse start is the time of its first word, used only when its first two words were both matched.
- Any verse left without a start is placed between its neighbours by length (syllables), so every verse has a start and
  starts always rise through the chapter.
- Starts are seconds from the start of the chapter's audio (across its parts, as the audio bar counts them), rounded to
  0.01 s.

## File formats

`librivox-verses.json`:

```json
{ "source": "librivox-10501", "chapters": { "Gen 1": [0.0, 7.4, 16.9], "Gen 2": [0.0, 6.1] } }
```

One start per verse, in order. The first verse's start comes after the "Chapter 1" announcement.

`Bible Display verse times.json` (in the own-recordings folder):

```json
{ "version": 2, "files": { "John 03.mp3": { "size": 5012345, "fingerprint": "3f9a…(40 hex digits)", "verses": [3.2, 11.0] } } }
```

A file's entry is used only when its size and fingerprint (a SHA-1 of the size and the first and last 64 KB) still match the recording — so any copy of the same recording matches, whatever its date, and one file can be shared with every teacher who has the same recordings (changed 2026-12-20; version 1 matched by modified time); otherwise that chapter has no verse
starts until the script is run again.

## In the app

The main process loads the verse starts with the rest of the audio (LibriVox at start, the own folder's file whenever the
folder is scanned). A chapter's audio (`ChapterAudio`) gains `verseStarts: number[] | null`: the automatic starts with the
user's corrections applied, or null when there are none.

**Play from a verse.** Right-click a verse in the reading pane: when the chapter playing in the audio bar is that verse's
chapter and it has verse starts, the menu has **Play from verse 16**. It seeks there (0.15 s before the start, so the first
word is not clipped) and plays. Without verse starts the item is not shown.

**Correcting.** In the same menu, while that chapter's audio has verse starts:

- **Verse 16 starts here**: sets the start to where the audio is now, less 0.3 s for the time it takes to react.
- **Start ½ second earlier** / **Start ½ second later**: nudges it.
- **Use the automatic time**: removes the correction (shown only when there is one).

A corrected start must stay after the verse before it and before the verse after it; one that would not is not saved, and
the menu says so in a short note.

Corrections are saved in user.db (table `verse_time_fixes`: voice, file or chapter key, file size, verse, seconds) and always
win over the automatic starts. For own recordings they are tied to the file's name and size, so a replaced recording drops
them.

## Errors

- A missing or damaged verse-times file: no verse starts for those chapters, no error shown (the audio plays as today).
- A file whose verse count does not match the chapter: that chapter is ignored.
- The transcription script reports any recording it could not read and goes on with the next.

## Testing

- Unit: the aligner (exact match, missed words, extra words, a verse with no matched start, rising starts); reading and
  checking both file formats; applying corrections (including the before/after rule); the menu items shown for each case.
- The audio hook: seeking to a verse start across parts.
- `scripts/check-audio` also checks `librivox-verses.json`: every LibriVox chapter has one start per verse, rising, inside the
  chapter.
- E2E: right-click a verse with LibriVox verse starts (test audio stand-in) and it plays from there; a correction is kept
  after a restart.

## Documentation

Help's "Listening to the Bible" topic and the README describe Play from verse and the corrections. The voice-over and videos
do not change.

## Open choice

How playback starts from a verse is the right-click menu (the user's earlier choice was not given; this was the
recommendation). Alternatives: ▶ in the audio bar plays from the selected verse, or clicking a verse number while audio plays
jumps there.

## Out of scope

- Finding verse starts inside the app for other teachers' recordings (would need speech recognition shipped with the app).
- Highlighting the verse being read as the audio plays (the verse starts make this possible later).
