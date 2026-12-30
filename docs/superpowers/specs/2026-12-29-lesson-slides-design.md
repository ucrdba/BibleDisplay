# Your own slides in a lesson — design

Date: 2026-12-29. Status: design approved in chat; spec approved 2026-12-29.

## Goal

A teacher can run a whole class from one lesson, without switching to a slide program: discussion questions, outlines,
announcements, photos and charts, and slides already made elsewhere, in order with the verses and maps.

Decided with the user: slides hold words, a picture, or both, and the app arranges them; a lesson with pictures is one file with
the pictures inside; each slide chooses whether its points appear one at a time; slides from other programs come in as pictures
or as a PDF.

**A later goal:** free layout (dragging text and pictures anywhere). It is not built now, but each slide records its layout by
name, so another layout can be added without changing slides already made.

## Out of scope

Free layout; animations, video and sound; opening `.pptx`, `.odp` or Keynote files; editing the words of a PDF page or a
picture; speaker notes from other programs; saving a lesson as PowerPoint; a color, font or background for one slide alone.

## A slide

A third kind of lesson step, beside passages and maps:

```ts
{ kind: 'slide'; heading: string; points: string[]; bullets: boolean; reveal: boolean;
  layout: 'words' | 'picture' | 'left' | 'right' | 'below'; picture: string | null; note: string; handout?: StepHandout }
```

- `points`: one per line; blank lines are dropped. `bullets` starts on, `reveal` ("Show one point at a time") starts off.
- `layout`: words only, picture only, or words with the picture on the left, on the right or below. A new slide is `words`;
  choosing a picture changes `words` to `right`. An unknown layout is shown as `right` with a picture, `words` without.
- `picture`: the picture's name in the store (below), or null.
- A slide needs a heading, a point or a picture; **Add** is disabled until it has one.
- In the Lesson tab it is named by its heading, else its first point, else "Slide". Slides from a file have the heading
  "*file name* – 3" for that name only; the `picture` layout never shows a heading or points to the class.
- Slides count toward a lesson's 500 steps.

## Making slides

The Lesson tab's buttons gain **New slide…** and **Add slides from a file…**. Both add after the step being taught, or at the end,
as **Add to lesson** does.

**The slide window** (New slide…, or right-click a slide → **Edit slide…**): Heading; Text, one point per line; **Bullets**;
**Show one point at a time**; Layout; **Choose picture…** and **Remove picture**; and a live preview drawn by the display's own
code at the display's shape. A picture can also be pasted (Ctrl+V) or dropped in. **Add** (or **Save**) keeps the slide; Cancel or
Esc closes, asking first if something was typed. Its keys never reach the study window's shortcuts. The class sees nothing until
the slide is shown; saving changes to the slide being shown sends them at once if **Follow** is ticked.

**Add slides from a file…** opens one dialog for `.pdf`, `.png`, `.jpg`, `.jpeg` and `.webp`: one PDF alone, or several pictures at
once, which are sorted by name with numbers in order (Slide2 before Slide10). Each picture or page becomes one `picture` slide.
"Adding page 4 of 20…" shows with **Cancel**. The steps are added together at the end, so a cancel or an error changes nothing.
If they would pass 500 steps, nothing is added and a message says how many fit.

Help tells how to save a PDF from other slide programs in general terms, and names only steps that have been checked.

## Where pictures are kept

- **While a lesson is open:** `%APPDATA%\BibleDisplay\Lesson pictures\`, each file named by the SHA-256 of its contents plus
  `.png` or `.jpg`, so one picture used twice is stored once. The window gets them through a `lesson-picture:` address that
  answers only for names of that exact form. The kept lesson in `user.db` holds only the names.
- **Size:** a picture longer than 2,560 pixels on a side is reduced to that; smaller ones are never enlarged. A PNG or JPEG
  already within the size is kept as it is, unless it carries a rotation, which is applied. Others are written as PNG or
  high-quality JPEG, whichever is smaller; one with see-through parts stays PNG. A picture file over 100 MB is refused.
- **Cleaning up:** when the app starts, stored pictures the open lesson does not use are removed. Only files with names of the
  store's form, in that folder, are ever deleted. The user's own files are never touched.

## Lesson files

**Without pictures: `.txt`, as now.** A slide is written as

```
slide: What does "only begotten" mean?
# slide: layout=words bullets=on reveal=on
- A Son like no other
- Not made, but begotten
> Give them two minutes in pairs
```

`- ` lines are points only under a `slide:` line; elsewhere they are read as before. The `# slide:` line may be missing, which
gives the starting choices. Lessons without slides are written byte for byte as today.

**With pictures: `.lesson`**, a zip holding `lesson.txt` (the same format, with `picture=<name>` in the `# slide:` line) and
`pictures/<name>`, only those the lesson uses.

- **Open…** lists both kinds. A `.lesson` file is checked before anything is replaced: a `lesson.txt` of at most 1 MB, at most
  500 pictures of at most 100 MB each and 1 GB together, names of the store's form, contents that match their names and are PNG or JPEG. Other
  entries are ignored; nothing is written outside the picture folder. A missing or wrong picture leaves its slide with
  "Picture missing"; a file that is not a lesson is refused and the open lesson stays.
- **Save** writes beside the file and then renames, so a failed save never harms the old one.
- **Pictures added to a `.txt` lesson:** Save explains "This lesson now has pictures, so it needs a new kind of file" and opens
  Save As with the same name and `.lesson`. The `.txt` file is left as it was. Save As offers only the kind the lesson needs. A
  `.lesson` whose pictures were all removed stays `.lesson`.
- **Older versions** cannot open `.lesson`, and show the lines of a written slide in a `.txt` as references not found. Help and
  the release notes say other teachers need this version.

Double-clicking a `.lesson` file in Windows does not open the app in this version; use **Open…**.

## PDF

Mozilla's PDF.js (`pdfjs-dist`, Apache 2.0), packed with the app and working without the internet; `PDFJS-LICENSE.txt` ships
beside the program. It runs in the study window with its worker, with the document's scripts, links and forms off, and draws each
page so its longer side is 2,560 pixels. The Content-Security-Policy gains only the `lesson-picture:` pictures and what the
worker is shown to need; script `eval` stays off. (Tried 2026-12-29: the worker needs nothing more. JPEG 2000 and JBIG2 pictures
use PDF.js's plain JavaScript decoders, packed beside the window, so WebAssembly stays off too.)

- Password-protected: "This PDF has a password. Save a copy without one, then try again."
- Damaged, or not a PDF: "This file could not be read as a PDF." Files over 300 MB are refused.

**Tried first:** before the rest is built, PDF.js is tried in the packed app on PDFs from at least two slide programs, with
photos, see-through shapes, embedded and missing fonts, and wide and 4:3 pages. If it cannot draw them faithfully, the user is
told before going further.

## On the class display

`DisplayState` gains `slide?`, shown instead of verses, as a map is. It holds what the slide shows and how many points are out.

- Written slides use the display's fonts, colors and background: the heading in the heading style, the points in the verse style.
- Words start at the display's text size and shrink until the slide fits, without scrolling. A− and A+ change the size as for
  verses, up to what fits. The slide window warns when the words come out smaller than 1/30 of the screen's height: "This may be
  too small to read from the back. Try fewer words or two slides."
- With one point at a time, places are kept for the points still to come, so nothing jumps.
- Pictures are shown whole, never stretched or cut; the `picture` layout fills the screen to its edges over the background.
- **Blank**, **Stop**, **Send to display** and **Follow** work as for maps. The Strong's band, highlights and Compare do not
  apply. **Follow audio** leaves a slide alone until Play is pressed again, as with a map.
- Points not out yet are in the display window but invisible, also to screen readers, as the blanks of memory practice are: their
  places must be kept, and the size of the words must fit the whole slide.

**Stepping.** Going forward to a slide with one point at a time shows its heading and picture and no points; each **N** (or
clicker, or Next) shows one more, and after the last goes to the next step. **P** takes one away, and from no points goes to the
step before. Arriving with **P**, or on a slide without that choice, shows every point. Clicking a slide in the Lesson tab starts it
as going forward does. How many are out is not saved.

**In the study window** a slide opens as a tab in the middle, as a map does, whole, with **Edit slide…** and **Send to display**.

**Teacher view:** "The class sees" stays exactly that. Beside it, under the note, the whole slide's points are listed with those
not out yet dimmed. **Next** shows the next point, or the next step, a slide as a small picture of itself. The Next button is off only
at the last point of the last step.

## Printing

- **Export…** (Word and PDF): a slide prints its heading, points (all of them) and picture; a `picture` slide prints its picture.
- **Handout…** gains **Include slides**, off at first. A slide left out still has its handout questions, under its name, as maps do.
  The choice is kept with the lesson.

## How it is built

- `src/shared/slides.ts`: the slide type, checking, naming, layout choice, what is out after N and P. `lesson.ts`,
  `lessonCheck.ts` and `lessonExport.ts` learn the third kind.
- `src/main/lessonPictures.ts` (the store and its address) and `src/main/lessonPackage.ts` (reading and writing `.lesson`, with
  `fflate`, already in the app).
- `src/renderer/src/verse/SlideView.tsx`: draws a slide, for the display, its small picture, the slide window and Teacher view.
- `src/renderer/src/control/SlideWindow.tsx`, `useSlidesFromFile.ts` and `pdfPages.ts` (loaded only when a PDF is picked).

## Checks

- Unit: reading and writing slides and unchanged lessons without them; N and P through points and across steps; unknown layouts;
  the store's names, sizes and cleaning up; `.lesson` files that are cut short, oversized, wrongly named or point outside the
  folder; export and handout with and without slides; keys in the slide window.
- Real app: make a slide of each layout, present it, step through points with N and P, blank it; a PDF and a set of pictures
  brought in, in order, and canceled; save, open and compare a `.lesson`; a `.txt` lesson that gains a picture; Teacher view;
  what is not out is invisible in the display window; dark theme, a narrow window, 4:3 and wide displays.
- The installer: PDF.js, its fonts and license are inside, and a PDF is brought in by the packed app with the internet off.
- Help, README and release notes (0.1.44) are written with it.
