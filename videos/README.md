# Instruction videos

The videos are made from the scripts in `scripts/`: the app drives itself while it is recorded, and your voice is laid
under each scene.

1. `npm run videos:voiceover` writes `voiceover.md`: every scene's words and the file name to save.
2. Record one file per scene into `videos/audio/` (WAV or MP3), named as listed, e.g. `13-01.wav`.
3. `npm run videos` records the screen and builds the videos (`npm run videos:record` and `npm run videos:build` do
   one half each; add a video number to do only that one, e.g. `npm run videos:build -- 13`).
4. The finished videos are in `videos/out/`; each scene is also in `videos/out/scenes/`.

Scenes with no audio yet are built silent, with captions, at an estimated length, so you can check the pacing first.
After re-recording a line, `npm run videos:build` is enough; the screen does not need recording again.

ffmpeg must be installed: `winget install Gyan.FFmpeg`. Don't touch the mouse or keyboard while `videos:record` runs.
