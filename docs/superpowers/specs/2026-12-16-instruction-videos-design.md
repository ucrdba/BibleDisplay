# Instruction Videos — Design

Date: 2026-12-16
Status: approved in brainstorming, waiting for the user's review of this document

## 1. Why

Teachers (mostly) and church or ministry volunteers need to learn Bible Display quickly. A short overview plus one
short video per task lets them see the app in use, inside the app, without internet. The user records the voice-over;
everything else (footage, captions, finished videos) is made automatically, so a video can be redone after an app
change with one command.

## 2. Scope

In:
- 16 videos (section 3), each made of scenes with narration the user records.
- A recording tool that drives the real app (a "director"), with a visible pointer, capturing the study window and
  the display window with Electron's own window capture.
- An assembly step (ffmpeg) that makes a finished MP4 per video and a clip per scene, with captions.
- A voice-over document for recording.
- Playing the videos inside the app, from Help, bundled with the installer.

Out (for now): music; uploading to YouTube or Drive; translations; camera footage of a real clicker, monitor or projector;
recording the user's own data.

Audience: mostly teachers preparing and teaching a class; volunteers running the screen in a service. The overview
and most videos follow a teacher; video 6 (presenting) also speaks to volunteers.

## 3. The videos

| # | Video | Target length |
|---|---|---|
| 00 | Overview: what Bible Display does, from opening it to teaching a class | 4–5 min |
| 01 | Installing and first start (two screens, where things are) | 1½ min |
| 02 | Finding verses: the verse box (ranges, lists, `luke 1:18..`) | 2 min |
| 03 | Searching words and phrases (including advanced search help) | 2 min |
| 04 | Browsing books and chapters (including Shift+click ranges) | 1½ min |
| 05 | Reading: chapter and passage views, text style, Strong's | 2 min |
| 06 | Presenting on a monitor or projector: Present, Follow, Blank, text size | 2½ min |
| 07 | Bible maps: open, zoom, show on the monitor or projector | 2 min |
| 08 | Chapter audio: download and play | 1½ min |
| 09 | Cross-references | 1½ min |
| 10 | Highlights | 1 min |
| 11 | Lessons 1: building a lesson and saving it | 2½ min |
| 12 | Lessons 2: having a chatbot write one (Copy AI prompt, Paste lesson) | 2 min |
| 13 | Lessons 3: teaching from a lesson (N/P, a clicker, the note strip) | 2 min |
| 14 | Saving, printing and exporting | 1½ min |
| 15 | Settings and keyboard shortcuts | 1½ min |

About 30 minutes in all. File names use the number and a short slug, e.g. `11-lessons-build`.

## 4. Scripts, scenes and the user's audio

- One script file per video in `videos/scripts/` (TypeScript), e.g. `videos/scripts/11-lessons-build.ts`. A video is
  a list of scenes; each scene has:
  - `narration`: the exact words the user reads;
  - `actions`: what the app does in the scene (click a named button, type text, press a key, open a map, step a
    lesson…), written with the director's helpers (section 5);
  - `tv`: whether the "On the monitor or projector" inset shows in this scene.
- The scripts also produce `videos/voiceover.md`: every video and scene with its narration, the audio file name to
  save (`11-03.wav`) and a target length. The user records from this document.
- Audio: one file per scene in `videos/audio/`, WAV or MP3, named `<video>-<scene>.wav|mp3` (two-digit numbers). A
  short breath of silence at each end is fine; leading and trailing silence over 0.5 s is trimmed.
- With no audio file for a scene, its length is estimated at 150 words a minute (minimum 2 s) and the video is
  built silent with captions, so footage and pacing can be previewed before recording.
- Timing: a scene's actions run from its start; the screen then holds until the narration ends. If the actions
  take longer than the narration, the scene waits for the actions, and the build lists that scene so the action or
  the narration can be adjusted.
- Narration style: friendly, second person ("Click **Add to lesson**…"), short sentences, one idea per scene;
  button and menu names said exactly as on screen; no jargon. Each topic video opens with one line on what it shows
  and ends with where to find the topic in Help.

## 5. Recording (the director)

- `npm run videos:record` records all videos; `npm run videos:record -- 11` records only video 11. It builds the
  app first (as `npm run e2e` does) and launches it with Playwright's `_electron`.
- Each video starts from a fresh demo settings folder made by the tool: a few highlights, some Recent entries, a
  sample lesson file, and chapter audio for one chapter copied from the default audio folder
  (`Documents\Bible Display Audio`); nothing is downloaded. If that folder has no audio, video 08 stops with a message
  saying so. Dialogs, the clipboard and the chatbot answer are stood in for as in `e2e/lessons.spec.ts`. The
  user's own settings are never used.
- The study window is set to exactly 1920×1080; the display window opens as a 1920×1080 window, not full screen.
- Capture: the tool opens a hidden window inside the running app and captures the study window and the display
  window with Electron's window capture (desktopCapturer sources by window, recorded with MediaRecorder) at
  1920×1080, 30 fps, high bitrate — one file per window per video in `videos/recordings/`. Overlapping or off-screen
  windows do not matter. No app code changes: all of this lives in the recording tool and is injected at run time.
- The pointer: an overlay drawn on top of the study window during recording only — a soft-edged arrow that glides
  to each control before it is used, a ring that pulses on each click, and a small key label in a corner ("N",
  "Page Down", "Ctrl+Enter") when a key is pressed.
- Pacing: a short pause before each action; typing at a readable speed. Each scene's start and end times are logged
  next to the recordings for cutting.
- Failures: if an action cannot be done (a button is not found), that video stops with a message naming the video
  and scene; the other videos still record. So a renamed button shows up as a failed recording.

## 6. Assembly

- `npm run videos:build` assembles from the existing recordings and audio, without recording again;
  `npm run videos` records then builds. It needs ffmpeg on the PATH; if missing, it says how to install it. ffmpeg is
  not bundled with the app.
- For each video:
  1. cut the study-window recording into scenes from the logged times;
  2. where a scene has `tv`, add the "On the monitor or projector" inset: the display recording scaled to about a quarter of the
     frame width, bottom right, thin border, small label, fading in and out;
  3. lay each scene's audio under it (silence when missing);
  4. make captions from the narration, timed from the real audio lengths: WebVTT (for the in-app player) and SRT,
     as separate files, not burned in;
  5. open with a 2-second title card (the video's name and the Bible Display logo); no music.
- Output: `videos/out/<video>.mp4` with `.vtt` and `.srt` beside it; `videos/out/scenes/<video>/<video>-<scene>.mp4`
  with captions.
- Encoding: H.264, tuned for sharp text. The build prints each video's size and the total, and warns when the total
  is over 400 MB.
- Committed: scripts and tools. Not committed (git-ignored): `videos/audio/`, `videos/recordings/`, `videos/out/`.

## 7. Watching inside the app

- Bundling: `videos/out/` (MP4s and VTT captions) is added to the installer as an extra resource folder, like the maps
  and audio timings. `npm run dist` runs a check (like check-maps) that warns if any of the 16 videos or their
  captions is missing.
- Help: a new **Videos** section near the top lists the 16 videos with their lengths, the overview first. Existing
  Help sections get a **▶ Watch how** link to their video(s) (e.g. Lessons links to 11, 12 and 13).
- Player: opens over the Help panel in the study window with play/pause, seek, volume, full screen and captions
  on/off (on by default); Esc closes it. It never plays on the display window. The app's keyboard shortcuts (N, P,
  B, Page Down…) do not act while the player is open.
- Serving: the main process serves the bundled videos to the study window through a private read-only `app-video:`
  scheme limited to the videos folder, with range requests so seeking works. It refuses any path outside that folder.
- Without videos (e.g. a development build): the Videos section says "Videos aren't included in this copy" and the
  Watch how links are hidden.

## 8. Testing

- Unit tests: scene timing from audio length and word count; silence trimming decisions; caption timing (VTT and
  SRT); the voice-over document; the `app-video:` scheme refusing paths outside the videos folder; Help's Videos
  section and Watch how links; the player, including that shortcut keys do not act while it is open.
- A check run records one short test scene and confirms that both window files exist with the expected size and
  length, and that the pointer overlay appears only during recording.
- Each director script runs as a check: an action that cannot be done fails the run, naming the scene.

## 9. Order of work

1. Finish lessons (the open Page Down question, Task 11, merge), so the lesson videos show final behaviour.
2. On a new branch: the recording and assembly tools and the in-app player, with one pilot video (13, teaching from a
   lesson) for the user to judge look, pacing and pointer.
3. Write all 16 scripts; this produces `videos/voiceover.md`.
4. The user records the audio; build; the user reviews; re-takes one scene file at a time.
5. Release with the videos bundled.
