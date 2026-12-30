# Your Own Slides in a Lesson: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A lesson can hold slides between its verses and maps: written in the app, or brought in as pictures or a PDF.

**Architecture:** A slide is a third kind of lesson step (`src/shared/slides.ts`). Its picture is a file in a store in the user's data folder, named by its SHA-256, which the window reads through `lesson-picture:`. A lesson with pictures is saved as a `.lesson` zip. One component, `SlideView`, draws slides for the display and every preview. PDF.js, in the study window, turns PDF pages into pictures.

**Tech Stack:** Electron 44, React 19, TypeScript, fflate, pdfjs-dist 6.5.438 (new, Apache 2.0), docx, pdfkit, Vitest 5 (in Electron's Node), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-29-lesson-slides-design.md`

## Global Constraints

- Work on `main`; one commit for each task. Stage files by name; never `git add -A`. Leave `.idea/`, `commands.txt`, `videoGenerationCommands.txt`, `.videoGenerationCommands.txt.swp` and `docs/superpowers/plans/additional features.txt` alone.
- Never change the version by hand: `npm run dist` does it. No installer and no push in this plan.
- A lesson without slides is written byte for byte as today.
- The Content-Security-Policy gains only `lesson-picture:` in `img-src`. No `eval`, no WebAssembly, nothing from the internet.
- Pictures are kept at most 2,560 pixels on a side; files over 100 MB (pictures) and 300 MB (PDF) are refused; 500 steps in a lesson.
- Only files with names of the store's form, in `Lesson pictures`, are ever deleted.
- The user's own presentations are not copied into the project.
- Unit tests: `ELECTRON_RUN_AS_NODE=1 npx electron node_modules/vitest/vitest.mjs run <files>`; types: `npm run -s typecheck`. Run the renderer tests beside the others.

## What the trial showed

All the code below was built and run outside the project on 2026-12-29: 1,663 unit tests pass and five real-app tests pass. Task 2 was also applied alone to a clean copy, where types and tests pass.

- Two PowerPoint presentations saved as PDF, 22 slides, came in as steps in 5.4 seconds.
- A wide PDF from Chrome's engine drew correctly: a photo, see-through shapes, shadows, embedded fonts, Greek and pointed Hebrew. So did a PDF whose fonts are not embedded.
- JPEG 2000 and JBIG2 pictures would have been blank without PDF.js's decoders. Its plain JavaScript ones are packed, so the policy need not allow WebAssembly.
- Not tried yet: the packed app (Task 4), and PDFs from Keynote, LibreOffice or Google Slides itself.

### Task 1: PDF.js in the app

**Files:**
- Modify: `package.json`, `package-lock.json`, `electron.vite.config.ts`
- Create: `PDFJS-LICENSE.txt`, `src/main/pdfFiles.ts`

**Interfaces:**
- Produces: `readPdfFile(dir: string, name: unknown): Promise<Uint8Array | null>`; `assets/pdf/*.js` beside the built window; `resources/pdf/cmaps` and `resources/pdf/standard_fonts` in the packed app. Its test is in Task 2's `slideDocs.test.ts`.

- [ ] **Step 1: Install it.** It is bundled into the window, so it is a devDependency and stays out of the packed `node_modules`.

```bash
npm install --save-dev --save-exact pdfjs-dist@6.5.438
git diff --stat package.json package-lock.json
```

- [ ] **Step 2: The license file**, made from the package's own files:

```bash
P=node_modules/pdfjs-dist
{ echo "Bible Display reads PDF files with PDF.js by Mozilla (pdfjs-dist 6.5.438), used unchanged."; echo "https://github.com/mozilla/pdf.js"
for f in LICENSE cmaps/LICENSE standard_fonts/LICENSE_FOXIT standard_fonts/LICENSE_LIBERATION wasm/LICENSE_OPENJPEG wasm/LICENSE_PDFJS_OPENJPEG wasm/LICENSE_JBIG2 wasm/LICENSE_PDFJS_JBIG2; do printf '\n\n==== %s ====\n\n' "$f"; cat "$P/$f" || echo "MISSING $f"; done; } > PDFJS-LICENSE.txt
grep -c MISSING PDFJS-LICENSE.txt   # 0
```

- [ ] **Step 3: Build and pack settings.**

**Change `electron.vite.config.ts`:**

````diff
@@ -2,12 +2,23 @@ import { readFileSync } from 'node:fs'
 import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
 import react from '@vitejs/plugin-react'
+import type { Plugin } from 'vite'
 
 const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }
 
+/** PDF.js loads its JPEG 2000 and JBIG2 decoders by name when a PDF needs them. These are the plain JavaScript ones, so the window's security rules stay as they are. */
+const pdfDecoders: Plugin = {
+  name: 'pdf-decoders',
+  apply: 'build',
+  generateBundle() {
+    for (const file of ['openjpeg_nowasm_fallback.js', 'jbig2_nowasm_fallback.js'])
+      this.emitFile({ type: 'asset', fileName: `assets/pdf/${file}`, source: readFileSync(new URL(`./node_modules/pdfjs-dist/wasm/${file}`, import.meta.url)) })
+  },
+}
+
 export default defineConfig({
   main: { plugins: [externalizeDepsPlugin()] },
   preload: { plugins: [externalizeDepsPlugin()] },
   renderer: {
-    plugins: [react()],
+    plugins: [react(), pdfDecoders],
     define: { __APP_VERSION__: JSON.stringify(version) },
   },
````

**Change `package.json`:**

````diff
@@ -167,4 +167,16 @@
         "to": "TRANSLATIONS-SOURCES.txt"
       },
+      {
+        "from": "PDFJS-LICENSE.txt",
+        "to": "PDFJS-LICENSE.txt"
+      },
+      {
+        "from": "node_modules/pdfjs-dist/cmaps",
+        "to": "pdf/cmaps"
+      },
+      {
+        "from": "node_modules/pdfjs-dist/standard_fonts",
+        "to": "pdf/standard_fonts"
+      },
       {
         "from": "resources/translations",
````

**Create `src/main/pdfFiles.ts`:**

````ts
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

/** A font or character table of the PDF reader. Only a plain file name is looked for, in its two folders. */
export async function readPdfFile(dir: string, name: unknown): Promise<Uint8Array | null> {
  if (typeof name !== 'string' || !/^[\w-]+\.(?:bcmap|pfb|ttf)$/.test(name)) return null
  return readFile(join(dir, name.endsWith('.bcmap') ? 'cmaps' : 'standard_fonts', name)).catch(() => null)
}
````

- [ ] **Step 4: Check.** `npm run -s typecheck`; `npx electron-vite build` lists `assets/pdf/openjpeg_nowasm_fallback.js` and `assets/pdf/jbig2_nowasm_fallback.js`.

- [ ] **Step 5: Commit** `feat(slides): PDF.js, packed with its fonts and license`

### Task 2: Slides in lessons, files and printing

**Files:**
- Create: `src/shared/slides.ts`
- Modify: `src/shared/lesson.ts`
- Modify: `src/shared/lessonCheck.ts`
- Modify: `src/shared/lessonEdit.ts`
- Modify: `src/shared/handout.ts`
- Modify: `src/shared/types.ts`
- Modify: `src/shared/presenting.ts`
- Modify: `src/shared/ipc.ts`
- Modify: `src/shared/api.ts`
- Create: `src/main/lessonPictures.ts`
- Create: `src/main/lessonPackage.ts`
- Modify: `src/main/lessonFiles.ts`
- Modify: `src/main/ipc.ts`
- Modify: `src/main/index.ts`
- Create: `src/main/lessonExport/slidePicture.ts`
- Modify: `src/main/lessonExport/lessonDoc.ts`
- Modify: `src/main/lessonExport/handoutDoc.ts`
- Modify: `src/main/lessonExport/lessonDocx.ts`
- Modify: `src/main/lessonExport/lessonPdf.ts`
- Modify: `src/preload/index.ts`
- Modify: `src/renderer/index.html`
- Modify: `src/renderer/src/control/useLesson.ts`
- Create: `tests/shared/slides.test.ts`
- Modify: `tests/shared/lessonEdit.test.ts`
- Create: `tests/main/lessonPackage.test.ts`
- Create: `tests/main/slideDocs.test.ts`
- Modify: `tests/main/exportLesson.test.ts`
- Modify: `tests/main/handoutDoc.test.ts`
- Modify: `tests/main/lessonDoc.test.ts`
- Modify: `tests/main/lessonFiles.test.ts`
- Modify: `tests/helpers/fakeControlApi.ts`
- Modify: `src/renderer/src/control/ControlScreen.tsx` (one line, replaced in Task 3)

**Interfaces:**
- Consumes: `readPdfFile` (Task 1).
- Produces: `SlideStep`, `DisplaySlide`, `emptySlide`, `toDisplaySlide`, `nextPlace`, `revealCount`, `slideLabel`, `hasContent`, `pictureUrl`, `PICTURE_SIDE` from `src/shared/slides.ts`; `addSteps` from `lessonEdit.ts` (`nextStep` goes); `addPicture` and `getPdfFile` on the control API; `out`, `outNow()`, `addAll`, `setSlide` from `useLesson`.

- [ ] **Step 1: The tests.**

**Create `tests/shared/slides.test.ts`:**

````ts
import { NOTHING_SHOWN, shownLabel } from '../../src/shared/presenting'
import { describe, expect, it } from 'vitest'
import { formatLesson, normalizeKeptLesson, parseLesson, type LessonStep } from '../../src/shared/lesson'
import { emptySlide, isPictureName, nextPlace, normalizeSlide, picturesIn, slideLabel, toDisplaySlide, type SlideStep } from '../../src/shared/slides'

const PIC = `${'ab'.repeat(32)}.png`
const slide = (over: Partial<SlideStep> = {}): SlideStep => ({ ...emptySlide(), heading: 'Mercy', points: ['One', 'Two'], ...over })
const verse: LessonStep = { kind: 'passage', text: 'jn 3:16', note: '' }

describe('a slide in the lesson file', () => {
  const lesson = (steps: LessonStep[]) => ({ title: 'T', opening: '', steps })

  it('is written and read back the same', () => {
    const steps = [slide({ reveal: true, bullets: false, note: 'Wait\nfor them' }), verse, slide({ layout: 'left', picture: PIC }), slide({ heading: '', points: [], layout: 'picture', picture: PIC })]
    expect(parseLesson(formatLesson(lesson(steps)))).toEqual(lesson(steps))
  })
  it('is written as the spec says', () => {
    expect(formatLesson(lesson([slide({ reveal: true, note: 'Pairs' })]))).toBe(
      'Lesson: T\r\nslide: Mercy\r\n# slide: layout=words bullets=on reveal=on\r\n- One\r\n- Two\r\n> Pairs\r\n',
    )
  })
  it('can be typed by hand, without the choices', () => {
    expect(parseLesson('Lesson: T\nslide: Mercy\n- One\n-  Two').steps).toEqual([slide()])
  })
  it('takes "- " lines only under a slide', () => {
    expect(parseLesson('Lesson: T\njn 3:16\n- One').steps).toEqual([verse, { kind: 'passage', text: '- One', note: '' }])
  })
  it('keeps its handout questions', () => {
    const step = slide({ handout: { blanks: [], whole: false, questions: [{ text: 'Why?', lines: 2, answer: '' }] } })
    expect(parseLesson(formatLesson(lesson([step]))).steps).toEqual([step])
  })
  it('leaves a lesson without slides as it was', () => {
    const text = 'Lesson: T\r\n> Open\r\njn 3:16\r\n> Note\r\nmap: Palestine\r\n'
    expect(formatLesson(parseLesson(text))).toBe(text)
  })
})

describe('normalizeSlide', () => {
  it('shows everything when the layout is unknown or does not suit the picture', () => {
    expect(normalizeSlide({ layout: 'free', picture: PIC }).layout).toBe('right')
    expect(normalizeSlide({ layout: 'words', picture: PIC }).layout).toBe('right')
    expect(normalizeSlide({ layout: 'left', picture: null }).layout).toBe('words')
  })
  it('refuses picture names that are not the store’s', () => {
    for (const bad of ['../user.db', `${'ab'.repeat(32)}.exe`, `x/${PIC}`, `${PIC}\n`, 5]) expect(isPictureName(bad)).toBe(false)
    expect(normalizeSlide({ picture: '../user.db' }).picture).toBeNull()
  })
  it('drops a slide with nothing on it from a kept lesson', () => {
    const kept = normalizeKeptLesson({ lesson: { title: 'T', steps: [{ kind: 'slide' }, slide()] } })
    expect(kept?.lesson.steps).toEqual([slide()])
  })
})

describe('nextPlace', () => {
  const steps = [verse, slide({ reveal: true }), slide()]
  const walk = (dir: 1 | -1, at: { step: number; out: number } | null) => {
    const seen: string[] = []
    for (let p = nextPlace(steps, at, dir); p; p = nextPlace(steps, p, dir)) seen.push(`${p.step}/${p.out}`)
    return seen
  }
  it('goes through the points, then on', () => expect(walk(1, null)).toEqual(['0/0', '1/0', '1/1', '1/2', '2/0']))
  it('goes back the same way, with every point out at first', () => expect(walk(-1, { step: 2, out: 0 })).toEqual(['1/2', '1/1', '1/0', '0/0']))
  it('stays before the first step', () => expect(nextPlace(steps, null, -1)).toBeNull())
  it('copes with points taken away since', () => expect(nextPlace(steps, { step: 1, out: 9 }, 1)).toEqual({ step: 2, out: 0 }))
})

it('says what the display draws', () => {
  expect(toDisplaySlide(slide({ reveal: true }), 1)).toMatchObject({ points: ['One', 'Two'], out: 1 })
  expect(toDisplaySlide(slide(), 0).out).toBe(2)
  expect(toDisplaySlide(slide({ layout: 'picture', picture: PIC }), 0)).toMatchObject({ heading: '', points: [] })
  expect(slideLabel(slide({ heading: '' }))).toBe('One')
  expect(picturesIn([slide({ picture: PIC }), slide({ picture: PIC }), verse])).toEqual([PIC])
})

it('is named on the presenting bar, though the class does not see the name of a picture', () => {
  const page = toDisplaySlide({ ...emptySlide(), heading: 'Mercy – 2', layout: 'picture', picture: `${'ab'.repeat(32)}.png` }, 0)
  expect(page.heading).toBe('')
  expect(shownLabel({ ...NOTHING_SHOWN, slide: page }, false)).toBe('Slide: Mercy – 2')
})
````

**Change `tests/shared/lessonEdit.test.ts`:**

````diff
@@ -2,9 +2,9 @@ import { describe, expect, it } from 'vitest'
 import { IMPORT_LIMIT } from '../../src/shared/importList'
 import type { Lesson, LessonStep } from '../../src/shared/lesson'
-import { addStep, emptyLesson, moveStep, nextStep, removeSteps, setNote } from '../../src/shared/lessonEdit'
+import { addStep, addSteps, emptyLesson, moveStep, removeSteps, setNote } from '../../src/shared/lessonEdit'
 
 const p = (text: string): LessonStep => ({ kind: 'passage', text, note: '' })
 const lessonOf = (...texts: string[]): Lesson => ({ title: 'T', opening: '', steps: texts.map(p) })
-const texts = (l: Lesson) => l.steps.map(s => (s.kind === 'passage' ? s.text : s.name))
+const texts = (l: Lesson) => l.steps.map(s => (s.kind === 'passage' ? s.text : s.kind))
 
 describe('emptyLesson', () => {
@@ -78,13 +78,12 @@ describe('setNote', () => {
 })
 
-describe('nextStep', () => {
-  it('goes to step 1 first, then on, and stops at the ends', () => {
-    expect(nextStep(3, null, 1)).toBe(0)
-    expect(nextStep(3, null, -1)).toBeNull()
-    expect(nextStep(3, 0, 1)).toBe(1)
-    expect(nextStep(3, 2, 1)).toBeNull()
-    expect(nextStep(3, 0, -1)).toBeNull()
-    expect(nextStep(3, 2, -1)).toBe(1)
-    expect(nextStep(0, null, 1)).toBeNull()
+describe('addSteps', () => {
+  it('adds them in order after the current step, or at the end', () => {
+    expect(texts(addSteps(lessonOf('a', 'b'), [p('x'), p('y')], 0).lesson)).toEqual(['a', 'x', 'y', 'b'])
+    expect(addSteps(lessonOf('a', 'b'), [p('x'), p('y')], null)).toMatchObject({ at: 2 })
+  })
+  it('adds none when they do not all fit', () => {
+    const full = lessonOf(...Array.from({ length: IMPORT_LIMIT - 1 }, () => 'a'))
+    expect(addSteps(full, [p('x'), p('y')], null)).toEqual({ lesson: full, at: -1 })
   })
 })
````

**Create `tests/main/lessonPackage.test.ts`:**

````ts
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { packLesson, unpackLesson } from '../../src/main/lessonPackage'
import { LessonPictures, pictureFromUrl, pictureName } from '../../src/main/lessonPictures'

const png = (n: number) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, n])
const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1])
const newStore = () => {
  const dir = join(mkdtempSync(join(tmpdir(), 'pictures-')), 'Lesson pictures')
  return { dir, store: new LessonPictures(dir) }
}
const TEXT = 'Lesson: Mercy\r\n'

describe('LessonPictures', () => {
  it('keeps a picture once, under a name made from its contents', () => {
    const { dir, store } = newStore()
    const name = store.add(png(1))!
    expect(name).toMatch(/^[0-9a-f]{64}\.png$/)
    expect(store.add(png(1))).toBe(name)
    expect(store.add(jpg)).toMatch(/\.jpg$/)
    expect(readdirSync(dir)).toHaveLength(2)
    expect(store.read(name)).toEqual(Buffer.from(png(1)))
  })
  it('refuses what is not a PNG or JPEG', () => {
    const { dir, store } = newStore()
    expect(store.add(strToU8('MZ not a picture'))).toBeNull()
    expect(existsSync(dir)).toBe(false)
  })
  it('cleans away only its own files that are not in use', () => {
    const { dir, store } = newStore()
    const used = store.add(png(1))!
    store.add(png(2))
    writeFileSync(join(dir, 'My holiday.png'), 'mine')
    store.clean([used])
    expect(readdirSync(dir).sort()).toEqual([used, 'My holiday.png'].sort())
  })
  it('answers only for its own names', () => {
    const { store } = newStore()
    const name = store.add(png(1))!
    expect(pictureFromUrl(`lesson-picture://store/${name}`)).toBe(name)
    for (const bad of ['lesson-picture://store/../user.db', `lesson-picture://other/${name}`, 'lesson-picture://store/%2e%2e%2fuser.db']) expect(pictureFromUrl(bad)).toBeNull()
    expect(store.path('../../user.db')).toBeNull()
  })
})

describe('a .lesson file', () => {
  it('brings its pictures along', () => {
    const from = newStore().store
    const names = [from.add(png(1))!, from.add(jpg)!]
    const to = newStore()
    expect(unpackLesson(packLesson(TEXT, names, from), to.store)).toEqual({ kind: 'ok', text: TEXT })
    expect(readdirSync(to.dir).sort()).toEqual([...names].sort())
  })
  it('leaves out pictures it cannot trust, and writes nothing elsewhere', () => {
    const { dir, store } = newStore()
    const wrong = pictureName(png(3))!
    const file = zipSync({ 'lesson.txt': strToU8(TEXT), [`pictures/${wrong}`]: png(4), 'pictures/../../evil.png': png(5), 'run.exe': strToU8('MZ') })
    expect(unpackLesson(file, store)).toEqual({ kind: 'ok', text: TEXT })
    expect(existsSync(dir)).toBe(false)
  })
  it('refuses what is not a lesson, or is cut short', () => {
    const { dir, store } = newStore()
    const from = newStore().store
    const whole = packLesson(TEXT, [from.add(png(1))!], from)
    for (const bad of [strToU8('hello'), new Uint8Array(), whole.slice(0, whole.length - 30), zipSync({ 'other.txt': strToU8('x') })]) expect(unpackLesson(bad, store)).toMatchObject({ kind: 'error' })
    expect(existsSync(dir)).toBe(false)
  })
  it('refuses one that would unpack to too much', () => {
    const { store } = newStore()
    expect(unpackLesson(zipSync({ 'lesson.txt': new Uint8Array(1_048_577) }), store)).toEqual({ kind: 'error', message: 'That lesson file is too large.' })
  })
})
````

**Create `tests/main/slideDocs.test.ts`:**

````ts
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { buildHandoutDoc } from '../../src/main/lessonExport/handoutDoc'
import { buildLessonDoc, type LessonDocSources } from '../../src/main/lessonExport/lessonDoc'
import { lessonDocx } from '../../src/main/lessonExport/lessonDocx'
import { lessonPdf } from '../../src/main/lessonExport/lessonPdf'
import { onWhite } from '../../src/main/lessonExport/slidePicture'
import { lessonPath, readLessonFile, writeLessonFile } from '../../src/main/lessonFiles'
import { LessonPictures } from '../../src/main/lessonPictures'
import { readPdfFile } from '../../src/main/pdfFiles'
import { changeWhole } from '../../src/shared/handout'
import { formatLesson, type Lesson } from '../../src/shared/lesson'
import { emptySlide } from '../../src/shared/slides'
import { fakeIndex } from '../helpers/fakeIndex'
import { pdfText } from '../helpers/pdfText'

vi.mock('electron', () => ({ nativeImage: {} }))

const PIC = `${'ab'.repeat(32)}.jpg`
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==', 'base64')
const src: LessonDocSources = { index: fakeIndex, getVerses: () => [], maps: [], picture: () => null, slidePicture: name => (name === PIC ? { jpeg: JPEG, width: 1, height: 1 } : null) }
const lesson: Lesson = { title: 'T', opening: '', steps: [{ ...emptySlide(), heading: 'Why?', points: ['One', 'Two'], reveal: true, layout: 'right', picture: PIC, note: 'Wait' }] }

describe('slides in documents', () => {
  it('print their heading, every point, the picture and the note', () => {
    expect(buildLessonDoc(lesson, true, src).blocks).toEqual([
      { kind: 'heading', level: 1, text: 'Why?' },
      { kind: 'points', points: ['One', 'Two'], bullets: true },
      { kind: 'picture', picture: { jpeg: JPEG, width: 1, height: 1 } },
      { kind: 'note', text: 'Wait' },
    ])
  })
  it('are written as Word and as PDF', async () => {
    const doc = buildLessonDoc(lesson, false, src)
    expect((await lessonDocx(doc)).subarray(0, 2).toString()).toBe('PK')
    const text = pdfText(await lessonPdf(doc, false))
    expect(text).toContain('One')
    expect(text).toContain('Two')
  })
  it('stay out of a handout unless they are asked for', () => {
    expect(buildHandoutDoc(lesson, 'students', src).blocks.some(b => b.kind === 'points' || (b.kind === 'heading' && b.text === 'Why?'))).toBe(false)
    const asked = changeWhole(lesson, h => ({ ...h, slides: true }))
    expect(buildHandoutDoc(asked, 'students', src).blocks).toContainEqual({ kind: 'points', points: ['One', 'Two'], bullets: true })
    expect(formatLesson(asked)).toContain('#handout options words=on name=on maps=on slides=on')
  })
  it('put see-through pictures on white', () => {
    expect([...onWhite(Buffer.from([0, 0, 0, 0, 10, 20, 30, 255, 50, 50, 50, 100]))]).toEqual([255, 255, 255, 255, 10, 20, 30, 255, 205, 205, 205, 255])
  })
})

describe('lesson files with pictures', () => {
  const dir = () => mkdtempSync(join(tmpdir(), 'lesson-'))
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1])
  it('are saved and opened whole', async () => {
    const [from, to, d] = [new LessonPictures(dir()), new LessonPictures(dir()), dir()]
    const picture = from.add(PNG)!
    const text = formatLesson({ title: 'T', opening: '', steps: [{ ...emptySlide(), layout: 'picture', picture }] })
    const path = join(d, 'T.lesson')
    expect(await writeLessonFile(path, text, from)).toEqual({ kind: 'saved', path })
    expect(existsSync(`${path}.part`)).toBe(false)
    expect(await readLessonFile(path, to)).toEqual({ kind: 'ok', path, text })
    expect(to.path(picture)).not.toBeNull()
  })
  it('get the right ending, and never replace another file unasked', () => {
    const d = dir()
    expect(lessonPath(join(d, 'A.txt'), false)).toBe(join(d, 'A.txt'))
    expect(lessonPath(join(d, 'A.txt'), true)).toBe(join(d, 'A.lesson'))
    writeFileSync(join(d, 'A.lesson'), 'x')
    expect(lessonPath(join(d, 'A.txt'), true)).toBeNull()
    expect(lessonPath(join(d, 'A.lesson'), true)).toBe(join(d, 'A.lesson'))
  })
})

it('gives the PDF reader only its own files', async () => {
  const d = mkdtempSync(join(tmpdir(), 'pdf-'))
  for (const bad of ['../user.db', 'standard_fonts/x.pfb', 'x.exe', 5, 'absent.pfb']) expect(await readPdfFile(d, bad)).toBeNull()
})
````

**Change `tests/main/exportLesson.test.ts`:**

````diff
@@ -21,4 +21,6 @@ function deps(outPath: string | null, openResult = ''): LessonExportDeps {
       maps: [],
       picture: () => null,
+
+      slidePicture: () => null,
     },
     askPath: vi.fn(async () => outPath),
````

**Change `tests/main/handoutDoc.test.ts`:**

````diff
@@ -26,5 +26,5 @@ const sources = {
   getVerses: () => [{ bookId: 43, chapter: 3, verse: 16, text: 'For God so loved the world, that he gave his only begotten Son.', redLetter: [] }],
   maps: [],
-  picture: () => null,
+  picture: () => null, slidePicture: () => null,
 }
 const LESSON: Lesson = [
@@ -71,5 +71,5 @@ describe('the handout’s pages', () => {
 
 describe('a map on a handout', () => {
-  const withMap: LessonDocSources = { ...sources, maps: [TALL_MAP], picture: () => ({ jpeg: TINY_JPEG, width: 1000, height: 1500 }) }
+  const withMap: LessonDocSources = { ...sources, maps: [TALL_MAP], picture: () => ({ jpeg: TINY_JPEG, width: 1000, height: 1500 }), slidePicture: () => null, }
   const lesson = { ...LESSON, steps: [LESSON.steps[0], { kind: 'map' as const, name: 'Holy Land', view: null, note: '', handout: LESSON.steps[0].handout }] }
   const pages = (pdf: Buffer) => pdf.toString('latin1').match(/\/Type \/Page\b/g)!.length
````

**Change `tests/main/lessonDoc.test.ts`:**

````diff
@@ -22,4 +22,6 @@ function sources(): LessonDocSources {
     maps: [SMITH_CHRIST],
     picture: vi.fn(() => ({ jpeg: JPEG, width: 800, height: 600 })),
+
+    slidePicture: () => null,
   }
 }
@@ -78,5 +80,5 @@ describe('buildLessonDoc', () => {
 
   it('shows a found map with no picture as not found', () => {
-    const src = { ...sources(), picture: () => null }
+    const src = { ...sources(), picture: () => null, slidePicture: () => null, }
     const doc = buildLessonDoc({ title: 'T', opening: '', steps: [{ kind: 'map', name: SMITH_CHRIST.title, view: null, note: '' }] }, true, src)
     expect(doc.blocks).toEqual([{ kind: 'heading', level: 1, text: SMITH_CHRIST.title }, { kind: 'missing' }])
````

**Change `tests/main/lessonFiles.test.ts`:**

````diff
@@ -4,6 +4,8 @@ import { join } from 'node:path'
 import { describe, expect, it } from 'vitest'
 import { LessonPaths, readLessonFile, safeFileName, writeLessonFile } from '../../src/main/lessonFiles'
+import { LessonPictures } from '../../src/main/lessonPictures'
 import type { KeptLesson } from '../../src/shared/lesson'
 
+const store = new LessonPictures(join(tmpdir(), 'no-pictures'))
 const dir = () => mkdtempSync(join(tmpdir(), 'lesson-'))
 
@@ -12,7 +14,7 @@ describe('readLessonFile', () => {
     const d = dir()
     writeFileSync(join(d, 'a.txt'), 'Lesson: A\r\njn 3:16', 'utf8')
-    expect(await readLessonFile(join(d, 'a.txt'))).toEqual({ kind: 'ok', path: join(d, 'a.txt'), text: 'Lesson: A\r\njn 3:16' })
+    expect(await readLessonFile(join(d, 'a.txt'), store)).toEqual({ kind: 'ok', path: join(d, 'a.txt'), text: 'Lesson: A\r\njn 3:16' })
     writeFileSync(join(d, 'b.txt'), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('ps 23', 'utf16le')]))
-    expect(await readLessonFile(join(d, 'b.txt'))).toMatchObject({ kind: 'ok', text: 'ps 23' })
+    expect(await readLessonFile(join(d, 'b.txt'), store)).toMatchObject({ kind: 'ok', text: 'ps 23' })
   })
 
@@ -20,5 +22,5 @@ describe('readLessonFile', () => {
     const d = dir()
     writeFileSync(join(d, 'big.txt'), 'x'.repeat(1_048_577))
-    expect(await readLessonFile(join(d, 'big.txt'))).toEqual({
+    expect(await readLessonFile(join(d, 'big.txt'), store)).toEqual({
       kind: 'error',
       message: 'That file is too large (over 1 MB). A lesson should be a small text file.',
@@ -27,5 +29,5 @@ describe('readLessonFile', () => {
 
   it('says why a file cannot be read', async () => {
-    const r = await readLessonFile(join(dir(), 'missing.txt'))
+    const r = await readLessonFile(join(dir(), 'missing.txt'), store)
     expect(r.kind).toBe('error')
     expect(r.kind === 'error' && r.message.startsWith('Could not read the file: ')).toBe(true)
@@ -36,10 +38,10 @@ describe('writeLessonFile', () => {
   it('writes the text as UTF-8', async () => {
     const path = join(dir(), 'out.txt')
-    expect(await writeLessonFile(path, 'Lesson: Ruth\r\n')).toEqual({ kind: 'saved', path })
+    expect(await writeLessonFile(path, 'Lesson: Ruth\r\n', store)).toEqual({ kind: 'saved', path })
     expect(readFileSync(path, 'utf8')).toBe('Lesson: Ruth\r\n')
   })
 
   it('says why a file cannot be written', async () => {
-    const r = await writeLessonFile(join(dir(), 'no', 'such', 'folder', 'x.txt'), 'x')
+    const r = await writeLessonFile(join(dir(), 'no', 'such', 'folder', 'x.txt'), 'x', store)
     expect(r.kind === 'error' && r.message.startsWith('Could not save the file: ')).toBe(true)
   })
````

**Change `tests/helpers/fakeControlApi.ts`:**

````diff
@@ -140,4 +140,6 @@ export function fakeControlApi(overrides: Partial<ControlApi> = {}) {
     openLessonFile: vi.fn(async (): Promise<LessonFileResult> => ({ kind: 'canceled' })),
     saveLessonFile: vi.fn(async (): Promise<SaveLessonResult> => ({ kind: 'canceled' })),
+    addPicture: vi.fn(async (_: Uint8Array): Promise<string | null> => `${'ab'.repeat(32)}.png`),
+    getPdfFile: vi.fn(async (_: string): Promise<Uint8Array | null> => null),
     exportLesson: vi.fn(async () => ({ kind: 'canceled' as const })),
     exportHandout: vi.fn(async (_: HandoutRequest): Promise<LessonExportResult> => ({ kind: 'canceled' })),
````

- [ ] **Step 2: See them fail:** `ELECTRON_RUN_AS_NODE=1 npx electron node_modules/vitest/vitest.mjs run tests/shared/slides.test.ts tests/main/lessonPackage.test.ts tests/main/slideDocs.test.ts` → "Failed to resolve import".

- [ ] **Step 3: The code.**

**Create `src/shared/slides.ts`:**

````ts
import type { StepHandout } from './handout'
import type { LessonStep } from './lesson'

export const SLIDE_LAYOUTS = ['words', 'picture', 'left', 'right', 'below'] as const
export type SlideLayout = (typeof SLIDE_LAYOUTS)[number]

/** A slide the teacher made, or a page of one made elsewhere (a picture alone). */
export interface SlideStep {
  kind: 'slide'
  heading: string
  points: string[]
  bullets: boolean
  /** One point at a time. */
  reveal: boolean
  layout: SlideLayout
  /** Its name in the picture store, or null. */
  picture: string | null
  note: string
  handout?: StepHandout
}

/** What the display needs to draw a slide. */
export interface DisplaySlide {
  /** What the study window calls it; the class never sees it. */
  name: string
  heading: string
  points: string[]
  bullets: boolean
  layout: SlideLayout
  picture: string | null
  /** How many points are to be seen; the others keep their places. */
  out: number
}

export const HEADING_MAX = 300
export const POINT_MAX = 1000
export const POINTS_MAX = 50
/** Pictures are kept no longer than this on a side. */
export const PICTURE_SIDE = 2560

const PICTURE = /^[0-9a-f]{64}\.(?:png|jpg)$/
/** A name of the picture store: the SHA-256 of the contents, and what kind it is. */
export const isPictureName = (v: unknown): v is string => typeof v === 'string' && PICTURE.test(v)
export const pictureUrl = (name: string) => `lesson-picture://store/${name}`

export const emptySlide = (): SlideStep => ({
  kind: 'slide', heading: '', points: [], bullets: true, reveal: false, layout: 'words', picture: null, note: '',
})

type Obj = Record<string, unknown>
const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** Checks a slide. A layout it does not know, or one its picture does not suit, becomes one that shows everything. */
export function normalizeSlide(raw: Obj): SlideStep {
  const picture = isPictureName(raw.picture) ? raw.picture : null
  const known = SLIDE_LAYOUTS.find(l => l === raw.layout)
  return {
    kind: 'slide',
    heading: line(raw.heading, HEADING_MAX),
    points: (Array.isArray(raw.points) ? raw.points : []).map(p => line(p, POINT_MAX)).filter(p => p !== '').slice(0, POINTS_MAX),
    bullets: raw.bullets !== false,
    reveal: raw.reveal === true,
    layout: picture === null ? 'words' : known && known !== 'words' ? known : 'right',
    picture,
    note: typeof raw.note === 'string' ? raw.note : '',
  }
}

export const hasContent = (s: SlideStep) => s.heading !== '' || s.points.length > 0 || s.picture !== null
export const slideLabel = (s: SlideStep) => s.heading || s.points[0] || 'Slide'

// ---- One point at a time

/** How many points come out one by one; 0 when the slide is shown whole. */
export const revealCount = (s: LessonStep | undefined) => (s?.kind === 'slide' && s.reveal && s.layout !== 'picture' ? s.points.length : 0)

/** Where the lesson is: the step being taught, and how many of its points are out. */
export interface Place {
  step: number
  out: number
}

/** Where N (1) or P (-1) goes: the next point, or the next step. Null when it stays. */
export function nextPlace(steps: LessonStep[], at: Place | null, dir: 1 | -1): Place | null {
  if (!at) return dir === 1 && steps.length > 0 ? { step: 0, out: 0 } : null
  const count = revealCount(steps[at.step])
  const out = Math.min(at.out, count)
  if (dir === 1 && out < count) return { step: at.step, out: out + 1 }
  if (dir === -1 && out > 0) return { step: at.step, out: out - 1 }
  const step = at.step + dir
  if (step < 0 || step >= steps.length) return null
  return { step, out: dir === 1 ? 0 : revealCount(steps[step]) }
}

export function toDisplaySlide(s: SlideStep, out: number): DisplaySlide {
  const { heading, points, bullets, layout, picture } = s
  const count = revealCount(s)
  const name = heading || points[0] || ''
  return layout === 'picture'
    ? { name, heading: '', points: [], bullets, layout, picture, out: 0 }
    : { name, heading, points, bullets, layout, picture, out: count ? Math.min(out, count) : points.length }
}

// ---- The lesson file

const onOff = (on: boolean) => (on ? 'on' : 'off')

/** The lines of a lesson file for a slide, without its note. */
export const slideLines = (s: SlideStep): string[] => [
  s.heading ? `slide: ${s.heading}` : 'slide:',
  `# slide: layout=${s.layout} bullets=${onOff(s.bullets)} reveal=${onOff(s.reveal)}${s.picture ? ` picture=${s.picture}` : ''}`,
  ...s.points.map(p => `- ${p}`),
]

/** The step of a "slide:" line, before the lines under it are read. */
export const slideStart = (heading: string): SlideStep => ({ ...emptySlide(), heading: line(heading, HEADING_MAX) })

/** Takes a line under a "slide:" line; null when it is not one of a slide's own. */
export function readSlideLine(slide: SlideStep, text: string): SlideStep | null {
  if (/^-\s/.test(text)) return normalizeSlide({ ...slide, points: [...slide.points, text.slice(1)] })
  const m = /^#\s*slide:(.*)$/i.exec(text)
  if (!m) return null
  const o = Object.fromEntries([...m[1].matchAll(/(\w+)=(\S+)/g)].map(x => [x[1], x[2]]))
  return normalizeSlide({ ...slide, layout: o.layout, bullets: o.bullets !== 'off', reveal: o.reveal === 'on', picture: o.picture ?? null })
}

/** The pictures a lesson uses, each once. */
export const picturesIn = (steps: LessonStep[]): string[] => [...new Set(steps.flatMap(s => (s.kind === 'slide' && s.picture ? [s.picture] : [])))]
````

**Change `src/shared/lesson.ts`:**

````diff
@@ -3,9 +3,11 @@ import { HandoutLines, lessonHandoutLines, normalizeLessonHandout, normalizeStep
 import type { MapView } from './maps'
 import { normalizeMapView } from './mapView'
+import { hasContent, normalizeSlide, readSlideLine, slideLines, slideStart, type SlideStep } from './slides'
 
-/** One step of a lesson: verses to show, or a map. The note is private to the teacher. */
+/** One step of a lesson: verses to show, a map, or a slide. The note is private to the teacher. */
 export type LessonStep =
   | { kind: 'passage'; text: string; note: string; handout?: StepHandout }
   | { kind: 'map'; name: string; view: MapView | null; note: string; handout?: StepHandout }
+  | SlideStep
 
 export interface Lesson {
@@ -32,4 +34,5 @@ export const UNTITLED = 'Untitled lesson'
 const TITLE = /^lesson:(.*)$/i
 const MAP = /^map:(.*)$/i
+const SLIDE = /^slide:(.*)$/i
 const WITH_VIEW = /^(.*?)\s*@\s*(\S+)\s+(\S+)\s+(\S+)\s+(\S+)$/
 
@@ -58,4 +61,11 @@ export function parseLesson(text: string, fallbackTitle: string = UNTITLED): Les
     const line = raw.trim()
     if (line === '') continue
+    // A slide's own lines, right under it.
+    const last = steps.at(-1)
+    const slide = !full && last?.kind === 'slide' ? readSlideLine(last, line) : null
+    if (slide) {
+      steps[steps.length - 1] = slide
+      continue
+    }
     if (line.startsWith('#')) {
       // Comments, except the handout's lines.
@@ -83,5 +93,6 @@ export function parseLesson(text: string, fallbackTitle: string = UNTITLED): Les
     }
     const m = MAP.exec(line)
-    steps.push(m ? mapStep(m[1]) : { kind: 'passage', text: line, note: '' })
+    const s = SLIDE.exec(line)
+    steps.push(m ? mapStep(m[1]) : s ? slideStart(s[1]) : { kind: 'passage', text: line, note: '' })
     notes.push([])
     handouts.push(new HandoutLines())
@@ -103,4 +114,5 @@ export function formatLesson(lesson: Lesson): string {
   for (const s of lesson.steps) {
     if (s.kind === 'passage') out.push(s.text)
+    else if (s.kind === 'slide') out.push(...slideLines(s))
     else out.push(`map: ${s.name}${s.view ? ` @ ${[s.view.cx, s.view.cy, s.view.w, s.view.h].map(round).join(' ')}` : ''}`)
     out.push(...noteLines(s.note), ...stepHandoutLines(s.handout))
@@ -127,4 +139,8 @@ function normalizeStep(raw: unknown): LessonStep | null {
     return withHandout({ kind: 'map', name: raw.name.trim(), view: normalizeMapView(raw.view), note }, handout)
   }
+  if (raw.kind === 'slide') {
+    const slide = normalizeSlide(raw)
+    return hasContent(slide) ? withHandout(slide, handout) : null
+  }
   return null
 }
````

**Change `src/shared/lessonCheck.ts`:**

````diff
@@ -2,4 +2,5 @@ import type { Lesson, LessonStep } from './lesson'
 import type { MapEntry } from './maps'
 import { parseReferences } from './parser'
+import { slideLabel } from './slides'
 import type { BibleIndex } from './types'
 
@@ -16,4 +17,5 @@ export function findMap(name: string, catalog: MapEntry[]): MapEntry | null {
 /** Why a step cannot be shown, or null. Passages get the verse box's own messages. */
 export function stepProblem(step: LessonStep, index: BibleIndex, catalog: MapEntry[]): string | null {
+  if (step.kind === 'slide') return null
   if (step.kind === 'map') return findMap(step.name, catalog) ? null : `Map not found: "${step.name}"`
   const result = parseReferences(step.text, index)
@@ -23,4 +25,5 @@ export function stepProblem(step: LessonStep, index: BibleIndex, catalog: MapEnt
 /** How the Lesson tab names a step. */
 export function stepLabel(step: LessonStep, index: BibleIndex | null, catalog: MapEntry[]): string {
+  if (step.kind === 'slide') return slideLabel(step)
   if (step.kind === 'map') return findMap(step.name, catalog)?.title ?? step.name
   if (!index) return step.text
````

**Change `src/shared/lessonEdit.ts`:**

````diff
@@ -12,4 +12,11 @@ export function addStep(lesson: Lesson, step: LessonStep, current: number | null
 }
 
+/** Adds several steps, in order; none when they do not all fit. `at` is where the first went, -1 for none. */
+export function addSteps(lesson: Lesson, added: LessonStep[], current: number | null): { lesson: Lesson; at: number } {
+  if (added.length === 0 || lesson.steps.length + added.length > IMPORT_LIMIT) return { lesson, at: -1 }
+  const at = current === null ? lesson.steps.length : Math.min(current + 1, lesson.steps.length)
+  return { lesson: { ...lesson, steps: [...lesson.steps.slice(0, at), ...added, ...lesson.steps.slice(at)] }, at }
+}
+
 export function removeSteps(lesson: Lesson, indices: number[], current: number | null): { lesson: Lesson; current: number | null } {
   const gone = new Set(indices)
@@ -39,10 +46,2 @@ export function setNote(lesson: Lesson, index: number | null, note: string): Les
   return { ...lesson, steps: lesson.steps.map((s, i) => (i === index ? { ...s, note: text } : s)) }
 }
-
-/** The step N (1) or P (-1) goes to, or null when it stays where it is. */
-export function nextStep(count: number, current: number | null, dir: 1 | -1): number | null {
-  if (count === 0) return null
-  if (current === null) return dir === 1 ? 0 : null
-  const target = current + dir
-  return target < 0 || target >= count ? null : target
-}
````

**Change `src/shared/handout.ts`:**

````diff
@@ -26,9 +26,11 @@ export interface LessonHandout {
   nameDate: boolean
   maps: boolean
+  /** The lesson's slides. */
+  slides: boolean
   questions: HandoutQuestion[]
 }
 
 export const NO_STEP_HANDOUT: StepHandout = { blanks: [], whole: false, questions: [] }
-export const DEFAULT_LESSON_HANDOUT: LessonHandout = { wordList: true, nameDate: true, maps: true, questions: [] }
+export const DEFAULT_LESSON_HANDOUT: LessonHandout = { wordList: true, nameDate: true, maps: true, slides: false, questions: [] }
 export const LINES_MAX = 10
 export const QUESTIONS_MAX = 50
@@ -164,5 +166,5 @@ export const lessonHandout = (lesson: Lesson): LessonHandout => lesson.handout ?
 
 const isEmpty = (h: StepHandout) => h.blanks.length === 0 && !h.whole && h.questions.length === 0
-const isDefault = (h: LessonHandout) => h.wordList && h.nameDate && h.maps && h.questions.length === 0
+const isDefault = (h: LessonHandout) => h.wordList && h.nameDate && h.maps && !h.slides && h.questions.length === 0
 
 /** Changes a step's part of the handout; an empty one is taken away. */
@@ -264,5 +266,5 @@ export function normalizeStepHandout(raw: unknown): StepHandout | undefined {
 export function normalizeLessonHandout(raw: unknown): LessonHandout | undefined {
   const r = obj(raw)
-  const h = { wordList: r.wordList !== false, nameDate: r.nameDate !== false, maps: r.maps !== false, questions: normalizeQuestions(r.questions) }
+  const h = { wordList: r.wordList !== false, nameDate: r.nameDate !== false, maps: r.maps !== false, slides: r.slides === true, questions: normalizeQuestions(r.questions) }
   return isDefault(h) ? undefined : h
 }
@@ -279,5 +281,5 @@ export const stepHandoutLines = (h: StepHandout | undefined): string[] =>
 
 export const lessonHandoutLines = (h: LessonHandout | undefined): string[] =>
-  h ? [`${LINE} options words=${onOff(h.wordList)} name=${onOff(h.nameDate)} maps=${onOff(h.maps)}`, ...questionLines(h.questions)] : []
+  h ? [`${LINE} options words=${onOff(h.wordList)} name=${onOff(h.nameDate)} maps=${onOff(h.maps)}${h.slides ? ' slides=on' : ''}`, ...questionLines(h.questions)] : []
 
 /** Gathers the #handout lines of one step, or those before the first step. Lines it cannot read are ignored. */
@@ -308,6 +310,6 @@ export class HandoutLines {
   }
   lesson(): LessonHandout | undefined {
-    const { words, name, maps } = this.options
-    return normalizeLessonHandout({ wordList: words, nameDate: name, maps, questions: this.questions })
+    const { words, name, maps, slides } = this.options
+    return normalizeLessonHandout({ wordList: words, nameDate: name, maps, slides, questions: this.questions })
   }
 }
````

**Change `src/shared/types.ts`:**

````diff
@@ -1,2 +1,3 @@
+import type { DisplaySlide } from './slides'
 import type { DisplayMap } from './maps'
 
@@ -141,4 +142,6 @@ export interface DisplayState {
   /** A map to show instead of the verses, or null. */
   map: DisplayMap | null
+  /** A slide to show instead of the verses; left out at other times. */
+  slide?: DisplaySlide
   /** The verse the audio is reading ("43.3.16"), to stand out from the others; left out when there is none. */
   reading?: string
````

**Change `src/shared/presenting.ts`:**

````diff
@@ -1,3 +1,4 @@
 import type { DisplayMap } from './maps'
+import type { DisplaySlide } from './slides'
 import type { DisplayColumns, DisplayGroup, DisplayState, DisplayStrongs, OtherText, RefGroup } from './types'
 
@@ -9,4 +10,6 @@ export interface Shown {
   /** A map instead of verses, or null. */
   map: DisplayMap | null
+  /** A slide of the lesson instead of verses. */
+  slide?: DisplaySlide
   /** While practicing by heart: the words to draw as blanks. */
   hidden?: string[]
@@ -23,5 +26,5 @@ const round = (n: number) => Math.round(n * 1e4) / 1e4
 
 // Highlights are left out: they reach the display by themselves.
-const keyOf = ({ passages, strongs, map, columns, others }: Shown) =>
+const keyOf = ({ passages, strongs, map, columns, others, slide }: Shown) =>
   JSON.stringify([
     passages.map(p => [p.label, p.bookId, p.startChapter, p.startVerse, p.endChapter, p.endVerse]),
@@ -31,4 +34,5 @@ const keyOf = ({ passages, strongs, map, columns, others }: Shown) =>
     columns ? [columns.title, columns.accounts.map(a => a.label)] : null,
     others ? others.map(o => o.id) : null,
+    slide ?? null,
   ])
 
@@ -39,5 +43,5 @@ export const wouldChange = (shown: Shown, next: Shown) => keyOf(shown) !== keyOf
 export const textKey = (shown: Shown) => keyOf({ ...shown, strongs: null, others: undefined })
 
-export const toDisplayState = ({ groups, strongs, map, hidden, columns, others }: Shown, blank: boolean, reading: string | null = null): DisplayState => ({
+export const toDisplayState = ({ groups, strongs, map, hidden, columns, others, slide }: Shown, blank: boolean, reading: string | null = null): DisplayState => ({
   groups,
   strongs,
@@ -45,4 +49,5 @@ export const toDisplayState = ({ groups, strongs, map, hidden, columns, others }
   map,
   ...(reading !== null && { reading }),
+  ...(slide && { slide }),
   ...(hidden && { hidden }),
   ...(columns && { columns }),
@@ -50,6 +55,6 @@ export const toDisplayState = ({ groups, strongs, map, hidden, columns, others }
 })
 
-export function shownLabel({ passages, map, columns }: Shown, blank: boolean): string {
-  const what = map ? `Map: ${map.title}` : columns ? `Harmony: ${columns.title}` : passages.length > 0 ? passages.map(p => p.label).join(', ') : 'nothing'
+export function shownLabel({ passages, map, columns, slide }: Shown, blank: boolean): string {
+  const what = map ? `Map: ${map.title}` : slide ? `Slide: ${slide.name || 'a picture'}` : columns ? `Harmony: ${columns.title}` : passages.length > 0 ? passages.map(p => p.label).join(', ') : 'nothing'
   return blank ? `${what} (blank)` : what
 }
````

**Change `src/shared/ipc.ts`:**

````diff
@@ -59,4 +59,6 @@ export const IPC = {
   openLessonFile: 'lesson:open-file',
   saveLessonFile: 'lesson:save-file',
+  addPicture: 'lesson:add-picture',
+  getPdfFile: 'lesson:pdf-file',
   exportLesson: 'lesson:export',
   exportHandout: 'lesson:handout',
````

**Change `src/shared/api.ts`:**

````diff
@@ -131,4 +131,8 @@ export interface ControlApi {
   /** Writes to `path` when main allows it, otherwise asks with the save dialog (suggested name: the title). */
   saveLessonFile(path: string | null, title: string, text: string): Promise<SaveLessonResult>
+  /** Keeps a picture for the lesson's slides; its name in the store, or null when it is not a PNG or JPEG. */
+  addPicture(bytes: Uint8Array): Promise<string | null>
+  /** A font or character table the PDF reader needs, from the program's folder. */
+  getPdfFile(name: string): Promise<Uint8Array | null>
   /** Asks where to save, writes the lesson as Word or PDF, and opens it if asked. */
   exportLesson(request: LessonExportRequest): Promise<LessonExportResult>
````

**Create `src/main/lessonPictures.ts`:**

````ts
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isPictureName } from '../shared/slides'

export const PICTURE_MAX_BYTES = 100 * 1024 * 1024

const starts = (b: Uint8Array, bytes: number[]) => bytes.every((x, i) => b[i] === x)
/** png or jpg by what is in it, whatever it is called; null for anything else. */
export function pictureKind(b: Uint8Array): 'png' | 'jpg' | null {
  if (starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png'
  return starts(b, [0xff, 0xd8, 0xff]) ? 'jpg' : null
}

/** The name the store gives a picture, or null when it is not one it keeps. */
export function pictureName(b: Uint8Array): string | null {
  const kind = b.byteLength <= PICTURE_MAX_BYTES ? pictureKind(b) : null
  return kind && `${createHash('sha256').update(b).digest('hex')}.${kind}`
}

/** The pictures of the open lesson, each a file named by its contents. */
export class LessonPictures {
  constructor(private readonly dir: string) {}

  /** The file of a stored picture; null for any other name, or when it is not there. */
  path(name: unknown): string | null {
    if (!isPictureName(name)) return null
    const file = join(this.dir, name)
    return existsSync(file) ? file : null
  }

  read(name: string): Uint8Array | null {
    const file = this.path(name)
    return file ? readFileSync(file) : null
  }

  /** Keeps a picture and returns its name; null when it is not a PNG or JPEG, or is too large. */
  add(bytes: Uint8Array): string | null {
    const name = pictureName(bytes)
    if (!name || this.path(name)) return name
    mkdirSync(this.dir, { recursive: true })
    const file = join(this.dir, name)
    writeFileSync(`${file}.part`, bytes)
    renameSync(`${file}.part`, file)
    return name
  }

  /** Removes stored pictures that are not in use. Nothing but the store's own files is touched. */
  clean(used: Iterable<string>): void {
    const keep = new Set(used)
    if (!existsSync(this.dir)) return
    for (const f of readdirSync(this.dir)) {
      const own = isPictureName(f.replace(/\.part$/, ''))
      if (own && !keep.has(f)) rmSync(join(this.dir, f), { force: true })
    }
  }
}

/** The name in a lesson-picture://store/<name> address, or null. */
export function pictureFromUrl(url: string): string | null {
  const m = /^lesson-picture:\/\/store\/([^/?#]+)$/.exec(url)
  return m && isPictureName(m[1]) ? m[1] : null
}
````

**Create `src/main/lessonPackage.ts`:**

````ts
import { strToU8, unzipSync, zipSync, type Zippable } from 'fflate'
import { decodeTextFile, IMPORT_LIMIT, IMPORT_MAX_BYTES } from '../shared/importList'
import { isPictureName } from '../shared/slides'
import { PICTURE_MAX_BYTES, pictureName, type LessonPictures } from './lessonPictures'

/** A lesson with pictures: a zip of lesson.txt and pictures/<name>. */
export const PACKAGE_EXT = '.lesson'
export const PACKAGE_MAX_BYTES = 1024 * 1024 * 1024
const TEXT = 'lesson.txt'
const FOLDER = 'pictures/'
const NOT_A_LESSON = 'That file is not a Bible Display lesson, or it is damaged.'

/** The file's bytes. A picture that is missing from the store is left out; its slide says so when the file is opened. */
export function packLesson(text: string, names: string[], store: Pick<LessonPictures, 'read'>): Uint8Array {
  // Pictures are packed already, so they are only stored.
  const files: Zippable = { [TEXT]: [strToU8(text), { level: 6 }] }
  for (const name of names) {
    const bytes = store.read(name)
    if (bytes) files[FOLDER + name] = [bytes, { level: 0 }]
  }
  return zipSync(files)
}

export type Unpacked = { kind: 'ok'; text: string } | { kind: 'error'; message: string }

/** Reads a lesson file and keeps its pictures. Nothing is kept unless the whole file is sound. */
export function unpackLesson(bytes: Uint8Array, store: Pick<LessonPictures, 'add'>): Unpacked {
  try {
    let total = 0
    let count = 0
    let tooMuch = false
    const files = unzipSync(bytes, {
      filter: f => {
        const picture = f.name.startsWith(FOLDER) && isPictureName(f.name.slice(FOLDER.length))
        if (f.name !== TEXT && !picture) return false
        total += f.originalSize
        if (picture) count++
        if (f.originalSize > (picture ? PICTURE_MAX_BYTES : IMPORT_MAX_BYTES) || total > PACKAGE_MAX_BYTES || count > IMPORT_LIMIT) tooMuch = true
        return !tooMuch
      },
    })
    if (tooMuch) return { kind: 'error', message: 'That lesson file is too large.' }
    if (!files[TEXT]) return { kind: 'error', message: NOT_A_LESSON }
    // A picture whose contents are not what its name says is left out.
    for (const [name, data] of Object.entries(files)) if (name !== TEXT && pictureName(data) === name.slice(FOLDER.length)) store.add(data)
    return { kind: 'ok', text: decodeTextFile(files[TEXT]) }
  } catch {
    return { kind: 'error', message: NOT_A_LESSON }
  }
}
````

**Change `src/main/lessonFiles.ts`:**

````diff
@@ -1,8 +1,23 @@
-import { readFile, writeFile } from 'node:fs/promises'
+import { existsSync } from 'node:fs'
+import { readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
+import { extname } from 'node:path'
 import { decodeTextFile, IMPORT_MAX_BYTES } from '../shared/importList'
-import { UNTITLED, type KeptLesson, type LessonFileResult, type SaveLessonResult } from '../shared/lesson'
+import { parseLesson, UNTITLED, type KeptLesson, type LessonFileResult, type SaveLessonResult } from '../shared/lesson'
+import { picturesIn } from '../shared/slides'
+import { packLesson, PACKAGE_EXT, PACKAGE_MAX_BYTES, unpackLesson } from './lessonPackage'
+import type { LessonPictures } from './lessonPictures'
 
-export async function readLessonFile(path: string): Promise<LessonFileResult> {
+export const isPackage = (path: string) => extname(path).toLowerCase() === PACKAGE_EXT
+
+/** The pictures a lesson's text names, each once. */
+export const picturesOf = (text: string) => picturesIn(parseLesson(text).steps)
+
+export async function readLessonFile(path: string, pictures: LessonPictures): Promise<LessonFileResult> {
   try {
+    if (isPackage(path)) {
+      if ((await stat(path)).size > PACKAGE_MAX_BYTES) return { kind: 'error', message: 'That lesson file is too large.' }
+      const r = unpackLesson(await readFile(path), pictures)
+      return r.kind === 'ok' ? { kind: 'ok', path, text: r.text } : r
+    }
     const buf = await readFile(path)
     if (buf.byteLength > IMPORT_MAX_BYTES) {
@@ -15,13 +30,24 @@ export async function readLessonFile(path: string): Promise<LessonFileResult> {
 }
 
-export async function writeLessonFile(path: string, text: string): Promise<SaveLessonResult> {
+/** Writes the lesson whole or not at all, with its pictures when the name ends in .lesson. */
+export async function writeLessonFile(path: string, text: string, pictures: LessonPictures): Promise<SaveLessonResult> {
+  const part = `${path}.part`
   try {
-    await writeFile(path, text, 'utf8')
+    await writeFile(part, isPackage(path) ? packLesson(text, picturesOf(text), pictures) : text)
+    await rename(part, path)
     return { kind: 'saved', path }
   } catch (e) {
+    await rm(part, { force: true }).catch(() => {})
     return { kind: 'error', message: `Could not save the file: ${(e as Error).message}` }
   }
 }
 
+/** The file to write for a name typed in the dialog. A lesson with pictures must be a .lesson; null when that would silently replace another file. */
+export function lessonPath(chosen: string, hasPictures: boolean): string | null {
+  if (!hasPictures || isPackage(chosen)) return chosen
+  const path = `${chosen.replace(/\.txt$/i, '')}${PACKAGE_EXT}`
+  return existsSync(path) ? null : path
+}
+
 /** A lesson title as a Windows file name (without .txt). */
 export function safeFileName(title: string): string {
````

**Change `src/main/ipc.ts`:**

````diff
@@ -38,5 +38,8 @@ import { exportLesson, type LessonExportDeps } from './lessonExport/exportLesson
 import { loadMapPicture } from './lessonExport/mapPicture'
 import { openLink } from './openLink'
-import { LessonPaths, readLessonFile, safeFileName, writeLessonFile } from './lessonFiles'
+import { isPackage, lessonPath, LessonPaths, picturesOf, readLessonFile, safeFileName, writeLessonFile } from './lessonFiles'
+import type { LessonPictures } from './lessonPictures'
+import { loadSlidePicture } from './lessonExport/slidePicture'
+import { readPdfFile } from './pdfFiles'
 import { chapterWords, makePlan, normalizeChoices, normalizePlanPrint, type ChapterWords } from '../shared/readingPlan'
 import { exportPlan } from './planExport/exportPlan'
@@ -53,4 +56,8 @@ export interface MainContext {
   topics: TopicsDb | null
   user: UserDb
+  /** The pictures of the open lesson's slides. */
+  pictures: LessonPictures
+  /** The folder with the PDF reader's fonts and character tables. */
+  pdfDir: string
   exports: ExportJobs
   maps: MapEntry[]
@@ -82,5 +89,5 @@ export function registerIpc(ctx: MainContext): void {
     const options: Electron.OpenDialogOptions = {
       title: 'Open lesson',
-      filters: [{ name: 'Lessons and verse lists', extensions: ['txt'] }],
+      filters: [{ name: 'Lessons and verse lists', extensions: ['lesson', 'txt'] }],
       properties: ['openFile'],
     }
@@ -88,5 +95,5 @@ export function registerIpc(ctx: MainContext): void {
     const pick = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options)
     if (pick.canceled || pick.filePaths.length === 0) return { kind: 'canceled' }
-    const result = await readLessonFile(pick.filePaths[0])
+    const result = await readLessonFile(pick.filePaths[0], ctx.pictures)
     if (result.kind === 'ok') lessonPaths.allow(result.path)
     return result
@@ -94,16 +101,36 @@ export function registerIpc(ctx: MainContext): void {
   ipcMain.handle(IPC.saveLessonFile, async (_e, path: unknown, title: unknown, text: unknown) => {
     const body = typeof text === 'string' ? text : ''
-    if (typeof path === 'string' && lessonPaths.has(path)) return writeLessonFile(path, body)
+    const hasPictures = picturesOf(body).length > 0
+    const known = typeof path === 'string' && lessonPaths.has(path) ? path : null
+    if (known && (!hasPictures || isPackage(known))) return writeLessonFile(known, body, ctx.pictures)
+    const parent = ctx.getControl()
+    if (known) {
+      const note: Electron.MessageBoxOptions = {
+        type: 'info',
+        title: 'Save lesson',
+        message: 'This lesson now has pictures, so it needs a new kind of file.',
+        detail: 'Choose where to save it. Your .txt file stays as it was.',
+        buttons: ['OK', 'Cancel'],
+        cancelId: 1,
+      }
+      const answer = parent ? await dialog.showMessageBox(parent, note) : await dialog.showMessageBox(note)
+      if (answer.response === 1) return { kind: 'canceled' }
+    }
+    const ext = hasPictures ? 'lesson' : 'txt'
     const options: Electron.SaveDialogOptions = {
       title: 'Save lesson',
-      defaultPath: `${safeFileName(typeof title === 'string' ? title : '')}.txt`,
-      filters: [{ name: 'Lessons', extensions: ['txt'] }],
+      defaultPath: known ? known.replace(/\.[^.\\/]*$/, `.${ext}`) : `${safeFileName(typeof title === 'string' ? title : '')}.${ext}`,
+      filters: [{ name: hasPictures ? 'Lessons with pictures' : 'Lessons', extensions: [ext] }],
     }
-    const parent = ctx.getControl()
     const pick = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options)
     if (pick.canceled || !pick.filePath) return { kind: 'canceled' }
-    lessonPaths.allow(pick.filePath)
-    return writeLessonFile(pick.filePath, body)
+    const target = lessonPath(pick.filePath, hasPictures)
+    if (!target) return { kind: 'error', message: 'A lesson with that name is already there. Save it under another name.' }
+    const saved = await writeLessonFile(target, body, ctx.pictures)
+    if (saved.kind === 'saved') lessonPaths.allow(target)
+    return saved
   })
+  ipcMain.handle(IPC.addPicture, (_e, bytes: unknown) => (bytes instanceof Uint8Array ? ctx.pictures.add(bytes) : null))
+  ipcMain.handle(IPC.getPdfFile, (_e, name: unknown) => readPdfFile(ctx.pdfDir, name))
   const documentDeps = (title: string): LessonExportDeps => ({
     sources: {
@@ -112,4 +139,5 @@ export function registerIpc(ctx: MainContext): void {
       maps: ctx.maps,
       picture: (map, view) => loadMapPicture(ctx.mapsDir, map, view),
+      slidePicture: name => loadSlidePicture(ctx.pictures.path(name)),
     },
     askPath: async (suggestedName, format) => {
````

**Change `src/main/index.ts`:**

````diff
@@ -23,4 +23,6 @@ import createExportWorker from './export/exportWorker?nodeWorker'
 import { HomeMonitor } from './homeMonitor'
 import { registerIpc } from './ipc'
+import { LessonPictures, pictureFromUrl } from './lessonPictures'
+import { picturesIn } from '../shared/slides'
 import { loadMapCatalog, mapIdFromUrl, mapPicturePath } from './mapCatalog'
 import { isOn, placeDisplay, sameRect, type Rect } from './placeDisplay'
@@ -65,4 +67,9 @@ function videosDir(): string {
 }
 
+/** The PDF reader's fonts and character tables. */
+function pdfDir(): string {
+  return app.isPackaged ? join(process.resourcesPath, 'pdf') : join(app.getAppPath(), 'node_modules', 'pdfjs-dist')
+}
+
 function audioDir(): string {
   return app.isPackaged ? join(process.resourcesPath, 'audio') : join(app.getAppPath(), 'resources', 'audio')
@@ -73,4 +80,5 @@ function audioDir(): string {
 protocol.registerSchemesAsPrivileged([
   { scheme: 'bible-map', privileges: { standard: true, secure: true, supportFetchAPI: true } },
+  { scheme: 'lesson-picture', privileges: { standard: true, secure: true, supportFetchAPI: true } },
   { scheme: 'bible-audio', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
   { scheme: 'app-video', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
@@ -203,4 +211,15 @@ if (!app.requestSingleInstanceLock()) {
     })
 
+    const pictures = new LessonPictures(join(app.getPath('userData'), 'Lesson pictures'))
+    try {
+      pictures.clean(picturesIn(user.getLesson()?.lesson.steps ?? []))
+    } catch (e) {
+      console.error('Unused lesson pictures could not be removed:', e)
+    }
+    protocol.handle('lesson-picture', request => {
+      const file = pictures.path(pictureFromUrl(request.url))
+      return file ? net.fetch(pathToFileURL(file).toString()) : new Response('Not found', { status: 404 })
+    })
+
     const librivox = loadLibrivoxData(audioDir())
     const userData = app.getPath('userData')
@@ -287,4 +306,6 @@ if (!app.requestSingleInstanceLock()) {
       topics: TopicsDb.open(topicsDbPath()),
       user,
+      pictures,
+      pdfDir: pdfDir(),
       exports,
       maps,
````

**Create `src/main/lessonExport/slidePicture.ts`:**

````ts
import { nativeImage } from 'electron'
import { MAX_PICTURE_WIDTH } from '../../shared/lessonExport'
import type { MapPicture } from './lessonDoc'

/** See-through parts become white paper, not black. The pixels are blue, green, red, alpha, already multiplied by alpha. */
export function onWhite(pixels: Buffer): Buffer {
  const out = Buffer.from(pixels)
  for (let i = 0; i < out.length; i += 4) {
    const rest = 255 - out[i + 3]
    if (rest === 0) continue
    for (let c = 0; c < 3; c++) out[i + c] = Math.min(255, out[i + c] + rest)
    out[i + 3] = 255
  }
  return out
}

/** A slide's picture for a document, at most MAX_PICTURE_WIDTH wide, as JPEG; null when it cannot be read. */
export function loadSlidePicture(file: string | null): MapPicture | null {
  if (!file) return null
  let image = nativeImage.createFromPath(file)
  if (image.isEmpty()) return null
  if (image.getSize().width > MAX_PICTURE_WIDTH) image = image.resize({ width: MAX_PICTURE_WIDTH, quality: 'good' })
  const { width, height } = image.getSize()
  return { jpeg: nativeImage.createFromBitmap(onWhite(image.toBitmap()), { width, height }).toJPEG(88), width, height }
}
````

**Change `src/main/lessonExport/lessonDoc.ts`:**

````diff
@@ -3,4 +3,5 @@ import { findMap, stepLabel } from '../../shared/lessonCheck'
 import type { MapEntry, MapView } from '../../shared/maps'
 import { parseReferences } from '../../shared/parser'
+import type { SlideStep } from '../../shared/slides'
 import type { BibleIndex, BibleVerse, VerseSpan } from '../../shared/types'
 
@@ -23,4 +24,5 @@ export type LessonBlock =
   | { kind: 'credit'; text: string }
   | { kind: 'note'; text: string }
+  | { kind: 'points'; points: string[]; bullets: boolean }
   | { kind: 'missing' }
   // Only in handouts:
@@ -44,4 +46,6 @@ export interface LessonDocSources {
   /** The map's picture cropped to the view; null when it cannot be read. */
   picture(map: MapEntry, view: MapView | null): MapPicture | null
+  /** The picture of a slide; null when it cannot be read. */
+  slidePicture(name: string): MapPicture | null
 }
 
@@ -59,4 +63,18 @@ export const WORD_GAP = '\u00a0\u00a0·  '
 export const NOT_FOUND = '(not found)'
 
+/** A slide's words and picture. Its heading is written by the caller. */
+export function slideBlocks(step: SlideStep, src: LessonDocSources, small = false): LessonBlock[] {
+  const blocks: LessonBlock[] = []
+  if (step.layout !== 'picture' && step.points.length > 0) blocks.push({ kind: 'points', points: step.points, bullets: step.bullets })
+  if (step.picture) {
+    const picture = src.slidePicture(step.picture)
+    blocks.push(picture ? { kind: 'picture', picture, ...(small && { small: true as const }) } : { kind: 'missing' })
+  }
+  return blocks
+}
+
+/** What a slide is called in a document: not by its first point, which follows. */
+export const slideTitle = (step: SlideStep) => step.heading || 'Slide'
+
 /** The lesson as headings, verses, pictures and notes. Notes (the opening note too) only when includeNotes is on. */
 export function buildLessonDoc(lesson: Lesson, includeNotes: boolean, src: LessonDocSources): LessonDoc {
@@ -67,6 +85,7 @@ export function buildLessonDoc(lesson: Lesson, includeNotes: boolean, src: Lesso
   note(lesson.opening)
   for (const step of lesson.steps) {
-    blocks.push({ kind: 'heading', level: 1, text: stepLabel(step, src.index, src.maps) })
-    if (step.kind === 'map') {
+    blocks.push({ kind: 'heading', level: 1, text: step.kind === 'slide' ? slideTitle(step) : stepLabel(step, src.index, src.maps) })
+    if (step.kind === 'slide') blocks.push(...slideBlocks(step, src))
+    else if (step.kind === 'map') {
       const map = findMap(step.name, src.maps)
       const picture = map ? src.picture(map, step.view) : null
````

**Change `src/main/lessonExport/handoutDoc.ts`:**

````diff
@@ -4,4 +4,5 @@ import type { Lesson } from '../../shared/lesson'
 import { findMap, stepLabel } from '../../shared/lessonCheck'
 import { parseReferences } from '../../shared/parser'
+import { slideBlocks, slideTitle } from './lessonDoc'
 import type { LessonBlock, LessonDoc, LessonDocSources, VersePart } from './lessonDoc'
 
@@ -44,6 +45,9 @@ export function buildHandoutDoc(original: Lesson, sheet: HandoutSheet, src: Less
     // A map left out still has its questions, under its name.
     if (isMap && !choices.maps && !step.handout?.questions.length) continue
-    blocks.push({ kind: 'heading', level: 1, text: stepLabel(step, src.index, src.maps) })
-    if (step.kind === 'map') {
+    if (step.kind === 'slide' && !choices.slides && !step.handout?.questions.length) continue
+    blocks.push({ kind: 'heading', level: 1, text: step.kind === 'slide' ? slideTitle(step) : stepLabel(step, src.index, src.maps) })
+    if (step.kind === 'slide') {
+      if (choices.slides) blocks.push(...slideBlocks(step, src, true))
+    } else if (step.kind === 'map') {
       const map = findMap(step.name, src.maps)
       const picture = map && choices.maps ? src.picture(map, step.view) : null
````

**Change `src/main/lessonExport/lessonDocx.ts`:**

````diff
@@ -53,4 +53,7 @@ export async function lessonDocx(doc: LessonDoc): Promise<Buffer> {
         for (const line of b.text.split(/\r?\n/)) children.push(italic(line))
         break
+      case 'points':
+        for (const p of b.points) children.push(new Paragraph({ children: [plain(p)], ...(b.bullets && { bullet: { level: 0 } }) }))
+        break
       case 'missing':
         children.push(italic(NOT_FOUND))
````

**Change `src/main/lessonExport/lessonPdf.ts`:**

````diff
@@ -59,4 +59,15 @@ export async function lessonPdf(doc: LessonDoc, compress = true): Promise<Buffer
         para('Times-Italic', 11, b.text, '#444444')
         break
+      case 'points':
+        for (const p of b.points) {
+          if (!b.bullets) para('Times-Roman', 12, p)
+          else {
+            keep(16)
+            pdf.font('Times-Roman').fontSize(12).fillColor('black').text('•', PAGE.margin, pdf.y, { width: 12 })
+            pdf.moveUp().text(p, PAGE.margin + 14, pdf.y, { width: TEXT_WIDTH - 14 })
+            pdf.x = PAGE.margin
+          }
+        }
+        break
       case 'missing':
         para('Times-Italic', 11, NOT_FOUND)
````

**Change `src/preload/index.ts`:**

````diff
@@ -73,4 +73,6 @@ const api: BibleApi = {
     openLessonFile: () => ipcRenderer.invoke(IPC.openLessonFile),
     saveLessonFile: (path, title, text) => ipcRenderer.invoke(IPC.saveLessonFile, path, title, text),
+    addPicture: bytes => ipcRenderer.invoke(IPC.addPicture, bytes),
+    getPdfFile: name => ipcRenderer.invoke(IPC.getPdfFile, name),
     exportLesson: request => ipcRenderer.invoke(IPC.exportLesson, request),
     exportHandout: request => ipcRenderer.invoke(IPC.exportHandout, request),
````

**Change `src/renderer/index.html`:**

````diff
@@ -6,5 +6,5 @@
     <meta
       http-equiv="Content-Security-Policy"
-      content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: bible-map:; media-src bible-audio: app-video:"
+      content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: bible-map: lesson-picture:; media-src bible-audio: app-video:"
     />
   </head>
````

**Change `src/renderer/src/control/useLesson.ts`:**

````diff
@@ -1,6 +1,7 @@
 import { useEffect, useRef, useState } from 'react'
 import type { KeptLesson, Lesson, LessonStep } from '../../../shared/lesson'
-import { addStep, emptyLesson, moveStep, nextStep, removeSteps, setNote } from '../../../shared/lessonEdit'
+import { addStep, addSteps, emptyLesson, moveStep, removeSteps, setNote } from '../../../shared/lessonEdit'
 import { clickSelection, contextSelection, EMPTY_SELECTION, type ListSelection } from '../../../shared/listSelection'
+import { nextPlace, type SlideStep } from '../../../shared/slides'
 import type { ClickMods } from './SelectableList'
 
@@ -10,7 +11,14 @@ export interface LessonControl {
   /** The step being taught, or null. */
   current: number | null
+  /** How many points are out, of a slide that shows one at a time. */
+  out: number
+  /** The same, up to date within an event too. */
+  outNow(): number
   selection: ListSelection
   replace(kept: KeptLesson | null): void
   add(step: LessonStep): void
+  /** Several steps, in order, after the one being taught. */
+  addAll(steps: LessonStep[]): void
+  setSlide(index: number, slide: SlideStep): void
   removeSelected(): void
   move(from: number, to: number): void
@@ -33,8 +41,9 @@ export function useLesson(load: () => Promise<KeptLesson | null>, save: (kept: K
   const [kept, setKept] = useState<KeptLesson | null>(null)
   const [current, setCurrent] = useState<number | null>(null)
+  const [out, setOut] = useState(0)
   const [selection, setSelection] = useState<ListSelection>(EMPTY_SELECTION)
   // The latest values, so several calls in one event see each other's changes.
-  const live = useRef({ kept, current, selection })
-  live.current = { kept, current, selection }
+  const live = useRef({ kept, current, out, selection })
+  live.current = { kept, current, out, selection }
   const touched = useRef(false)
 
@@ -55,7 +64,9 @@ export function useLesson(load: () => Promise<KeptLesson | null>, save: (kept: K
     keep({ ...k, lesson: change(k.lesson), dirty: true })
   }
-  const setCur = (c: number | null) => {
+  const setCur = (c: number | null, points = 0) => {
     live.current.current = c
+    live.current.out = points
     setCurrent(c)
+    setOut(points)
   }
   const setSel = (s: ListSelection) => {
@@ -67,4 +78,6 @@ export function useLesson(load: () => Promise<KeptLesson | null>, save: (kept: K
     kept,
     current,
+    out,
+    outNow: () => live.current.out,
     selection,
     replace: next => {
@@ -80,4 +93,12 @@ export function useLesson(load: () => Promise<KeptLesson | null>, save: (kept: K
       setSel(only(r.at))
     },
+    addAll: added => {
+      const k = live.current.kept ?? { lesson: emptyLesson(), path: null, dirty: false }
+      const r = addSteps(k.lesson, added, live.current.current)
+      if (r.at < 0) return
+      keep({ ...k, lesson: r.lesson, dirty: true })
+      setSel(only(r.at))
+    },
+    setSlide: (index, slide) => edit(lesson => ({ ...lesson, steps: lesson.steps.map((s, i) => (i === index ? slide : s)) })),
     removeSelected: () => {
       const sel = live.current.selection.selected
@@ -85,5 +106,5 @@ export function useLesson(load: () => Promise<KeptLesson | null>, save: (kept: K
       const r = removeSteps(live.current.kept.lesson, sel, live.current.current)
       edit(() => r.lesson)
-      setCur(r.current)
+      setCur(r.current, live.current.out)
       setSel(EMPTY_SELECTION)
     },
@@ -93,5 +114,5 @@ export function useLesson(load: () => Promise<KeptLesson | null>, save: (kept: K
       if (r.lesson === live.current.kept.lesson) return
       edit(() => r.lesson)
-      setCur(r.current)
+      setCur(r.current, live.current.out)
       setSel(only(to))
     },
@@ -114,10 +135,10 @@ export function useLesson(load: () => Promise<KeptLesson | null>, save: (kept: K
     context: index => setSel(contextSelection(live.current.selection, index)),
     step: dir => {
-      const count = live.current.kept?.lesson.steps.length ?? 0
-      const target = nextStep(count, live.current.current, dir)
-      if (target === null) return null
-      setCur(target)
-      setSel(only(target))
-      return target
+      const { kept: k, current: step, out: points } = live.current
+      const place = nextPlace(k?.lesson.steps ?? [], step === null ? null : { step, out: points }, dir)
+      if (!place) return null
+      setCur(place.step, place.out)
+      setSel(only(place.step))
+      return place.step
     },
   }
````

In `src/renderer/src/control/ControlScreen.tsx`, in `goToStep`, just above `const refs = parseReferences(step.text, index).groups`, for this commit only:

```tsx
    if (step.kind === 'slide') return
```

- [ ] **Step 4: Check.** `npm run -s typecheck`, then `ELECTRON_RUN_AS_NODE=1 npx electron node_modules/vitest/vitest.mjs run tests/shared tests/main` and `ELECTRON_RUN_AS_NODE=1 npx electron node_modules/vitest/vitest.mjs run tests/renderer` side by side: all pass.

- [ ] **Step 5: Break it on purpose**, one at a time, and see a test fail each time: `nextPlace` always starting at the last point; `unpackLesson` accepting a picture whose contents do not match its name; `lessonPath` returning a path that exists. Put each back.

- [ ] **Step 6: Commit** `feat(slides): slides in lesson files, the picture store and printing`

### Task 3: Making, showing and stepping through slides

**Files:**
- Create: `src/renderer/src/verse/SlideView.tsx`
- Create: `src/renderer/src/verse/slide.css`
- Modify: `src/renderer/src/verse/DisplayLayout.tsx`
- Modify: `src/renderer/src/display/DisplayScreen.tsx`
- Create: `src/renderer/src/control/slidePictures.ts`
- Create: `src/renderer/src/control/pdfPages.ts`
- Create: `src/renderer/src/control/useSlidesFromFile.ts`
- Create: `src/renderer/src/control/SlideWindow.tsx`
- Create: `src/renderer/src/control/slideWindow.css`
- Create: `src/renderer/src/control/SlideTab.tsx`
- Modify: `src/renderer/src/control/usePresenting.ts`
- Modify: `src/renderer/src/control/PreviewPanel.tsx`
- Modify: `src/renderer/src/control/PresentBar.tsx`
- Modify: `src/renderer/src/control/LessonList.tsx`
- Modify: `src/renderer/src/control/ReadingPane.tsx`
- Modify: `src/renderer/src/control/HandoutWindow.tsx`
- Modify: `src/renderer/src/control/TeacherView.tsx`
- Modify: `src/renderer/src/control/ControlScreen.tsx`
- Create: `tests/renderer/SlidesStudy.test.tsx`
- Create: `tests/renderer/useSlidesFromFile.test.tsx`
- Modify: `tests/renderer/LessonList.test.tsx`

**Interfaces:**
- Consumes: everything Task 2 produces.
- Produces: `SlideView` (draws a `DisplaySlide`), `SlideWindow`, `SlideTab`, `useSlidesFromFile({ addPicture, room, addAll, openPdf? })` → `{ progress, error, add(files), cancel() }`, `openPdf(data)` → `{ count, page(n), close() }`. `pdfPages.ts` is loaded only when a PDF is opened.

- [ ] **Step 1: The tests.**

**Create `tests/renderer/SlidesStudy.test.tsx`:**

````tsx
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { KeptLesson } from '../../src/shared/lesson'
import { emptySlide, type SlideStep } from '../../src/shared/slides'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import type { DisplayState } from '../../src/shared/types'
import { all, button, click, closeStudyWindow, find, openStudyWindow, press, type } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'idle', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
afterEach(closeStudyWindow)

const slide = (over: Partial<SlideStep>): SlideStep => ({ ...emptySlide(), ...over })
const LESSON: KeptLesson = {
  lesson: { title: 'Mercy', opening: '', steps: [slide({ heading: 'Why?', points: ['One', 'Two'], reveal: true, note: 'Wait.' }), { kind: 'passage', text: 'ps 23', note: '' }] },
  path: null,
  dirty: false,
}
const present = async (follow = false) => {
  const api = await openStudyWindow({
    getLesson: vi.fn(async () => LESSON),
    getPanelCollapsed: vi.fn(async () => false),
    getStudyPrefs: vi.fn(async () => ({ ...DEFAULT_STUDY_PREFS, follow })),
  })
  await click(button('Present ▶'))
  ;(document.activeElement as HTMLElement).blur()
  return api
}
const sent = (api: Awaited<ReturnType<typeof present>>) => (api.present.mock.lastCall?.[0] as DisplayState | undefined)?.slide

describe.each([false, true])('teaching with slides (Follow %s)', follow => {
  it('N brings out the points and then goes on; P goes back the same way', async () => {
    const api = await present(follow)
    const outs: (number | undefined)[] = []
    for (const key of ['n', 'n', 'n', 'n', 'p', 'p']) {
      await press(key)
      outs.push(sent(api)?.out)
    }
    expect(outs).toEqual([0, 1, 2, undefined, 2, 1])
  })
})

it('opens the slide in a tab, and the text comes back when verses are chosen', async () => {
  await present()
  await press('n')
  const tab = () => all('[role=tab]').find(t => t.textContent?.startsWith('Slide:'))
  expect(tab()?.getAttribute('aria-selected')).toBe('true')
  await press('Escape')
  expect(tab()?.getAttribute('aria-selected')).toBe('false')
})

it('Teacher view lists the whole slide, with what is to come dimmed', async () => {
  await present()
  await press('n')
  await press('n')
  await press('t')
  expect(all('.teacher__points li').map(li => [li.textContent, li.className])).toEqual([['One', ''], ['Two', 'is-waiting']])
  expect(find('.teacher__next')!.textContent).toContain('Next pointTwo')
})

it('a new slide goes into the lesson, and its keys do nothing else', async () => {
  const api = await present()
  await click(button('New slide…'))
  expect((button('Add') as HTMLButtonElement).disabled).toBe(true)
  await type('.slide-window input', 'Pray')
  const before = api.present.mock.calls.length
  await press('b')
  expect(api.present.mock.calls.length).toBe(before)
  await click(button('Add'))
  expect(find('.slide-window')).toBeNull()
  expect(find('.lesson__steps')!.textContent).toContain('Pray')
})
````

**Create `tests/renderer/useSlidesFromFile.test.tsx`:**

````tsx
// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LessonStep } from '../../src/shared/lesson'
import { inOrder, useSlidesFromFile } from '../../src/renderer/src/control/useSlidesFromFile'
import { jpegRotation, keptSize } from '../../src/renderer/src/control/slidePictures'
import { renderHook, settle } from '../helpers/renderHook'

vi.mock('../../src/renderer/src/control/slidePictures', async original => ({
  ...(await original<object>()),
  preparePicture: vi.fn(async (b: Uint8Array) => {
    if (b[0] === 0) throw new Error('not a picture')
    return b
  }),
}))

const file = (name: string, first = 1) => {
  const f = new File([new Uint8Array([first])], name)
  // jsdom's File has no arrayBuffer.
  return Object.assign(f, { arrayBuffer: async () => new Uint8Array([first]).buffer })
}
const addAll = vi.fn((_: LessonStep[]) => {})
const addPicture = vi.fn(async (_: Uint8Array): Promise<string | null> => `${'ab'.repeat(32)}.png`)
const pdf = { count: 3, page: vi.fn(async (n: number) => new Uint8Array([n])), close: vi.fn() }
const names = () => addAll.mock.calls[0]?.[0].map(s => s.kind === 'slide' && s.heading)
const start = (room = 500, openPdf = vi.fn(async () => pdf)) => renderHook(() => useSlidesFromFile({ addPicture, room: () => room, addAll, openPdf }))
beforeEach(() => vi.clearAllMocks())

describe('useSlidesFromFile', () => {
  it('makes a slide of every page of a PDF, all added together', async () => {
    const h = start()
    await settle(() => void h.current.add([file('Gimel.pdf')]))
    expect(addAll).toHaveBeenCalledTimes(1)
    expect(names()).toEqual(['Gimel – 1', 'Gimel – 2', 'Gimel – 3'])
    expect(addAll.mock.calls[0][0][0]).toMatchObject({ kind: 'slide', layout: 'picture' })
    expect(pdf.close).toHaveBeenCalled()
    expect(h.current.progress).toBeNull()
  })
  it('takes pictures in the order of their numbers', async () => {
    expect(inOrder([file('Slide10.png'), file('Slide2.png'), file('Slide1.png')]).map(f => f.name)).toEqual(['Slide1.png', 'Slide2.png', 'Slide10.png'])
  })
  it('adds nothing when one picture cannot be read', async () => {
    const h = start()
    await settle(() => void h.current.add([file('a.png'), file('b.png', 0)]))
    expect(addAll).not.toHaveBeenCalled()
    expect(h.current.error).toBe('"b.png" could not be read as a picture. Nothing was added.')
  })
  it('adds nothing when they do not all fit', async () => {
    const h = start(2)
    await settle(() => void h.current.add([file('Gimel.pdf')]))
    expect(addAll).not.toHaveBeenCalled()
    expect(h.current.error).toContain('only 2 more will fit')
  })
  it('adds nothing when it is canceled', async () => {
    let go = () => {}
    pdf.page.mockImplementationOnce(() => new Promise(r => (go = () => r(new Uint8Array([1])))))
    const h = start()
    await settle(() => void h.current.add([file('Gimel.pdf')]))
    expect(h.current.progress).toBe('Adding page 1 of 3…')
    await settle(() => h.current.cancel())
    await settle(() => go())
    expect(addAll).not.toHaveBeenCalled()
    expect(h.current.progress).toBeNull()
  })
  it('says why a PDF cannot be opened', async () => {
    const h = start(500, vi.fn(async () => Promise.reject(Object.assign(new Error('This PDF has a password. Save a copy without one, then try again.'), { name: 'PdfProblem' }))))
    await settle(() => void h.current.add([file('Locked.pdf')]))
    expect(h.current.error).toMatch(/password/)
  })
  it('refuses a PDF mixed with pictures', async () => {
    const h = start()
    await settle(() => void h.current.add([file('a.pdf'), file('b.png')]))
    expect(h.current.error).toBe('Choose one PDF, or pictures only.')
  })
})

describe('pictures', () => {
  it('are made smaller but never larger', () => {
    expect(keptSize(5120, 2880)).toEqual({ width: 2560, height: 1440 })
    expect(keptSize(800, 600)).toEqual({ width: 800, height: 600 })
  })
  it('tell which way a camera was held', () => {
    const exif = [0xff, 0xd8, 0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]
    expect(jpegRotation(new Uint8Array(exif))).toBe(6)
    expect(jpegRotation(new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(1)
  })
})
````

**Change `tests/renderer/LessonList.test.tsx`:**

````diff
@@ -44,4 +44,9 @@ function props(over: Partial<LessonListProps> = {}): LessonListProps {
     onExport: vi.fn(),
     onHandout: vi.fn(),
+    onNewSlide: vi.fn(),
+    onEditSlide: vi.fn(),
+    onSlideFiles: vi.fn(),
+    slideProgress: null,
+    onCancelSlides: vi.fn(),
     onAnswer: vi.fn(),
     ...over,
````

- [ ] **Step 2: See them fail:** `ELECTRON_RUN_AS_NODE=1 npx electron node_modules/vitest/vitest.mjs run tests/renderer/SlidesStudy.test.tsx tests/renderer/useSlidesFromFile.test.tsx`

- [ ] **Step 3: The code.** The `ControlScreen.tsx` change replaces Task 2's one line.

**Create `src/renderer/src/verse/SlideView.tsx`:**

````tsx
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { pictureUrl, type DisplaySlide } from '../../../shared/slides'
import { fontStack, type Styles } from '../../../shared/styles'
import { observeSize } from '../control/panelWindow'
import './slide.css'

/** Smaller than this part of the screen's height is hard to read from the back. */
export const SMALL_TEXT = 1 / 30
const SMALLEST = 0.1

interface Props {
  slide: DisplaySlide
  styles: Styles
  /** The size its points came out at, as a part of the height. */
  onSize?(size: number): void
}

/** The largest size, from SMALLEST to 1, that fits; fits() is asked about each one tried. */
export function largestThatFits(fits: (scale: number) => boolean): number {
  if (fits(1)) return 1
  let low = SMALLEST
  let high = 1
  for (let i = 0; i < 8; i++) {
    const mid = (low + high) / 2
    if (fits(mid)) low = mid
    else high = mid
  }
  return low
}

/** A slide as the class sees it. Words start at the display's text size and shrink until they all fit. */
export function SlideView({ slide, styles, onSize }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const words = useRef<HTMLDivElement>(null)
  const [missing, setMissing] = useState(false)
  useEffect(() => setMissing(false), [slide.picture])
  const { heading, points, bullets, layout, picture, out } = slide

  useLayoutEffect(() => {
    const el = words.current
    const box = root.current
    if (!el || !box) return
    const fit = () => {
      const scale = largestThatFits(s => {
        el.style.setProperty('--fit', String(s))
        return el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1
      })
      el.style.setProperty('--fit', String(scale))
      if (box.clientHeight > 0) onSize?.((styles.verse.size * styles.scale * scale) / box.clientHeight)
    }
    fit()
    if (typeof ResizeObserver === 'undefined') return
    const ro = observeSize(box, fit)
    ro.observe(box)
    return () => ro.disconnect()
    // Not `out`: a point coming out changes no size.
  }, [heading, points.join('\n'), bullets, layout, picture, styles])

  const size = (px: number) => `calc(${px * styles.scale}px * var(--fit, 1))`
  return (
    <div className={`slide slide--${layout}`} ref={root} style={{ background: styles.background }}>
      {layout !== 'picture' && (
        <div className="slide__words" ref={words}>
          {heading && (
            <h2
              className="slide__heading"
              style={{ fontFamily: fontStack(styles.heading.font), fontSize: size(styles.heading.size), color: styles.heading.color, fontWeight: styles.heading.bold ? 700 : 400 }}
            >
              {heading}
            </h2>
          )}
          <ul
            className={bullets ? 'slide__points slide__points--bullets' : 'slide__points'}
            style={{ fontFamily: fontStack(styles.verse.font), fontSize: size(styles.verse.size), color: styles.verse.color }}
          >
            {points.map((p, i) => (
              <li key={i} className={i < out ? undefined : 'is-waiting'} aria-hidden={i < out ? undefined : true}>
                {p}
              </li>
            ))}
          </ul>
        </div>
      )}
      {picture && (
        <div className="slide__picture">
          {missing ? <p style={{ color: styles.verse.color }}>Picture missing</p> : <img src={pictureUrl(picture)} alt="" draggable={false} onError={() => setMissing(true)} />}
        </div>
      )}
    </div>
  )
}
````

**Create `src/renderer/src/verse/slide.css`:**

````css
.slide {
  display: flex;
  gap: 4%;
  height: 100%;
  box-sizing: border-box;
  padding: 4% 5%;
  overflow: hidden;
}
.slide--picture {
  padding: 0;
}
.slide--left {
  flex-direction: row-reverse;
}
.slide--below {
  flex-direction: column;
}
.slide__words,
.slide__picture {
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
}
.slide__words {
  overflow: hidden;
  overflow-wrap: anywhere;
}
/* As tall as its words; the picture gets the rest. */
.slide--below .slide__words {
  flex: 0 1 auto;
  max-height: 60%;
}
.slide__heading {
  margin: 0 0 0.5em;
  line-height: 1.2;
}
.slide__points {
  margin: 0;
  padding: 0;
  list-style: none;
  line-height: 1.35;
}
.slide__points--bullets {
  padding-left: 1.1em;
  list-style: disc;
}
.slide__points li + li {
  margin-top: 0.4em;
}
/* Still to come: its place is kept, so nothing jumps. */
.slide__points li.is-waiting {
  visibility: hidden;
}
.slide__picture {
  display: flex;
  align-items: center;
  justify-content: center;
}
.slide__picture img {
  max-width: 100%;
  max-height: 100%;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
````

**Change `src/renderer/src/verse/DisplayLayout.tsx`:**

````diff
@@ -1,4 +1,5 @@
 import { useLayoutEffect, useRef, useState, type CSSProperties, type Ref } from 'react'
 import type { DisplayMap } from '../../../shared/maps'
+import type { DisplaySlide } from '../../../shared/slides'
 import { fontStack, type Styles } from '../../../shared/styles'
 import type { DisplayColumns, DisplayGroup, DisplayStrongs, OtherText } from '../../../shared/types'
@@ -9,4 +10,5 @@ import { CompareRows } from './CompareRows'
 import { DisplayLogo } from './DisplayLogo'
 import { MapDisplay } from './MapDisplay'
+import { SlideView } from './SlideView'
 import { VerseView } from './VerseView'
 
@@ -18,4 +20,6 @@ interface Props {
   /** A map to show instead of the verses, or null. */
   map: DisplayMap | null
+  /** A slide to show instead of the verses. */
+  slide?: DisplaySlide
   /** The verse the audio is reading, or null. */
   reading?: string | null
@@ -64,7 +68,7 @@ function Band({ strongs, styles }: { strongs: DisplayStrongs; styles: Styles })
 
 /** What the projector shows (and the preview mirrors): the verses, and optionally a Strong's band under them; the logo (or only the background, if the user chose that) when there are none, or while blank; a map instead of the verses when one is sent. */
-export function DisplayLayout({ groups, styles, blank, strongs, map, reading = null, hidden, columns, others, versesRef }: Props) {
+export function DisplayLayout({ groups, styles, blank, strongs, map, slide, reading = null, hidden, columns, others, versesRef }: Props) {
   const showBand = strongs !== null && !blank && !map && !columns && groups.length > 0
-  const empty = blank || (!map && groups.length === 0)
+  const empty = blank || (!map && !slide && groups.length === 0)
   return (
     <div className="display-layout">
@@ -78,4 +82,6 @@ export function DisplayLayout({ groups, styles, blank, strongs, map, reading = n
         ) : map ? (
           <MapDisplay key={map.id} map={map} styles={styles} />
+        ) : slide ? (
+          <SlideView slide={slide} styles={styles} />
         ) : columns ? (
           <ColumnsView groups={groups} columns={columns} styles={styles} />
````

**Change `src/renderer/src/display/DisplayScreen.tsx`:**

````diff
@@ -71,5 +71,5 @@ export function DisplayScreen() {
 
   // New selection of verses → start at the top. (Re-sends with the same labels, e.g. after a highlight, keep the position.)
-  const contentKey = [state.columns?.title ?? '', ...state.groups.map(g => g.label)].join('|')
+  const contentKey = [state.columns?.title ?? '', state.slide ? 'slide' : '', ...state.groups.map(g => g.label)].join('|')
   useEffect(() => {
     scroller.current?.scrollTo({ top: 0 })
@@ -106,5 +106,5 @@ export function DisplayScreen() {
       <div className="display__content" style={loaded ? undefined : { visibility: 'hidden' }}>
         <KeepPlace scroller={scroller} by={(state.others ?? []).map(o => o.id).join('|')}>
-          <DisplayLayout groups={state.groups} styles={styles} blank={state.blank} strongs={state.strongs} map={state.map} reading={state.reading} hidden={state.hidden} columns={state.columns} others={state.others} versesRef={scroller} />
+          <DisplayLayout groups={state.groups} styles={styles} blank={state.blank} strongs={state.strongs} map={state.map} slide={state.slide} reading={state.reading} hidden={state.hidden} columns={state.columns} others={state.others} versesRef={scroller} />
         </KeepPlace>
       </div>
````

**Create `src/renderer/src/control/slidePictures.ts`:**

````ts
import { PICTURE_SIDE } from '../../../shared/slides'

/** The size to keep a picture at: its longer side at most PICTURE_SIDE; never enlarged. */
export function keptSize(width: number, height: number): { width: number; height: number } {
  const k = Math.min(1, PICTURE_SIDE / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) }
}

/** The rotation a camera wrote in a JPEG (1 is none). */
export function jpegRotation(b: Uint8Array): number {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  if (b.length < 4 || v.getUint16(0) !== 0xffd8) return 1
  for (let at = 2; at + 10 < b.length && b[at] === 0xff; at += 2 + v.getUint16(at + 2)) {
    if (b[at + 1] !== 0xe1 || v.getUint32(at + 4) !== 0x45786966) continue
    const tiff = at + 10
    if (tiff + 8 > b.length) return 1
    const little = v.getUint16(tiff) === 0x4949
    const dir = tiff + v.getUint32(tiff + 4, little)
    if (dir + 2 > b.length) return 1
    for (let i = 0, e = dir + 2; i < v.getUint16(dir, little) && e + 12 <= b.length; i++, e += 12) {
      if (v.getUint16(e, little) === 0x0112) return v.getUint16(e + 8, little)
    }
    return 1
  }
  return 1
}

const toBytes = async (canvas: OffscreenCanvas, type: string, quality?: number) =>
  new Uint8Array(await (await canvas.convertToBlob({ type, quality })).arrayBuffer())

function seeThrough(ctx: OffscreenCanvasRenderingContext2D, width: number, height: number): boolean {
  const { data } = ctx.getImageData(0, 0, width, height)
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true
  return false
}

/** A drawn picture as PNG or JPEG, whichever is smaller; PNG when parts of it are see-through. */
export async function packCanvas(canvas: OffscreenCanvas): Promise<Uint8Array> {
  const png = await toBytes(canvas, 'image/png')
  if (seeThrough(canvas.getContext('2d')!, canvas.width, canvas.height)) return png
  const jpg = await toBytes(canvas, 'image/jpeg', 0.92)
  return jpg.length < png.length ? jpg : png
}

/** A picture ready for the store. One that is already right is kept as it is. Throws when it is not a picture. */
export async function preparePicture(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const image = await createImageBitmap(new Blob([bytes]))
  try {
    const { width, height } = keptSize(image.width, image.height)
    const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50
    if (width === image.width && height === image.height && (isPng || (isJpeg && jpegRotation(bytes) === 1))) return bytes
    const canvas = new OffscreenCanvas(width, height)
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, 0, 0, width, height)
    return await packCanvas(canvas)
  } finally {
    image.close()
  }
}
````

**Create `src/renderer/src/control/pdfPages.ts`:**

````ts
import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { PICTURE_SIDE } from '../../../shared/slides'
import { packCanvas } from './slidePictures'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

/** Where the build puts the reader's decoders for JPEG 2000 and JBIG2 pictures (see electron.vite.config.ts). */
const DECODERS = new URL('assets/pdf/', document.baseURI).href

/** The reader's own fonts and character tables come from the program's folder, never the internet. */
class PdfFiles {
  async fetch({ filename }: { kind: string; filename: string }): Promise<Uint8Array> {
    const data = await window.bible.control.getPdfFile(filename)
    if (!data) throw new Error(`Not found: ${filename}`)
    return data
  }
}

/** Something to tell the user. (Known by its name: this file is loaded only when a PDF is opened.) */
export class PdfProblem extends Error {
  override name = 'PdfProblem'
}

export interface PdfPages {
  count: number
  /** Page n, from 1, as a picture for the store. */
  page(n: number): Promise<Uint8Array>
  close(): void
}

/** Opens a PDF. Throws a PdfProblem whose message can be shown. */
export async function openPdf(data: Uint8Array): Promise<PdfPages> {
  const task = pdfjs.getDocument({ data, BinaryDataFactory: PdfFiles, useWorkerFetch: false, useWasm: false, wasmUrl: DECODERS, enableXfa: false })
  let doc: pdfjs.PDFDocumentProxy
  try {
    doc = await task.promise
  } catch (e) {
    void task.destroy()
    throw new PdfProblem(
      (e as Error).name === 'PasswordException' ? 'This PDF has a password. Save a copy without one, then try again.' : 'This file could not be read as a PDF.',
    )
  }
  return {
    count: doc.numPages,
    page: async n => {
      const page = await doc.getPage(n)
      const usual = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: PICTURE_SIDE / Math.max(usual.width, usual.height) })
      const canvas = new OffscreenCanvas(Math.round(viewport.width), Math.round(viewport.height))
      await page.render({ canvas: null, canvasContext: canvas.getContext('2d') as unknown as CanvasRenderingContext2D, viewport }).promise
      page.cleanup()
      return packCanvas(canvas)
    },
    close: () => void task.destroy(),
  }
}
````

**Create `src/renderer/src/control/useSlidesFromFile.ts`:**

````ts
import { useRef, useState } from 'react'
import { IMPORT_LIMIT } from '../../../shared/importList'
import type { LessonStep } from '../../../shared/lesson'
import { emptySlide } from '../../../shared/slides'
import type { PdfPages } from './pdfPages'
import { preparePicture } from './slidePictures'

/** What Add slides from a file… offers. */
export const SLIDE_FILES = '.pdf,.png,.jpg,.jpeg,.webp'
export const PICTURE_FILES = '.png,.jpg,.jpeg,.webp'
const MB = 1024 * 1024
const PICTURE_MAX_MB = 100
const PDF_MAX_MB = 300

const isPdf = (f: File) => /\.pdf$/i.test(f.name)
const baseName = (name: string) => name.replace(/\.[^.]+$/, '')
const bytesOf = async (f: File) => new Uint8Array(await f.arrayBuffer())
const tooLarge = (f: File, max: number) => (f.size > max * MB ? `"${f.name}" is too large (over ${max} MB).` : null)

/** Slide2 before Slide10. */
export const inOrder = (files: File[]) => [...files].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))

/** Puts a chosen, pasted or dropped picture in the store; its name there, or why not. */
export async function keepPicture(file: File, addPicture: (bytes: Uint8Array) => Promise<string | null>): Promise<{ picture: string } | { error: string }> {
  const large = tooLarge(file, PICTURE_MAX_MB)
  if (large) return { error: large }
  try {
    const picture = await addPicture(await preparePicture(await bytesOf(file)))
    if (picture) return { picture }
  } catch {
    // Said below.
  }
  return { error: `"${file.name}" could not be read as a picture.` }
}

export interface SlidesFromFile {
  /** What is being done ("Adding page 4 of 20…"), or null. */
  progress: string | null
  error: string | null
  add(files: File[]): Promise<void>
  cancel(): void
}

interface Deps {
  addPicture(bytes: Uint8Array): Promise<string | null>
  /** How many more steps the lesson can have. */
  room(): number
  addAll(steps: LessonStep[]): void
  openPdf?(data: Uint8Array): Promise<PdfPages>
}

/** Add slides from a file: every page or picture becomes a step. All are added together at the end, or none. */
export function useSlidesFromFile({ addPicture, room, addAll, openPdf = async d => (await import('./pdfPages')).openPdf(d) }: Deps): SlidesFromFile {
  const [progress, setProgress] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Counts the runs, so a canceled one adds nothing. */
  const run = useRef(0)

  const add = async (chosen: File[]) => {
    if (chosen.length === 0) return
    const mine = ++run.current
    const stopped = () => run.current !== mine
    setError(null)
    if (chosen.some(isPdf) && chosen.length > 1) return setError('Choose one PDF, or pictures only.')
    const files = inOrder(chosen)
    let pdf: PdfPages | null = null
    try {
      if (isPdf(files[0])) {
        const large = tooLarge(files[0], PDF_MAX_MB)
        if (large) return setError(large)
        setProgress('Opening the PDF…')
        pdf = await openPdf(await bytesOf(files[0]))
      }
      const count = pdf?.count ?? files.length
      const left = room()
      if (count > left) {
        return setError(`That is ${count} slides, but only ${left} more will fit: a lesson can have ${IMPORT_LIMIT} steps. Nothing was added.`)
      }
      const steps: LessonStep[] = []
      for (let n = 1; n <= count && !stopped(); n++) {
        setProgress(`Adding ${pdf ? 'page' : 'picture'} ${n} of ${count}…`)
        let picture: string
        if (pdf) {
          const kept = await addPicture(await pdf.page(n))
          if (!kept) throw new Error('The page was not kept')
          picture = kept
        } else {
          const kept = await keepPicture(files[n - 1], addPicture)
          if ('error' in kept) {
            if (!stopped()) setError(`${kept.error} Nothing was added.`)
            return
          }
          picture = kept.picture
        }
        steps.push({ ...emptySlide(), heading: pdf ? `${baseName(files[0].name)} – ${n}` : baseName(files[n - 1].name), layout: 'picture', picture })
      }
      if (!stopped()) addAll(steps)
    } catch (e) {
      if (!stopped()) setError((e as Error).name === 'PdfProblem' ? (e as Error).message : 'A page could not be read. Nothing was added.')
    } finally {
      pdf?.close()
      if (!stopped()) setProgress(null)
    }
  }

  return {
    progress,
    error,
    add,
    cancel: () => {
      run.current++
      setProgress(null)
    },
  }
}
````

**Create `src/renderer/src/control/SlideWindow.tsx`:**

````tsx
import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent } from 'react'
import { hasContent, normalizeSlide, revealCount, toDisplaySlide, type SlideLayout, type SlideStep } from '../../../shared/slides'
import type { Styles } from '../../../shared/styles'
import type { DisplayInfo } from '../../../shared/types'
import { SlideView, SMALL_TEXT } from '../verse/SlideView'
import './slideWindow.css'
import { keepPicture, PICTURE_FILES } from './useSlidesFromFile'

interface Props {
  slide: SlideStep
  /** A new slide, not one being changed. */
  isNew: boolean
  styles: Styles
  info: DisplayInfo
  addPicture(bytes: Uint8Array): Promise<string | null>
  onSave(slide: SlideStep): void
  onClose(): void
}

const PREVIEW_WIDTH = 460
const LAYOUTS: [SlideLayout, string][] = [
  ['right', 'Words, picture on the right'],
  ['left', 'Words, picture on the left'],
  ['below', 'Words, picture below'],
  ['picture', 'Picture only'],
]

/** Makes a slide or changes one, with a picture of what the class will see. */
export function SlideWindow({ slide: initial, isNew, styles, info, addPicture, onSave, onClose }: Props) {
  const [draft, setDraft] = useState(initial)
  const [text, setText] = useState(initial.points.join('\n'))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const [size, setSize] = useState(1)
  const file = useRef<HTMLInputElement>(null)

  const slide = useMemo<SlideStep>(() => {
    const { handout } = initial
    return { ...normalizeSlide({ ...draft, points: text.split('\n') }), ...(handout && { handout }) }
  }, [draft, text, initial])
  const changed = JSON.stringify(slide) !== JSON.stringify(initial)
  const change = (patch: Partial<SlideStep>) => setDraft(d => ({ ...d, ...patch }))
  const close = () => (changed && !asking ? setAsking(true) : onClose())

  const takePicture = async (f: File | undefined) => {
    if (!f || busy) return
    setBusy(true)
    setError(null)
    const kept = await keepPicture(f, addPicture)
    setBusy(false)
    if ('error' in kept) setError(kept.error)
    else setDraft(d => ({ ...d, picture: kept.picture, layout: d.layout === 'words' ? 'right' : d.layout }))
  }
  const onPaste = (e: ClipboardEvent) => {
    const f = [...e.clipboardData.files].find(x => x.type.startsWith('image/'))
    if (!f) return
    e.preventDefault()
    void takePicture(f)
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    void takePicture(e.dataTransfer.files[0])
  }

  // Runs before the study window's own key handler, so no shortcut acts from behind this window.
  const latest = useRef(close)
  latest.current = close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      latest.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const k = PREVIEW_WIDTH / info.width
  const words = slide.layout !== 'picture'
  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label={isNew ? 'New slide' : 'Edit slide'}>
      <div className="help-panel slide-window" onPaste={onPaste} onDragOver={e => e.preventDefault()} onDrop={onDrop}>
        <h2>{isNew ? 'New slide' : 'Edit slide'}</h2>
        <div className="slide-window__columns">
          <div className="slide-window__form">
            <label>
              {words ? 'Heading' : 'Name in the lesson'}
              <input autoFocus value={draft.heading} onChange={e => change({ heading: e.target.value })} />
            </label>
            {words && (
              <>
                <label>
                  Text, one point to a line
                  <textarea rows={8} value={text} onChange={e => setText(e.target.value)} />
                </label>
                <label className="export-choice">
                  <input type="checkbox" checked={draft.bullets} onChange={e => change({ bullets: e.target.checked })} />
                  Bullets
                </label>
                <label className="export-choice">
                  <input type="checkbox" checked={draft.reveal} onChange={e => change({ reveal: e.target.checked })} />
                  Show one point at a time
                </label>
              </>
            )}
            <div className="button-row">
              <button type="button" className="btn" disabled={busy} onClick={() => file.current?.click()}>
                {slide.picture ? 'Change picture…' : 'Choose picture…'}
              </button>
              {slide.picture && (
                <button type="button" className="btn" onClick={() => change({ picture: null, layout: 'words' })}>
                  Remove picture
                </button>
              )}
              <input
                ref={file}
                type="file"
                hidden
                accept={PICTURE_FILES}
                aria-label="Picture file"
                onChange={e => {
                  void takePicture(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </div>
            <p className="muted">You can also paste a picture, or drop one here.</p>
            {slide.picture && (
              <label>
                Layout
                <select value={slide.layout} onChange={e => change({ layout: e.target.value as SlideLayout })}>
                  {LAYOUTS.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div>
            <p className="muted">What the class will see</p>
            <div className="slide-window__preview" style={{ width: PREVIEW_WIDTH, height: info.height * k }}>
              <div style={{ width: info.width, height: info.height, transform: `scale(${k})`, transformOrigin: '0 0' }}>
                <SlideView slide={toDisplaySlide(slide, revealCount(slide))} styles={styles} onSize={setSize} />
              </div>
            </div>
            {words && slide.points.length > 0 && size < SMALL_TEXT && (
              <p className="warn" role="status">
                This may be too small to read from the back. Try fewer words or two slides.
              </p>
            )}
          </div>
        </div>
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <div className="button-row">
          {asking ? (
            <>
              <span>{isNew ? 'Close without adding this slide?' : 'Close without keeping your changes?'}</span>
              <button type="button" className="btn" autoFocus onClick={() => setAsking(false)}>
                Go on writing
              </button>
              <button type="button" className="btn" onClick={onClose}>
                Close
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn--primary" disabled={!hasContent(slide) || busy} onClick={() => onSave(slide)}>
                {isNew ? 'Add' : 'Save'}
              </button>
              <button type="button" className="btn" onClick={close}>
                Cancel
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
````

**Create `src/renderer/src/control/slideWindow.css`:**

````css
.help-panel.slide-window {
  box-sizing: border-box;
  width: min(980px, 94vw);
  max-width: none;
  max-height: 94vh;
  overflow-y: auto;
}
.slide-window__columns {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
}
.slide-window__form {
  flex: 1 1 300px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.slide-window__form input:not([type]),
.slide-window__form textarea,
.slide-window__form select {
  display: block;
  width: 100%;
  box-sizing: border-box;
  font: inherit;
}
.slide-window__preview {
  overflow: hidden;
  border: 1px solid var(--border);
}
/* The slide in the reading pane, at the display's shape. */
.slide-tab {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
}
.slide-tab__stage {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  position: relative;
}
/* Teacher view: the points the class has not seen yet. */
.teacher__points .is-waiting {
  opacity: 0.45;
}
````

**Create `src/renderer/src/control/SlideTab.tsx`:**

````tsx
import { useEffect, useRef, useState } from 'react'
import { revealCount, toDisplaySlide, type SlideStep } from '../../../shared/slides'
import type { Styles } from '../../../shared/styles'
import type { DisplayInfo } from '../../../shared/types'
import { SlideView } from '../verse/SlideView'
import { observeSize } from './panelWindow'
import { previewScale } from './PreviewPanel'
import './slideWindow.css'

/** A slide drawn at the display's shape, as large as fits here. */
export function SlidePicture({ slide, styles, info }: { slide: SlideStep; styles: Styles; info: DisplayInfo }) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const ro = observeSize(box.current!, ([e]) => setSize({ width: e.contentRect.width, height: e.contentRect.height }))
    ro.observe(box.current!)
    return () => ro.disconnect()
  }, [])
  const k = previewScale(size, info)
  return (
    <div className="slide-tab__stage" ref={box}>
      <div style={{ position: 'absolute', width: info.width, height: info.height, transform: `scale(${k})`, transformOrigin: '0 0' }}>
        <SlideView slide={toDisplaySlide(slide, revealCount(slide))} styles={styles} />
      </div>
    </div>
  )
}

/** The slide being taught, whole, in the reading pane. */
export function SlideTab({ slide, styles, info, onEdit }: { slide: SlideStep; styles: Styles; info: DisplayInfo; onEdit(): void }) {
  return (
    <div className="slide-tab">
      <div className="button-row">
        <button type="button" className="btn" onClick={onEdit}>
          Edit slide…
        </button>
      </div>
      <SlidePicture slide={slide} styles={styles} info={info} />
    </div>
  )
}
````

**Change `src/renderer/src/control/usePresenting.ts`:**

````diff
@@ -110,5 +110,5 @@ export function usePresenting(chosen: Shown, followState: FollowState, forClass:
     if (wait > 0) followTimer.current = setTimeout(go, wait)
     else go()
-  }, [follow, next.groups, next.strongs, next.map, next.columns, forClass])
+  }, [follow, next.groups, next.strongs, next.map, next.columns, next.slide, forClass])
   useEffect(
     () => () => {
````

**Change `src/renderer/src/control/PreviewPanel.tsx`:**

````diff
@@ -1,4 +1,5 @@
 import { useEffect, useLayoutEffect, useRef, useState } from 'react'
 import type { DisplayMap } from '../../../shared/maps'
+import type { DisplaySlide } from '../../../shared/slides'
 import type { Styles } from '../../../shared/styles'
 import type { DisplayColumns, DisplayGroup, DisplayInfo, DisplayStrongs, OtherText, ScrollCommand } from '../../../shared/types'
@@ -29,4 +30,6 @@ interface Props {
   /** The map on the display, mirrored here. */
   map: DisplayMap | null
+  /** The slide on the display. */
+  slide?: DisplaySlide
   /** The verse the audio is reading, marked on the display. */
   reading: string | null
@@ -56,4 +59,5 @@ export function PreviewPanel({
   strongs,
   map,
+  slide,
   reading,
   hidden,
@@ -99,5 +103,5 @@ export function PreviewPanel({
     if (el.firstElementChild) ro.observe(el.firstElementChild)
     return () => ro.disconnect()
-  }, [groups, strongs, map, columns, others, styles, blank, info])
+  }, [groups, strongs, map, slide, columns, others, styles, blank, info])
 
   const k = previewScale({ width: Math.max(0, panel.width - BAR_SPACE), height: panel.height }, info)
@@ -152,5 +156,5 @@ export function PreviewPanel({
             style={{ width: info.width, height: info.height, transform: `scale(${k})` }}
           >
-            <DisplayLayout groups={groups} styles={styles} blank={blank} strongs={strongs} map={map} reading={reading} hidden={hidden} columns={columns} others={others} versesRef={versesEl} />
+            <DisplayLayout groups={groups} styles={styles} blank={blank} strongs={strongs} map={map} slide={slide} reading={reading} hidden={hidden} columns={columns} others={others} versesRef={versesEl} />
           </div>
         </div>
````

**Change `src/renderer/src/control/PresentBar.tsx`:**

````diff
@@ -20,6 +20,7 @@ interface Props {
 export function PresentBar({ presenting: p, empty, followAudio, onFollowAudio, onScroll, onScale, onTeacher }: Props) {
   const label = shownLabel(p.shown, p.blank)
-  // Scrolling and text size apply only to verses.
+  // Text size does not apply to a map, nor scrolling to a map or a slide.
   const onMap = p.shown.map !== null
+  const still = onMap || !!p.shown.slide
   return (
     <div className="present-bar" role="toolbar" aria-label="Display">
@@ -68,8 +69,8 @@ export function PresentBar({ presenting: p, empty, followAudio, onFollowAudio, o
         {p.blank ? 'Unblank' : 'Blank'}
       </button>
-      <button type="button" className="btn" title="Scroll the display up" disabled={onMap} onClick={() => onScroll({ kind: 'pageUp' })}>
+      <button type="button" className="btn" title="Scroll the display up" disabled={still} onClick={() => onScroll({ kind: 'pageUp' })}>
         ▲
       </button>
-      <button type="button" className="btn" title="Scroll the display down" disabled={onMap} onClick={() => onScroll({ kind: 'pageDown' })}>
+      <button type="button" className="btn" title="Scroll the display down" disabled={still} onClick={() => onScroll({ kind: 'pageDown' })}>
         ▼
       </button>
````

**Change `src/renderer/src/control/LessonList.tsx`:**

````diff
@@ -4,4 +4,5 @@ import { zoomOf } from './ctrlWheel'
 import type { ClickMods } from './SelectableList'
 import { usePanelWindow } from './panelWindow'
+import { SLIDE_FILES } from './useSlidesFromFile'
 
 export interface LessonListProps {
@@ -26,4 +27,10 @@ export interface LessonListProps {
   onHandout(): void
   onAnswer(answer: 'save' | 'discard' | 'cancel'): void
+  onNewSlide(): void
+  onEditSlide(index: number): void
+  onSlideFiles(files: File[]): void
+  /** What Add slides from a file is doing, or null. */
+  slideProgress: string | null
+  onCancelSlides(): void
 }
 
@@ -73,4 +80,5 @@ export function LessonList(p: LessonListProps) {
   const dragFrom = useRef<number | null>(null)
   const listRef = useRef<HTMLOListElement>(null)
+  const fileRef = useRef<HTMLInputElement>(null)
   const steps = p.kept?.lesson.steps ?? []
 
@@ -160,4 +168,37 @@ export function LessonList(p: LessonListProps) {
         </div>
       )}
+      {p.asking === null && (
+        <div className="button-row lesson__buttons">
+          {p.slideProgress !== null ? (
+            <>
+              <span role="status">{p.slideProgress}</span>
+              <button type="button" className="btn" onClick={p.onCancelSlides}>
+                Cancel
+              </button>
+            </>
+          ) : (
+            <>
+              <button type="button" className="btn" onClick={p.onNewSlide}>
+                New slide…
+              </button>
+              <button type="button" className="btn" title="A PDF, or pictures: each page or picture becomes a step" onClick={() => fileRef.current?.click()}>
+                Add slides from a file…
+              </button>
+            </>
+          )}
+          <input
+            ref={fileRef}
+            type="file"
+            hidden
+            multiple
+            accept={SLIDE_FILES}
+            aria-label="Slide files"
+            onChange={e => {
+              p.onSlideFiles([...(e.target.files ?? [])])
+              e.target.value = ''
+            }}
+          />
+        </div>
+      )}
       {p.error && <p className="error-text">{p.error}</p>}
       {!p.kept ? (
@@ -201,4 +242,5 @@ export function LessonList(p: LessonListProps) {
                   >
                     <span className="lesson-step__num">{i + 1}.</span> {s.kind === 'map' && '🗺 '}
+                    {s.kind === 'slide' && '▭ '}
                     {p.labels[i]}
                   </button>
@@ -248,4 +290,16 @@ export function LessonList(p: LessonListProps) {
             {steps[menu.index]?.note ? 'Edit note' : 'Add note'}
           </button>
+          {steps[menu.index]?.kind === 'slide' && (
+            <button
+              type="button"
+              role="menuitem"
+              onClick={() => {
+                setMenu(null)
+                p.onEditSlide(menu.index)
+              }}
+            >
+              Edit slide…
+            </button>
+          )}
           <button
             type="button"
````

**Change `src/renderer/src/control/ReadingPane.tsx`:**

````diff
@@ -90,6 +90,8 @@ interface Props {
   /** The open map's title, or null when no map is open (then there are no tabs). */
   mapTitle: string | null
-  front: ReadingFront
-  onFront(front: ReadingFront): void
+  front: ReadingFront | 'slide'
+  onFront(front: ReadingFront | 'slide'): void
+  /** The slide being taught: its name and its view; null or missing when the current step is not a slide. */
+  slide?: { title: string; view: ReactNode } | null
   onCloseMap(): void
   /** The map viewer, shown while the map tab is in front. */
@@ -137,5 +139,7 @@ export function ReadingPane(props: Props) {
   const harmony = props.harmony ?? null
   const showHarmony = harmony !== null && props.front === 'harmony'
-  const showText = !showMap && !showHarmony
+  const slide = props.slide ?? null
+  const showSlide = slide !== null && props.front === 'slide'
+  const showText = !showMap && !showHarmony && !showSlide
 
   useLayoutEffect(() => {
@@ -266,5 +270,5 @@ export function ReadingPane(props: Props) {
   return (
     <main className="panel reading-pane" ref={paneRef}>
-      {(props.mapTitle !== null || harmony) && (
+      {(props.mapTitle !== null || harmony || slide) && (
         <div className="reading-tabs" role="tablist" aria-label="Reading pane">
           <button
@@ -309,5 +313,10 @@ export function ReadingPane(props: Props) {
             </span>
           )}
-          {!showText && addToLesson}
+          {slide && (
+            <button type="button" role="tab" className="reading-tabs__tab" aria-selected={showSlide} onClick={() => props.onFront('slide')}>
+              Slide: {slide.title}
+            </button>
+          )}
+          {!showText && !showSlide && addToLesson}
         </div>
       )}
@@ -315,4 +324,5 @@ export function ReadingPane(props: Props) {
       {showMap && <div className="reading-pane__map">{props.map}</div>}
       {showHarmony && <div className="reading-pane__map">{harmony.view}</div>}
+      {showSlide && <div className="reading-pane__map">{slide.view}</div>}
 
       <div className="reading-pane__text" hidden={!showText}>
````

**Change `src/renderer/src/control/HandoutWindow.tsx`:**

````diff
@@ -8,4 +8,5 @@ import { findMap, stepLabel } from '../../../shared/lessonCheck'
 import type { HandoutSheet, LessonExportFormat, LessonExportResult } from '../../../shared/lessonExport'
 import { mapUrl, type MapEntry } from '../../../shared/maps'
+import { pictureUrl } from '../../../shared/slides'
 import type { BibleIndex, DisplayGroup } from '../../../shared/types'
 import { useHandout } from './useHandout'
@@ -251,5 +252,5 @@ export function HandoutWindow({ lesson, onChange, index, maps, problemCount, fil
     }
   }
-  const choice = (key: 'wordList' | 'nameDate' | 'maps', label: string) => (
+  const choice = (key: 'wordList' | 'nameDate' | 'maps' | 'slides', label: string) => (
     <label>
       <input type="checkbox" checked={choices[key]} onChange={e => change(l => changeWhole(l, (h): LessonHandout => ({ ...h, [key]: e.target.checked })))} />{' '}
@@ -284,4 +285,5 @@ export function HandoutWindow({ lesson, onChange, index, maps, problemCount, fil
           {choice('nameDate', 'Name and date lines')}
           {choice('maps', 'Maps')}
+          {lesson.steps.some(s => s.kind === 'slide') && choice('slides', 'Include slides')}
           <button type="button" className="btn handout__close" disabled={busy} onClick={close}>
             Close
@@ -313,5 +315,20 @@ export function HandoutWindow({ lesson, onChange, index, maps, problemCount, fil
                 <section key={i} aria-label={label}>
                   <h3>{label}</h3>
-                  {s.kind === 'map' ? (
+                  {s.kind === 'slide' ? (
+                    choices.slides ? (
+                      <>
+                        {s.layout !== 'picture' && s.points.length > 0 && (
+                          <ul>
+                            {s.points.map((p, n) => (
+                              <li key={n}>{p}</li>
+                            ))}
+                          </ul>
+                        )}
+                        {s.picture && <img className="handout__map" src={pictureUrl(s.picture)} alt="" draggable={false} />}
+                      </>
+                    ) : (
+                      <p className="muted">The slide is left out.</p>
+                    )
+                  ) : s.kind === 'map' ? (
                     map ? (
                       choices.maps ? (
````

**Change `src/renderer/src/control/TeacherView.tsx`:**

````diff
@@ -8,6 +8,9 @@ import type { Styles } from '../../../shared/styles'
 import { themeVars } from '../../../shared/theme'
 import type { DisplayInfo, ScrollCommand } from '../../../shared/types'
+import { nextPlace, revealCount } from '../../../shared/slides'
 import { ClassClock } from './ClassClock'
 import { PreviewPanel } from './PreviewPanel'
+import { SlidePicture } from './SlideTab'
+import './slideWindow.css'
 import './teacherView.css'
 import { useNextStep } from './useNextStep'
@@ -23,4 +26,6 @@ interface Props {
   /** The step being taught, or null before the first. */
   current: number | null
+  /** How many points of the current slide are out. */
+  out: number
   labels: string[]
   problems: (string | null)[]
@@ -45,8 +50,13 @@ export function TeacherView(p: Props) {
   const at = p.current
   const step = at === null ? undefined : steps[at]
-  const nextAt = at === null ? 0 : at + 1
-  const next = useNextStep(steps[nextAt], p.index, p.maps)
+  const place = nextPlace(steps, at === null ? null : { step: at, out: p.out }, 1)
+  const nextAt = place?.step ?? steps.length
+  /** The next press brings out a point of this slide. */
+  const point = place && place.step === at && step?.kind === 'slide' ? step.points[place.out - 1] : null
+  const nextStep = steps[nextAt]
+  const next = useNextStep(nextStep, p.index, p.maps)
   const teaching = steps.length > 0
   const onMap = shown.map !== null
+  const still = onMap || !!shown.slide
   const note = at === null ? p.lesson?.opening : step?.note
   const problem = at === null ? null : p.problems[at]
@@ -84,4 +94,5 @@ export function TeacherView(p: Props) {
               strongs={shown.strongs}
               map={shown.map}
+              slide={shown.slide}
               reading={reading}
               hidden={shown.hidden}
@@ -118,9 +129,23 @@ export function TeacherView(p: Props) {
                   !problem && <p className="muted">{at === null ? 'Press N or Next to begin.' : 'No note for this step'}</p>
                 )}
+                {step?.kind === 'slide' && revealCount(step) > 0 && (
+                  <ul className="teacher__points" aria-label="The whole slide">
+                    {step.points.map((text, i) => (
+                      <li key={i} className={i < p.out ? undefined : 'is-waiting'}>
+                        {text}
+                      </li>
+                    ))}
+                  </ul>
+                )}
               </div>
             </section>
             <section className="teacher__next" aria-label="Next">
-              {nextAt >= steps.length ? (
+              {!place ? (
                 <h2>Last step</h2>
+              ) : point ? (
+                <>
+                  <h2>Next point</h2>
+                  <p className="teacher__verses">{point}</p>
+                </>
               ) : (
                 <>
@@ -130,4 +155,6 @@ export function TeacherView(p: Props) {
                   {p.problems[nextAt] ? (
                     <p className="warn">⚠ {p.problems[nextAt]}</p>
+                  ) : nextStep?.kind === 'slide' ? (
+                    <SlidePicture slide={nextStep} styles={p.styles} info={p.info} />
                   ) : next.map ? (
                     <img src={mapUrl(next.map.id)} alt={next.map.title} draggable={false} />
@@ -151,8 +178,8 @@ export function TeacherView(p: Props) {
         {teaching && (
           <>
-            <button type="button" className="btn" title="The step before (P)" disabled={at === null || at === 0} onClick={() => p.onStep(-1)}>
+            <button type="button" className="btn" title="The step before (P)" disabled={!nextPlace(steps, at === null ? null : { step: at, out: p.out }, -1)} onClick={() => p.onStep(-1)}>
               ‹ Previous
             </button>
-            <button type="button" className="btn btn--primary" title="The next step (N)" disabled={nextAt >= steps.length} onClick={() => p.onStep(1)}>
+            <button type="button" className="btn btn--primary" title="The next step (N)" disabled={!place} onClick={() => p.onStep(1)}>
               Next ›
             </button>
@@ -162,8 +189,8 @@ export function TeacherView(p: Props) {
           {blank ? 'Unblank' : 'Blank'}
         </button>
-        <button type="button" className="btn" title="Scroll the display up" disabled={onMap} onClick={() => p.onScroll({ kind: 'pageUp' })}>
+        <button type="button" className="btn" title="Scroll the display up" disabled={still} onClick={() => p.onScroll({ kind: 'pageUp' })}>
           ▲
         </button>
-        <button type="button" className="btn" title="Scroll the display down" disabled={onMap} onClick={() => p.onScroll({ kind: 'pageDown' })}>
+        <button type="button" className="btn" title="Scroll the display down" disabled={still} onClick={() => p.onScroll({ kind: 'pageDown' })}>
           ▼
         </button>
````

**Change `src/renderer/src/control/ControlScreen.tsx`:**

````diff
@@ -1,2 +1,8 @@
+import type { ReadingFront } from '../../../shared/studyPrefs'
+import { IMPORT_LIMIT } from '../../../shared/importList'
+import { emptySlide, slideLabel, toDisplaySlide, type SlideStep } from '../../../shared/slides'
+import { SlideTab } from './SlideTab'
+import { SlideWindow } from './SlideWindow'
+import { useSlidesFromFile } from './useSlidesFromFile'
 import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
 import type { ControlApi } from '../../../shared/api'
@@ -169,11 +175,29 @@ export function ControlScreen() {
   }
   const [maps, setMaps] = useState<MapEntry[] | null>(null)
-  const mapTab = useMapTab(maps, savedPrefs, updatePrefs)
-  const mapFront = mapTab.front === 'map' && mapTab.entry !== null
-  const harmony = useHarmonyTab(savedPrefs, updatePrefs)
-  const harmonyFront = mapTab.front === 'harmony' && harmony.entry !== null
+  // The slide being taught has a tab of its own while it is the lesson's current step. Whatever else comes forward puts it behind.
+  const [slideFront, setSlideFront] = useState(false)
+  const updateFront = (patch: Parameters<typeof updatePrefs>[0]) => {
+    if (typeof patch === 'object' && patch.front) setSlideFront(false)
+    updatePrefs(patch)
+  }
+  const lesson = useLesson(
+    () => api().getLesson(),
+    kept => void api().setLesson(kept),
+  )
+  const currentStep = lesson.current !== null ? lesson.kept?.lesson.steps[lesson.current] : undefined
+  const slideNow = currentStep?.kind === 'slide' ? currentStep : null
+  const slideShown = useMemo(() => slideNow && toDisplaySlide(slideNow, lesson.out), [slideNow, lesson.out])
+  const onSlide = slideFront && slideShown !== null
+  const mapTab = useMapTab(maps, savedPrefs, updateFront)
+  const mapFront = !onSlide && mapTab.front === 'map' && mapTab.entry !== null
+  const harmony = useHarmonyTab(savedPrefs, updateFront)
+  const harmonyFront = !onSlide && mapTab.front === 'harmony' && harmony.entry !== null
   const harmonyRef = useRef<HTMLDivElement>(null)
   // Choosing or reading verses shows the text.
-  const toText = () => mapTab.setFront('text')
+  const toFront = (front: ReadingFront) => {
+    setSlideFront(false)
+    mapTab.setFront(front)
+  }
+  const toText = () => toFront('text')
   const paneRef = useRef<HTMLDivElement>(null)
   const [recent, setRecent] = useState<string[]>([])
@@ -250,10 +274,12 @@ export function ControlScreen() {
   const chosenNow = useMemo<Shown>(
     () =>
-      shownMap
+      onSlide && slideShown
+        ? { ...NOTHING_SHOWN, slide: slideShown }
+        : shownMap
         ? { ...NOTHING_SHOWN, map: shownMap }
         : harmonyFront && harmony.shown
         ? { ...NOTHING_SHOWN, ...harmony.shown }
         : { passages: selection.passages, groups: selection.groups, strongs: shownStrongs, map: null },
-    [shownMap, harmonyFront, harmony.shown, selection.passages, selection.groups, shownStrongs],
+    [onSlide, slideShown, shownMap, harmonyFront, harmony.shown, selection.passages, selection.groups, shownStrongs],
   )
   // While an event's verses load, what was in front before stays, so nothing in between reaches the class.
@@ -770,5 +796,5 @@ export function ControlScreen() {
   const onCopyKey = useRef<(e: ClipboardEvent) => void>(() => {})
   onCopyKey.current = e => {
-    if (e.defaultPrevented || !e.clipboardData || dialogOpen || helpOpen || mapFront || harmonyFront || selection.groups.length === 0) return
+    if (e.defaultPrevented || !e.clipboardData || dialogOpen || helpOpen || mapFront || harmonyFront || onSlide || selection.groups.length === 0) return
     if (isTextEntry(document.activeElement) || (window.getSelection()?.toString() ?? '') !== '') return
     e.preventDefault()
@@ -855,13 +881,9 @@ export function ControlScreen() {
   }
 
-  const lesson = useLesson(
-    () => api().getLesson(),
-    kept => void api().setLesson(kept),
-  )
   const lessonFiles = useLessonFiles(api(), lesson, l => withCatalogTitles(l, maps ?? []))
   const lessonSteps = lesson.kept?.lesson.steps ?? []
   const lessonLabels = useMemo(() => lessonSteps.map(s => stepLabel(s, index, maps ?? [])), [lessonSteps, index, maps])
   const lessonProblems = useMemo(
-    () => lessonSteps.map(s => (index && (s.kind === 'passage' || maps) ? stepProblem(s, index, maps ?? []) : null)),
+    () => lessonSteps.map(s => (index && (s.kind !== 'map' || maps) ? stepProblem(s, index, maps ?? []) : null)),
     [lessonSteps, index, maps],
   )
@@ -874,4 +896,9 @@ export function ControlScreen() {
     const n = ++stepGone.current
     if (!step || lessonProblems[i]) return
+    if (step.kind === 'slide') {
+      setSlideFront(true)
+      presenting.showNow({ ...NOTHING_SHOWN, slide: toDisplaySlide(step, lesson.outNow()) })
+      return
+    }
     if (step.kind === 'map') {
       const entry = findMap(step.name, maps ?? [])
@@ -910,9 +937,24 @@ export function ControlScreen() {
   }
   const addToLesson = () => {
+    if (onSlide) return
     if (mapFront && mapTab.entry) lesson.add({ kind: 'map', name: mapTab.entry.title, view: mapTab.view, note: '' })
     else if (harmonyFront) addAccounts()
     else if (selection.passages.length > 0) lesson.add({ kind: 'passage', text: toReferenceText(selection.passages), note: '' })
   }
-  const canAddToLesson = (mapFront && mapTab.entry !== null) || harmonyFront || selection.passages.length > 0
+  const canAddToLesson = !onSlide && ((mapFront && mapTab.entry !== null) || harmonyFront || selection.passages.length > 0)
+
+  /** The slide being made or changed: its place in the lesson, or null for a new one. */
+  const [slideEdit, setSlideEdit] = useState<{ at: number | null; slide: SlideStep } | null>(null)
+  const editSlide = (at: number) => {
+    const step = lesson.kept?.lesson.steps[at]
+    if (step?.kind === 'slide') setSlideEdit({ at, slide: step })
+  }
+  const slideFiles = useSlidesFromFile({
+    addPicture: bytes => api().addPicture(bytes),
+    room: () => IMPORT_LIMIT - (latestLesson.current.kept?.lesson.steps.length ?? 0),
+    addAll: steps => latestLesson.current.addAll(steps),
+  })
+  const latestLesson = useRef(lesson)
+  latestLesson.current = lesson
 
   const lessonStepNow = lesson.current !== null ? lessonSteps[lesson.current] : undefined
@@ -944,5 +986,5 @@ export function ControlScreen() {
   const chooseMonitor = (id: number | null) => void api().setDisplayMonitor(id)
   const otherTheme = prefs.theme === 'dark' ? 'light' : 'dark'
-  const dialogOpen = exportOpen || (lessonExportOpen && !!lesson.kept) || (handoutOpen && !!lesson.kept) || !!printPlan || !!practicing || cardsOpen || styleOpen || audioOpen || settingsOpen || missingOpen
+  const dialogOpen = exportOpen || slideEdit !== null || (lessonExportOpen && !!lesson.kept) || (handoutOpen && !!lesson.kept) || !!printPlan || !!practicing || cardsOpen || styleOpen || audioOpen || settingsOpen || missingOpen
   // The teacher view covers the study window. Whatever opens a window, or ends presenting, closes it.
   const [teacherOpen, setTeacherOpen] = useState(false)
@@ -992,5 +1034,5 @@ export function ControlScreen() {
     words,
     dropWords,
-    textFront: !mapFront && !harmonyFront,
+    textFront: !mapFront && !harmonyFront && !onSlide,
     toText,
     toggleAudio: togglePlay,
@@ -1010,5 +1052,5 @@ export function ControlScreen() {
     words,
     dropWords,
-    textFront: !mapFront && !harmonyFront,
+    textFront: !mapFront && !harmonyFront && !onSlide,
     toText,
     toggleAudio: togglePlay,
@@ -1058,5 +1100,5 @@ export function ControlScreen() {
         else if (action.type === 'search') cur.closeTeacher(cur.openSearch)
         else if (action.type === 'help') setHelpOpen(true)
-        else if (action.type === 'scroll') cur.presenting.shown.map === null && api().scroll(action.cmd)
+        else if (action.type === 'scroll') cur.presenting.shown.map === null && !cur.presenting.shown.slide && api().scroll(action.cmd)
         else if (action.type === 'scale') cur.stepNote(action.dir)
         else if (action.type === 'audio') cur.toggleAudio()
@@ -1142,5 +1184,5 @@ export function ControlScreen() {
             current={lesson.current}
             selected={lesson.selection.selected}
-            error={lessonFiles.error}
+            error={slideFiles.error ?? lessonFiles.error}
             asking={lessonFiles.asking}
             onClick={(i, mods) => {
@@ -1160,4 +1202,9 @@ export function ControlScreen() {
             onHandout={() => setHandoutOpen(true)}
             onAnswer={lessonFiles.answer}
+            onNewSlide={() => setSlideEdit({ at: null, slide: emptySlide() })}
+            onEditSlide={editSlide}
+            onSlideFiles={files => void slideFiles.add(files)}
+            slideProgress={slideFiles.progress}
+            onCancelSlides={slideFiles.cancel}
           />
         ) : listTab === 'plan' ? (
@@ -1189,4 +1236,5 @@ export function ControlScreen() {
           strongs={presenting.shown.strongs}
           map={presenting.shown.map}
+          slide={presenting.shown.slide}
           reading={presenting.reading}
           hidden={presenting.shown.hidden}
@@ -1512,6 +1560,14 @@ export function ControlScreen() {
             onClear={clear}
             mapTitle={mapTab.entry?.title ?? null}
-            front={mapTab.front}
-            onFront={mapTab.setFront}
+            front={onSlide ? 'slide' : mapTab.front}
+            onFront={front => (front === 'slide' ? setSlideFront(true) : toFront(front))}
+            slide={
+              slideNow && styles && lesson.current !== null
+                ? {
+                    title: slideLabel(slideNow),
+                    view: <SlideTab slide={slideNow} styles={styles} info={info} onEdit={() => editSlide(lesson.current!)} />,
+                  }
+                : null
+            }
             onCloseMap={mapTab.close}
             map={
@@ -1661,4 +1717,19 @@ export function ControlScreen() {
           />
         )}
+        {slideEdit && styles && (
+          <SlideWindow
+            slide={slideEdit.slide}
+            isNew={slideEdit.at === null}
+            styles={styles}
+            info={info}
+            addPicture={bytes => api().addPicture(bytes)}
+            onSave={slide => {
+              if (slideEdit.at === null) lesson.add(slide)
+              else lesson.setSlide(slideEdit.at, slide)
+              setSlideEdit(null)
+            }}
+            onClose={() => setSlideEdit(null)}
+          />
+        )}
         {printPlan && (
           <PlanPrintDialog
@@ -1728,4 +1799,5 @@ export function ControlScreen() {
           lesson={lesson.kept?.lesson ?? null}
           current={lesson.current}
+          out={lesson.out}
           labels={lessonLabels}
           problems={lessonProblems}
````

- [ ] **Step 4: Check.** Types, and all the unit tests as in Task 2.

- [ ] **Step 5: Break it on purpose:** draw points not yet out; let a canceled import add what it had; let keys typed in the slide window reach the study window. A test fails each time. Put each back.

- [ ] **Step 6: Commit** `feat(slides): make slides, bring them in from a PDF or pictures, and present them`

### Task 4: Real-app tests, Help and the packed app

**Files:**
- Create: `e2e/slides.spec.ts`
- Modify: `src/renderer/src/control/HelpPanel.tsx`
- Modify: `src/shared/releaseNotes.ts`
- Modify: `README.md`

- [ ] **Step 1: The real-app tests.**

**Create `e2e/slides.spec.ts`:**

````ts
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { createWriteStream, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import PDFDocument from 'pdfkit'
import { stubDialogs } from './support/standIns'

/* Slides in a lesson, driving the real app built by `npm run e2e`, with a real PDF and real pictures. */

const ROOT = resolve(__dirname, '..')
const MAPS = join(ROOT, 'resources', 'maps')
let app: ElectronApplication
let page: Page
let display: Page
let work: string
const file = (name: string) => join(work, name)
const steps = () => page.locator('.lesson-step')
const slideWindow = () => page.locator('.slide-window')
const press = async (...keys: string[]) => {
  for (const key of keys) await page.keyboard.press(key)
}
const shoot = (p: Page, name: string) => p.screenshot({ path: test.info().outputPath(`${name}.png`) })

/** Three pages: two wide, one 4:3, with a photo and a font the file does not carry. */
async function makePdf(path: string) {
  const pdf = new PDFDocument({ autoFirstPage: false })
  const out = createWriteStream(path)
  pdf.pipe(out)
  for (const [n, size] of ([[1, [960, 540]], [2, [960, 540]], [3, [720, 540]]] as [number, [number, number]][])) {
    pdf.addPage({ size, margin: 0 })
    pdf.rect(0, 0, ...size).fill('#203060').fillColor('white').font('Helvetica').fontSize(60).text(`Page ${n}`, 60, 60)
    if (n === 2) pdf.image(join(MAPS, readdirSync(MAPS).find(f => f.endsWith('.jpg'))!), 60, 180, { height: 300 })
  }
  pdf.end()
  await once(out, 'finish')
}

test.describe.configure({ mode: 'serial', timeout: 30_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await makePdf(file('Mercy.pdf'))
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${file('user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
  const lists = page.locator('section[aria-label="My Work"]')
  if (!(await page.getByRole('button', { name: 'New slide…' }).isVisible())) await lists.locator('.section__head button').first().click()
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('a slide is written, with its picture, and long words shrink to fit', async () => {
  await page.getByRole('button', { name: 'New slide…' }).click()
  await slideWindow().getByLabel('Heading').fill('What does mercy mean?')
  await slideWindow().getByLabel('Text, one point to a line').fill('Not getting what we deserve\nGod gives it freely\nWe give it to others')
  await slideWindow().getByLabel('Show one point at a time').check()
  await slideWindow().getByLabel('Picture file').setInputFiles(join(MAPS, readdirSync(MAPS).find(f => f.endsWith('.jpg'))!))
  await expect(slideWindow().locator('.slide__picture img')).toBeVisible()
  await expect.poll(() => slideWindow().locator('.slide__picture img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
  // The preview is beside the form, not under it.
  const [form, preview] = [(await slideWindow().locator('.slide-window__form').boundingBox())!, (await slideWindow().locator('.slide-window__preview').boundingBox())!]
  expect(preview.x).toBeGreaterThan(form.x + form.width - 1)
  await expect(slideWindow().getByRole('button', { name: 'Add', exact: true })).toBeInViewport()
  await shoot(page, 'window')
  await slideWindow().getByRole('button', { name: 'Add', exact: true }).click()
  await expect(steps()).toHaveCount(1)

  await page.getByRole('button', { name: 'New slide…' }).click()
  await slideWindow().getByLabel('Text, one point to a line').fill(Array.from({ length: 24 }, (_, i) => `${i + 1}. A long point that goes on and on about the green grass of Galilee`).join('\n'))
  const words = slideWindow().locator('.slide__words')
  expect(await words.evaluate(e => e.scrollHeight <= e.clientHeight + 1)).toBe(true)
  await expect(slideWindow().getByRole('status')).toContainText('too small to read')
  await shoot(page, 'long')
  await press('Escape')
  await slideWindow().getByRole('button', { name: 'Close', exact: true }).click()
  await expect(slideWindow()).toHaveCount(0)
  await expect(steps()).toHaveCount(1)
})

test('a PDF becomes steps in order, with its own font and photo', async () => {
  await page.getByLabel('Slide files').setInputFiles(file('Mercy.pdf'))
  await expect(steps()).toHaveCount(4)
  await expect(steps().nth(1)).toContainText('Mercy – 1')
  await expect(steps().nth(3)).toContainText('Mercy – 3')
  expect(readdirSync(join(file('user-data'), 'Lesson pictures')).length).toBe(4)
  writeFileSync(file('bad.pdf'), 'not a pdf')
  await page.getByLabel('Slide files').setInputFiles(file('bad.pdf'))
  await expect(page.locator('.lesson')).toContainText('This file could not be read as a PDF.')
  await expect(steps()).toHaveCount(4)
})

test('N and P go through the points and the pages on the display', async () => {
  const opened = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Present ▶' }).click()
  display = await opened
  await page.evaluate(() => (document.activeElement as HTMLElement).blur())
  const seen = () => display.locator('.slide__points li').evaluateAll(all => all.filter(e => getComputedStyle(e).visibility === 'visible').length)
  await press('n')
  await expect(display.locator('.slide__heading')).toHaveText('What does mercy mean?')
  expect(await seen()).toBe(0)
  const place = await display.locator('.slide__heading').boundingBox()
  await press('n', 'n')
  await expect.poll(seen).toBe(2)
  expect(await display.locator('.slide__heading').boundingBox()).toEqual(place)
  await shoot(display, 'display-words')
  await press('t')
  await expect(page.locator('.teacher__points .is-waiting')).toHaveCount(1)
  await shoot(page, 'teacher')
  await press('n')
  await expect.poll(seen).toBe(3)
  await shoot(page, 'teacher-next')
  await press('Escape', 'n')
  const image = display.locator('.slide--picture img')
  await expect.poll(() => image.evaluate((i: HTMLImageElement) => `${i.naturalWidth}x${i.naturalHeight}`)).toBe('2560x1440')
  await press('n')
  await expect(page.locator('.lesson-step.is-current')).toContainText('Mercy – 2')
  await page.waitForTimeout(200)
  await shoot(display, 'display-pdf')
  const tab = (await page.locator('.slide-tab__stage').boundingBox())!
  expect(tab.width).toBeGreaterThan(400)
  await shoot(page, 'study')
  await page.getByRole('button', { name: 'Dark', exact: true }).click()
  await shoot(page, 'dark')
  await page.getByRole('button', { name: 'Light', exact: true }).click()
  await page.evaluate(() => (document.activeElement as HTMLElement).blur())
  await press('b')
  await expect(display.locator('.slide')).toHaveCount(0)
  await press('b')
  await press('p', 'p')
  await expect.poll(seen).toBe(3)
})

test('it saves as one file, which opens with its pictures on another computer', async () => {
  await stubDialogs(app, { save: file('Mercy.lesson') })
  await page.locator('.lesson').getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => existsSync(file('Mercy.lesson'))).toBe(true)
  expect(readFileSync(file('Mercy.lesson')).subarray(0, 2).toString()).toBe('PK')
  await page.locator('.lesson').getByRole('button', { name: 'New', exact: true }).click()
  await expect(steps()).toHaveCount(0)
  rmSync(join(file('user-data'), 'Lesson pictures'), { recursive: true })
  await stubDialogs(app, { open: file('Mercy.lesson') })
  await page.locator('.lesson').getByRole('button', { name: 'Open…' }).click()
  await expect(steps()).toHaveCount(4)
  await steps().nth(3).locator('button').first().click()
  await expect.poll(() => display.locator('.slide--picture img').evaluate((i: HTMLImageElement) => `${i.naturalWidth}x${i.naturalHeight}`)).toBe('2560x1920')
})

test('a .txt lesson that gains a picture is saved as a new file, and the .txt stays', async () => {
  writeFileSync(file('Plain.txt'), 'Lesson: Plain\r\njn 3:16\r\n')
  await stubDialogs(app, { open: file('Plain.txt'), save: file('Plain.lesson') })
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = (async () => ({ response: 0, checkboxChecked: false })) as typeof dialog.showMessageBox
  })
  await page.locator('.lesson').getByRole('button', { name: 'Open…' }).click()
  await expect(steps()).toHaveCount(1)
  await page.getByLabel('Slide files').setInputFiles(join(MAPS, readdirSync(MAPS).find(f => f.endsWith('.jpg'))!))
  await expect(steps()).toHaveCount(2)
  await page.locator('.lesson').getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => existsSync(file('Plain.lesson'))).toBe(true)
  expect(readFileSync(file('Plain.txt'), 'utf8')).toBe('Lesson: Plain\r\njn 3:16\r\n')
})
````

- [ ] **Step 2: Run them:** `npx electron-vite build`, then `npx playwright test slides`: 5 pass. Look at the saved pictures: the slide window, each layout, the display, Teacher view, the dark theme, and a narrow window.

- [ ] **Step 3: Help, README and release notes.**

**Change `src/renderer/src/control/HelpPanel.tsx`:**

````diff
@@ -310,5 +310,5 @@ export function HelpPanel({ version, videos = [], captions = true, onClose }: Pr
         {watch('lessons')}
         <p>
-          A lesson is a list of passages and maps to step through in class, each with a private note that only you see. Open My Work in
+          A lesson is a list of passages, maps and slides to step through in class, each with a private note that only you see. Open My Work in
           the Find column and choose <strong>Lesson</strong>.
         </p>
@@ -321,5 +321,6 @@ export function HelpPanel({ version, videos = [], captions = true, onClose }: Pr
           <li>
             <strong>Files:</strong> <strong>Save</strong> keeps a lesson as a <code>.txt</code> file you can open in Notepad, email, or
-            share in a Drive folder. <strong>Open…</strong> opens one; old verse lists open as lessons, one step per line. The open
+            share in a Drive folder. A lesson with pictures in its slides is saved as one <code>.lesson</code> file with the pictures
+            inside. <strong>Open…</strong> opens both kinds; old verse lists open as lessons, one step per line. The open
             lesson is kept when you close the app; a • after its title means it has changes you have not saved.
           </li>
@@ -343,4 +344,35 @@ export function HelpPanel({ version, videos = [], captions = true, onClose }: Pr
           </li>
         </ul>
+        <h3>Your own slides</h3>
+        <p>
+          A lesson can also hold slides of your own, between the verses and maps: a question, an outline, a photo, or slides you
+          already have from another program.
+        </p>
+        <ul>
+          <li>
+            <strong>New slide…</strong> in the Lesson tab: type a heading and your points, one to a line. Choose a picture, paste one
+            with <kbd>Ctrl</kbd>+<kbd>V</kbd> or drop one in, and choose where it goes. The words shrink to fit. Right-click a slide
+            and choose <strong>Edit slide…</strong> to change it.
+          </li>
+          <li>
+            <strong>Show one point at a time:</strong> the class sees the heading first, and each <kbd>N</kbd> (or Next, or your
+            clicker) shows one more point. <kbd>P</kbd> takes one away.
+          </li>
+          <li>
+            <strong>Add slides from a file…</strong> brings in slides from another program. Save them there as a PDF, or as pictures
+            (PNG or JPEG), and choose the PDF, or all the pictures at once. In PowerPoint, use Save As and choose PDF as the type. Each page
+            becomes a step. Their words cannot be changed here, and animations do not move.
+          </li>
+          <li>
+            <strong>Sharing:</strong> another teacher needs version 0.1.44 or later to open a lesson with slides.
+          </li>
+          <li>
+            <strong>Export…</strong> prints every slide. In <strong>Handout…</strong>, tick <strong>Include slides</strong> to give
+            them to the class.
+          </li>
+        </ul>
+        <p>
+          PDF files are read with PDF.js by Mozilla. See PDFJS-LICENSE.txt.
+        </p>
         <p>
           <strong>Recent</strong> keeps the last 50 things you typed and showed, or selected in Browse (verses you add to a
@@ -1004,5 +1036,6 @@ export function HelpPanel({ version, videos = [], captions = true, onClose }: Pr
           <li>
             <strong>The class sees</strong> is a picture of the display. <strong>My note</strong> is the lesson step&apos;s private
-            note, in large letters; A− and A+ beside it change its size. <strong>Next</strong> is the lesson&apos;s next step.
+            note, in large letters; A− and A+ beside it change its size. <strong>Next</strong> is the lesson&apos;s next step, or the
+            next point of a slide. Points the class has not seen yet are gray under your note.
           </li>
           <li>
````

**Change `src/shared/releaseNotes.ts`:**

````diff
@@ -8,4 +8,15 @@ export interface ReleaseNote {
 /** What changed in each version, newest first, in the words a user would use. Add the next version's before `npm run dist`. */
 export const RELEASE_NOTES: ReleaseNote[] = [
+  {
+    version: '0.1.44',
+    date: '2026-12-29',
+    changes: [
+      'Put your own slides in a lesson, between the verses and maps: New slide… in the Lesson tab makes one with a heading, points, a picture, or all three.',
+      'Tick Show one point at a time and each press of N, Next or your clicker shows the class one more point.',
+      'Bring in slides you already have from another program: save them there as a PDF or as pictures, then choose Add slides from a file….',
+      'A lesson with pictures is saved as one .lesson file with the pictures inside. Other teachers need this version to open a lesson with slides.',
+      'Slides are printed by Export…, and by Handout… if you tick Include slides.',
+    ],
+  },
   {
     version: '0.1.43',
````

**Change `README.md`:**

````diff
@@ -26,5 +26,6 @@ Read, search and study the KJV Bible in one window, and show verses on a second
 - Browse: click a book or chapter to read it, or a verse to select it. **Ctrl+click** adds or removes verses (across chapters and books); **Shift+click** selects a range from the last verse clicked; **Ctrl+Shift+click** adds a range. Double-click a chapter to select all of it.
 - Search: press **Ctrl+F** and type. Modes: **All words** (any order; `"quoted phrase"`; `faith*` for word starts), **Exact phrase** (`still wat`), **Any word**, and **Regex** (patterns; Help teaches them with examples to copy). Limit it to the Old or New Testament, the Gospels, or one book. Click results to open them (Ctrl/Shift+click for several). In the verse box, `?still waters` or `/still\s+wat/` opens a search.
-- Lessons: the **Lesson** tab in My Work holds a lesson, a list of passages and maps with private notes. Build it with **Add to lesson** while you read, save it as a `.txt` file (`Lesson: <title>`, then one reference or `map: <map name>` per line, with `> ` notes), and step through it with **N** / **P** or a clicker's Page Down / Page Up while presenting. **Export…** saves a lesson as a Word document or a PDF, with or without your notes. **Handout…** makes a page to print for the class from the lesson, with blanks to fill in (click the words, or **Suggest blanks**), your questions and a word list, and a separate answer sheet, as Word or PDF. They are kept in the lesson file as `#handout` lines. Old verse lists open as lessons. **Recent** keeps the references you typed and showed; click a line to open it, **Ctrl+click** and **Shift+click** select several, right-click (or **Delete**) deletes, and **Clear list** empties it (it asks first).
+- Lessons: the **Lesson** tab in My Work holds a lesson, a list of passages, maps and slides with private notes. Build it with **Add to lesson** while you read, save it as a `.txt` file (`Lesson: <title>`, then one reference or `map: <map name>` per line, with `> ` notes), and step through it with **N** / **P** or a clicker's Page Down / Page Up while presenting. **Export…** saves a lesson as a Word document or a PDF, with or without your notes. **Handout…** makes a page to print for the class from the lesson, with blanks to fill in (click the words, or **Suggest blanks**), your questions and a word list, and a separate answer sheet, as Word or PDF. They are kept in the lesson file as `#handout` lines. Old verse lists open as lessons. **Recent** keeps the references you typed and showed; click a line to open it, **Ctrl+click** and **Shift+click** select several, right-click (or **Delete**) deletes, and **Clear list** empties it (it asks first).
+- Slides in a lesson: **New slide…** makes one with a heading, points and a picture, arranged by the app, shown whole or one point at a time (**N** / **P**). **Add slides from a file…** brings in the pages of a PDF, or pictures, from any slide program. A lesson with pictures is saved as one `.lesson` file (a zip of `lesson.txt` and the pictures); without them it stays a `.txt` file, with `slide: <heading>`, a `# slide:` line of choices and `- ` points. PDF files are read with Mozilla's PDF.js: see `PDFJS-LICENSE.txt`.
 - Yearly reading plan: the **Plan** tab in My Work takes you through the Bible in a year, with the Old and New Testament together or straight through, from any start day and with a free day each week if you want one. Tick off each day, move the unread days on if you fall behind, and print the plan as Word or PDF for the class.
 - Memory verses: the **Memory** tab in My Work keeps verses to learn by heart. Practice hides a few more words at each step, for you alone or on the display for the class, and verses you know come back less and less often. **Print cards…** saves them as cards to cut out, as Word or PDF.
````

- [ ] **Step 4: Everything.** Types, all unit tests, every real-app test, `npm run check-release-notes`.

- [ ] **Step 5: The packed app**, without making an installer: `npx electron-builder --win dir --config.directories.output=<scratch folder>`. Check that its `resources` hold `pdf/cmaps`, `pdf/standard_fonts` and `PDFJS-LICENSE.txt`, and that `pdfjs-dist` is not in `app.asar`. Start it with its own `--user-data-dir` and its network blocked (`--host-resolver-rules="MAP * ~NOTFOUND"`), and bring in a PDF without embedded fonts, a wide one with see-through shapes, one with a JPEG 2000 picture, and a real presentation. Compare them with the originals. If any is wrong, stop and tell the user. `package.json` must still say 0.1.43.

- [ ] **Step 6: Commit** `docs(slides): help, README, release notes and the real-app tests`

- [ ] **Step 7: Start a test copy for the user**, saying that it is one. No installer or push until they ask.
