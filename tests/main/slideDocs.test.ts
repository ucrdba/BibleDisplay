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
