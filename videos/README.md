# Instruction videos

The videos are made from the scripts in `scripts/`: the app drives itself while it is recorded, and your voice is laid
under each scene.

1. `npm run videos:voiceover` writes `voiceover.html`: every scene's words and the file name to save. Words that are not
   in your recordings yet are red, and each scene says whether to record it or keep the recording. `recorded.json` holds
   the words of the recordings. After recording every scene as written, run `npm run videos:voiceover -- --recorded` to
   bring it up to date, so the next changes are the only red ones.
   The picture and the PowerPoint file that video 28 adds to a lesson are in `videos/assets/`, made for the video. Filming it
   needs PowerPoint on the computer.
2. Record one file per scene into `videos/audio/` (WAV or MP3), named as listed, e.g. `13-01.wav`.
3. `npm run videos` records the screen and builds the videos (`npm run videos:record` and `npm run videos:build` do
   one half each; add a video number to do only that one, e.g. `npm run videos:build -- 13`).
4. The finished videos are in `videos/out/` (see Outputs below).

`npm run videos -- 13` passes the number only to the recording half, so to do one video both ways run
`npm run videos:record -- 13` and then `npm run videos:build -- 13`.

Scenes with no audio yet are built silent, with captions, at an estimated length, so you can check the pacing first.
After re-recording a line, `npm run videos:build` is enough; the screen does not need recording again.

ffmpeg must be installed: `winget install Gyan.FFmpeg`. Don't touch the mouse or keyboard while `videos:record` runs.

## Outputs

- `videos/out/<id>.mp4`: the finished video (a 2-second title card, then the scenes), e.g. `13-lessons-teach.mp4`.
- `videos/out/<id>.vtt` and `<id>.srt`: its captions, as separate files (never burned into the picture).
- `videos/out/scenes/<NN>/<NN>-<SS>.mp4`: each scene on its own, with its own `.vtt` and `.srt`.
- `videos/out/catalog.json`: the list of finished videos the app reads; `videos:build` adds or replaces the videos it
  built and keeps the others.

`npm run dist` bundles `videos/out` into the installer. The build prints the size of all finished videos together and
warns past 400 MB.

## A web page of the videos

`npm run videos:page` makes `release/Bible Display Videos.zip`: the finished videos and **Start here.html**, a page that
plays them in any browser without the internet or Bible Display. Use it to show the features to people on a Mac. Run it
again after a video changes. On an iPhone or iPad the page may not play them; open the files in `Videos` instead.
