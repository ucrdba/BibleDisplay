import { strFromU8, unzipSync } from 'fflate'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { exportHandout } from '../../src/main/lessonExport/exportHandout'
import { buildHandoutDoc } from '../../src/main/lessonExport/handoutDoc'
import { BLANK, buildLessonDoc, type LessonDocSources } from '../../src/main/lessonExport/lessonDoc'
import { lessonDocx } from '../../src/main/lessonExport/lessonDocx'
import { lessonPdf } from '../../src/main/lessonExport/lessonPdf'
import { changeQuestions, changeStep, changeWhole, toggleBlank } from '../../src/shared/handout'
import type { Lesson } from '../../src/shared/lesson'
import { normalizeHandoutRequest } from '../../src/shared/lessonExport'
import type { MapEntry } from '../../src/shared/maps'
import { fakeIndex } from '../helpers/fakeIndex'
import { pdfText } from '../helpers/pdfText'

const TINY_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64',
)
const TALL_MAP: MapEntry = { id: 'tall', title: 'Holy Land', source: 'biblica', period: 'The Holy Land', credit: 'Map: x', width: 1000, height: 1500, chapters: [] }

const sources = {
  index: fakeIndex,
  getVerses: () => [{ bookId: 43, chapter: 3, verse: 16, text: 'For God so loved the world, that he gave his only begotten Son.', redLetter: [] }],
  maps: [],
  picture: () => null, slidePicture: () => null,
}
const LESSON: Lesson = [
  (l: Lesson) => toggleBlank(l, 0, { verse: '43.3.16', at: 4, word: 'loved' }),
  (l: Lesson) => toggleBlank(l, 0, { verse: '43.3.16', at: 12, word: 'begotten' }),
  (l: Lesson) => changeQuestions(l, 0, () => [{ text: 'Who gave?', lines: 2, answer: 'SECRETANSWER' }]),
  (l: Lesson) => changeQuestions(l, null, () => [{ text: 'And you?', lines: 1, answer: '' }]),
].reduce((l, f) => f(l), {
  title: 'Born again',
  opening: 'SECRETOPENING',
  steps: [
    { kind: 'passage', text: 'jn 3:16', note: 'SECRETNOTE' },
    { kind: 'map', name: 'Nowhere', view: null, note: '' },
  ],
} as Lesson)
const students = (l = LESSON) => buildHandoutDoc(l, 'students', sources)
const answers = (l = LESSON) => buildHandoutDoc(l, 'answers', sources)
/** Everything in every part of a Word file. */
const allOf = (docx: Buffer) => Object.values(unzipSync(new Uint8Array(docx))).map(f => strFromU8(f, true)).join('\n')
const textOf = (docx: Buffer) => strFromU8(unzipSync(new Uint8Array(docx))['word/document.xml']).replace(/<[^>]+>/g, '')

describe('the handout’s pages', () => {
  it('gives students blanks, a word list and lines', () => {
    const doc = students()
    expect(doc.blocks.map(b => b.kind)).toEqual(['nameDate', 'words', 'heading', 'gapped', 'question', 'heading', 'missing', 'heading', 'question'])
    expect(doc.blocks[3]).toEqual({
      kind: 'gapped',
      verses: [{ number: '16', parts: ['For God so ', { blank: true }, ' the world, that he gave his only ', { blank: true }, ' Son.'] }],
    })
    expect(doc.blocks.at(-1)).toEqual({ kind: 'question', number: 2, text: 'And you?', lines: 1 })
  })
  it('fills everything in on the answer sheet', () => {
    const doc = answers()
    expect(doc.blocks.map(b => b.kind)).toEqual(['subtitle', 'heading', 'gapped', 'answer', 'heading', 'missing', 'heading', 'answer'])
    expect(JSON.stringify(doc)).toContain('{"filled":"loved"}')
    expect(doc.blocks[3]).toEqual({ kind: 'answer', number: 1, text: 'Who gave?', answer: 'SECRETANSWER' })
  })
  it('follows the choices and Leave whole', () => {
    const plain = students(changeWhole(changeStep(LESSON, 0, h => ({ ...h, whole: true })), h => ({ ...h, nameDate: false, maps: false })))
    expect(plain.blocks.map(b => b.kind)).toEqual(['heading', 'gapped', 'question', 'heading', 'question'])
    expect(JSON.stringify(plain)).not.toContain('blank')
  })
})

describe('a map on a handout', () => {
  const withMap: LessonDocSources = { ...sources, maps: [TALL_MAP], picture: () => ({ jpeg: TINY_JPEG, width: 1000, height: 1500 }), slidePicture: () => null, }
  const lesson = { ...LESSON, steps: [LESSON.steps[0], { kind: 'map' as const, name: 'Holy Land', view: null, note: '', handout: LESSON.steps[0].handout }] }
  const pages = (pdf: Buffer) => pdf.toString('latin1').match(/\/Type \/Page\b/g)!.length

  it('leaves room for its heading and question, so none is stranded on a page of its own', async () => {
    const doc = buildHandoutDoc(lesson, 'students', withMap)
    expect(pages(await lessonPdf(doc, false))).toBe(2)
    const xml = strFromU8(unzipSync(new Uint8Array(await lessonDocx(doc)))['word/document.xml'])
    // In EMU, 914400 to the inch; the page has room for 9 inches.
    expect(Number(/<wp:extent cx="\d+" cy="(\d+)"/.exec(xml)![1]) / 914400).toBeLessThan(6)
    expect(xml).toMatch(/<w:keepNext\/>(?:(?!<\/w:p>).)*<w:drawing>/)
  })
  it('is still as large as the page allows in Export…', () => {
    expect(buildLessonDoc(lesson, false, withMap).blocks.find(b => b.kind === 'picture')).not.toHaveProperty('small')
  })
})

describe('the files', () => {
  it('hold no answer, note or, with the word list off, blanked word anywhere in the students’ file', async () => {
    const noList = students(changeWhole(LESSON, h => ({ ...h, wordList: false })))
    for (const doc of [students(), noList]) {
      const everything = allOf(await lessonDocx(doc)) + (await lessonPdf(doc, false)).toString('latin1') + pdfText(await lessonPdf(doc, false)).join('')
      expect(everything).not.toContain('SECRET')
      expect(everything.includes('begotten')).toBe(doc !== noList)
    }
  })
  it('have blanks of one length and lines to write on, in Word and PDF', async () => {
    const word = textOf(await lessonDocx(students()))
    const pdf = pdfText(await lessonPdf(students(), false)).join('')
    for (const text of [word, pdf]) {
      expect(text).toContain(`so ${BLANK} the world, that he gave his only ${BLANK} Son.`)
      expect(text).toContain('1. Who gave?')
    }
    expect(strFromU8(unzipSync(new Uint8Array(await lessonDocx(students())))['word/document.xml']).match(/w:leader="underscore"/g)).toHaveLength(3)
  })
  it('show the words and answers on the answer sheet', async () => {
    for (const text of [textOf(await lessonDocx(answers())), pdfText(await lessonPdf(answers(), false)).join('')]) {
      for (const s of ['Answer sheet', 'so loved the world', 'SECRETANSWER']) expect(text).toContain(s)
      expect(text).not.toContain('SECRETNOTE')
    }
  })
  it('are saved under names that tell them apart', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'handout-'))
    const askPath = vi.fn(async (name: string) => join(dir, name))
    for (const sheet of ['students', 'answers'] as const) {
      const r = await exportHandout({ lesson: LESSON, sheet, format: 'docx', open: false }, { sources, askPath, openPath: async () => '' })
      const name = `Born again - ${sheet === 'students' ? 'handout' : 'answers'}.docx`
      expect(r).toEqual({ kind: 'saved', fileName: name, openError: null })
      expect(textOf(readFileSync(join(dir, name))).includes('SECRETANSWER')).toBe(sheet === 'answers')
    }
  })
  it('checks what the window asks for; anything but the answer sheet is the students’ page', () => {
    expect(normalizeHandoutRequest({ lesson: { steps: [] } })).toBeNull()
    expect(normalizeHandoutRequest({ lesson: LESSON, sheet: 'other', format: 'pdf', open: false })).toMatchObject({ sheet: 'students', format: 'pdf', open: false })
  })
})
