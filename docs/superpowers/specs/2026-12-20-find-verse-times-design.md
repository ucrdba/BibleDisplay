# Find verse times in the app — design

Date: 2026-12-20. Builds on [start the audio on any verse](2026-12-20-verse-audio-design.md).

## Why

Play from a verse works for a teacher's own recordings only when the folder has a verse-times file. Today that file is
made by `npm run own-verse-times`, which needs the source code and a Python set-up, so only the developer can make one.
A teacher with recordings of their own should be able to make it from the app.

## What the teacher sees

In the audio settings, section **My recordings**, below the folder:

- **Find verse times…** shows a short note first: what it does ("Bible Display listens to each recording and notes
  where every verse starts, so you can play from any verse"), that it takes several hours for a whole Bible (overnight
  on most laptops), that it can be paused, stopped and carried on, and that the first time it downloads the speech
  tool (about 250 MB, once). Buttons: **Start** and **Cancel**.
- **First use:** a progress line for the download ("Downloading the speech tool: 120 of 250 MB") with **Cancel**. The
  download is checked before it is used. It is never downloaded again.
- **During the run:** "Finding verse times: chapter 312 of 1,163 (John 3) — about 3 hours left" with **Pause** and
  **Stop**. **Pause** becomes **Resume**. The time left is measured on this computer from the chapters done so far, and
  shown once three chapters are done ("working out the time left…" before then). Bible Display stays usable; each
  chapter offers **Play from verse** as soon as it is done.
- **When it ends:** "Verse times found for 1,160 chapters." If some recordings could not be read: "3 recordings could
  not be read:" and their names, then "They play from the start of the chapter."
- **Stopped, or the app closed mid-run:** the section shows **Carry on finding verse times (851 chapters left)**. Nothing
  done is lost; it carries on from the first chapter without times.
- Recordings that already have verse times (from the script, a shared file, or an earlier run) are skipped. When every
  recording has them, the button reads **Find verse times for new recordings** and is disabled, with the note "All your
  recordings have verse times."
- If the folder is not set, or holds no chapter recordings, the button is not shown.

## The speech pack

One zip, `bible-display-speech-1.zip`, holding everything needed to find words in a recording:

- an embedded Python 3.11 (the official "embeddable package"), with only the packages faster-whisper needs at run time:
  faster-whisper, ctranslate2, tokenizers, numpy and PyAV (for reading MP3). No pip, setuptools, onnxruntime
  (Silero VAD is not used) or Hugging Face download code;
- the base model `base.en` in CTranslate2 int8 form (Systran/faster-whisper-base.en, MIT licence);
- `find-words.py`: like `data/audio/transcribe.py` with the model fixed to the bundled `base.en`, and it also writes the
  **pauses** in the reading (see below). Output: `{"duration", "words": [{word, start, end}], "pauses": [[start, end]]}`;
- the licences of everything in it, and a `VERSION` file.

Built by `npm run build-speech-pack` (a new script, `scripts/build-speech-pack.ts`), on the developer's computer, into
`release/speech/`. It prints the zip's size and SHA-256. The developer uploads the zip once to a GitHub release
(tag `speech-pack-1`) of `ucrdba/BibleDisplay`. The app holds the download address, size and SHA-256 as constants in
`src/main/audio/speechPack.ts`; a new pack means a new number, a new release and new constants.

The model is measured (2026-12-20, 10 Scourby chapters, 335 verses, against `small.en`): 15× real time on the
developer's desktop (about 5 hours for a whole Bible; an estimate of 8–12 hours on a typical laptop), 93.1% of verses
heard directly, 92.5% of starts within ½ second of `small.en`, none more than 2 seconds off; 95% within ½ second with
the pause placement below. whisper.cpp was measured too and rejected: slower (11.6×) and less precise (68%; 88% with
pauses, and 1.8% more than 2 seconds off).

## Pause placement

Scourby, like most readers, pauses between verses. After the verse starts are found from the words, each start is
moved to the end of the nearest pause that ends between 1.2 seconds before and 1.0 second after it, less 0.05 seconds.
A start with no pause in that window stays where it is. The starts must still rise; one that would not stays where it
was.

- `find-words.py` finds the pauses from the decoded audio: 10 ms frames, loudness in decibels, "quiet" below 30% of the
  way from the 10th to the 90th percentile, at least 150 ms long (the values the measurement used).
- The moving is done in TypeScript, `placeAtPauses(starts, pauses)` in `data/lib/audio/alignVerses.ts`, used by the
  app and by `own-verse-times` alike. The script's `transcribe.py` writes pauses too, so the developer's script gains the
  same placement.
- A transcript without `pauses` (old files) is used as before, without placement.

## How the run works

- `src/main/audio/verseFinder.ts` (main process, no Electron imports except through what it is given) runs the job:
  1. lists the recordings in the My recordings folder (`scanRecordings`) and keeps those with no fitting entry
     (`entryFits` on size and fingerprint) in either verse-times file (below);
  2. for each, runs the pack's `python.exe -I find-words.py <recording> <words.json>` as a child process at **below
     normal priority**, one at a time, with a 30-minute limit;
  3. aligns the words to the verse text (`alignVerses`, then `placeAtPauses`), puts the entry in the verse-times file,
     saves it, and tells the audio library to re-read it so the chapter offers Play from verse at once;
  4. reports progress after each chapter: done, total, the chapter, seconds per audio second so far, failures.
- **Pause** stops the child process and keeps the place; **Resume** starts that chapter again. **Stop** stops the child
  and ends the run. Closing the app stops the child (it must never be left running).
- A recording that fails (the child exits with an error, times out, or its output is damaged) is listed and skipped;
  the run goes on. Saving retries briefly when Windows has the file locked (as `own-verse-times` does) and, failing
  that, uses the fallback file.
- While a run is going, Electron's `powerSaveBlocker` (`prevent-app-suspension`) keeps Windows from sleeping. It is
  released on pause, stop, finish and quit.
- Changing the My recordings folder stops a run.
- `src/main/audio/audioService.ts` owns the one job, as it does the LibriVox download; the renderer asks it to start,
  pause, resume and stop over IPC and gets its state with the audio state.

## The download

- `src/main/audio/speechPack.ts`: if `%APPDATA%\BibleDisplay\speech\1\` holds a finished pack (its `VERSION` file
  matches), use it. Otherwise download the zip with the existing `downloadFiles` (`librivoxDownload.ts`: progress,
  retries, stall timeout, free-space check, Electron's `net.fetch`), check its SHA-256 against the constant, unzip it
  into a temporary folder beside the target and rename that into place, then delete the zip.
- A wrong checksum deletes the download and says "The speech tool did not download correctly. Try again." Nothing from
  a download that fails the check is ever run.
- No room: "The speech tool needs 884 MB free on drive C:" (4 times the pack's 221 MB: the zip, the unpacked pack, and room to spare).
- Unzipping uses a small reader of the zip's stored and deflated entries built on Node's `zlib` (no zip library is in
  `package.json` today), so no new dependency and no native module. Entry names with `..` or a drive letter are refused.

## Where verse times are saved

- First choice: `Bible Display verse times.json` in the recordings folder, exactly as the script writes it (version 2,
  matched by size and fingerprint), so it travels with the folder and can be shared.
- If the folder cannot be written to, the app saves to its settings folder instead:
  `%APPDATA%\BibleDisplay\verse-times\<SHA-1 of the folder path, first 16 hex digits>.json`, same format. The run
  reports once: "Your recordings folder can't be written to, so the verse times are kept on this computer only."
- `readOwnVerses` reads both: an entry in the folder's file wins, the fallback file fills the rest. Both must pass the
  same checks (`parseOwnVerseTimes`, `entryFits`).
- When saving to the folder's file, the run keeps every entry already in it (from the script, or shared) and only adds.

## Help and README

The Help topic **Starting the audio on a verse**, part **Verse times for your own recordings**, is rewritten around the
button: the steps, the caution box (now "several hours for a whole Bible — overnight on most laptops"), keeping the
computer plugged in, pausing while teaching, carrying on after closing the app, the one-time 250 MB download, where the
file is saved and the fallback, sharing it with other teachers. The developer script is mentioned last, as the slower,
slightly more accurate choice. README gains the button and the `build-speech-pack` step for releases.

## Testing

- Unit: `placeAtPauses` (moves to a near pause end, leaves a start with none, keeps starts rising, window edges);
  the speech-pack check (good zip used; wrong checksum deleted and reported; a finished pack not downloaded again; no
  room); the verse finder with a fake child process (skips recordings that have times, saves after each chapter, pause
  and resume, stop, a failed chapter listed and skipped, a timed-out chapter, closing kills the child, the fallback
  file when the folder is read-only, keeping existing entries); `readOwnVerses` with both files; the IPC input checks;
  the audio settings states (button, note, download, running, paused, finished with failures, carry on, all done).
- End to end: a fake speech pack in a temporary user-data folder whose `find-words` stand-in writes made-up words for
  the fixture recording; start, see progress, see Play from verse offered, close and reopen, see "Carry on".
- Real check before upload: the built pack on copies of three Scourby chapters in a temporary folder, compared with the
  measurement above. The pack is never built from or tested on the Scourby folder itself.

## Not in this

- Choosing the model in the app (base only), GPU use, running several chapters at once.
- Running after the app is closed.
- Verse times for the LibriVox reading (it already has them).
- Signing the pack; the SHA-256 constant in the signed-by-nobody app is the check, the same trust as the installer.
