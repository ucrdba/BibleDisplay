import Database from 'better-sqlite3'
import { strFromU8, unzipSync } from 'fflate'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { BibleDb } from '../../src/main/bibleDb'
import { CARD, cardRows, MARGIN } from '../../src/main/memoryExport/cards'
import { cardsDocx } from '../../src/main/memoryExport/cardsDocx'
import { cardsPdf } from '../../src/main/memoryExport/cardsPdf'
import { exportCards } from '../../src/main/memoryExport/exportCards'
import { UserDb } from '../../src/main/userDb'
import { PAGE } from '../../src/shared/exportLayout'
import type { MemoryVerse } from '../../src/shared/memory'
import { spanLabel } from '../../src/shared/parser'
import type { VerseSpan } from '../../src/shared/types'
import { pdfText } from '../helpers/pdfText'

const bible = BibleDb.open(resolve(__dirname, '../../resources/bible.db'))
afterAll(() => bible.close())
const span = (bookId: number, startChapter: number, startVerse: number, endVerse = startVerse): VerseSpan => ({ bookId, startChapter, startVerse, endChapter: startChapter, endVerse })
const card = (s: VerseSpan) => ({ reference: spanLabel(s), text: bible.getVerses(s).map(v => v.text).join(' ') })
const plain = (s: string) => s.replace(/\s+/g, '')
const wordText = (docx: Buffer) => strFromU8(unzipSync(new Uint8Array(docx))['word/document.xml']).replace(/<[^>]+>/g, '')
const pages = (pdf: Buffer) => pdf.toString('latin1').match(/\/Type \/Page\b/g)!.length
const SHORT = [span(1, 1, 1), span(19, 23, 1), span(19, 119, 11), span(20, 3, 5, 6), span(43, 3, 16), span(45, 5, 8), span(45, 8, 28), span(49, 2, 8, 9)]
const LONG = span(46, 13, 1, 12)

describe('the cards', () => {
  it('are eight to a page, each with its text and reference once', async () => {
    const cards = SHORT.map(card)
    const rows = cardRows(cards)
    expect(rows.map(r => r.length)).toEqual([2, 2, 2, 2])
    const all = plain(cards.map(c => c.text + c.reference).join(''))
    const pdf = await cardsPdf(rows, false)
    expect(pages(pdf)).toBe(1)
    expect(plain(pdfText(pdf).join(''))).toBe(all)
    expect(plain(wordText(await cardsDocx(rows)))).toBe(all)
    expect(pages(await cardsPdf(cardRows([...cards, cards[0]]), false))).toBe(2)
  })
  it('give a long passage the whole width, in its place', async () => {
    const cards = [card(SHORT[0]), card(LONG), card(SHORT[1]), card(SHORT[2])]
    const rows = cardRows(cards)
    expect(rows.map(r => r.map(c => c.wide))).toEqual([[false], [true], [false, false]])
    expect(plain(pdfText(await cardsPdf(rows, false)).join(''))).toBe(plain(cards.map(c => c.text + c.reference).join('')))
  })
  it('keep their size in Word, with no box where there is no card', async () => {
    const xml = strFromU8(unzipSync(new Uint8Array(await cardsDocx(cardRows([card(SHORT[4])]))))['word/document.xml'])
    // Word ignores any other name for an exact height, and spreads the lines out of the card.
    expect(new Set([...xml.matchAll(/lineRule="(\w+)"/g)].map(m => m[1]))).toEqual(new Set(['exact']))
    expect(xml).not.toContain('"single"')
    expect(xml.match(/"dashed"/g)).toHaveLength(5)
  })
  it('hold the longest passages of the Bible: small text is never under 9 points, and no card is taller than a page', () => {
    const verses = [...bible.allVerses()]
    const longest = verses.map((_, i) => verses.slice(i, i + 12)).filter(p => p[0][0] === p.at(-1)![0])
      .map(p => ({ reference: 'x', text: p.map(v => v[3]).join(' ') })).sort((a, b) => b.text.length - a.text.length)[0]
    expect(cardRows([longest])[0][0].height).toBeLessThan(PAGE.height - 2 * MARGIN)
    for (const s of [...SHORT, LONG, span(17, 8, 9)]) {
      const [[c]] = cardRows([card(s)])
      expect(c.size).toBeGreaterThanOrEqual(9)
      if (!c.wide) expect(c.height).toBe(CARD.height)
    }
  })
  it('are saved as a file, or say what is wrong', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cards-'))
    const deps = { askPath: async (name: string) => join(dir, name), openPath: async () => '' }
    for (const format of ['pdf', 'docx'] as const) {
      expect(await exportCards({ verses: SHORT, format, open: false }, bible, deps)).toEqual({ kind: 'saved', fileName: `Memory verses.${format}`, openError: null })
      expect(readFileSync(join(dir, `Memory verses.${format}`)).length).toBeGreaterThan(2000)
    }
    expect(await exportCards({ verses: [span(43, 3, 99)], format: 'pdf', open: false }, bible, deps)).toMatchObject({ kind: 'error' })
  })
})

describe('the list in the database', () => {
  it('is kept, and one that cannot be read is put aside before a new one is written', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'memory-')), 'user.db')
    const list: MemoryVerse[] = [{ ...span(43, 3, 16), stage: 2, due: '2027-01-08' }]
    let db = UserDb.open(path)
    expect(db.getMemory()).toEqual([])
    db.setMemory(list)
    db.close()
    db = UserDb.open(path)
    expect(db.getMemory()).toEqual(list)
    expect(() => db.setMemory([{ bookId: 1 }])).toThrow()
    expect(db.getMemory()).toEqual(list)
    db.close()
    const raw = new Database(path)
    raw.prepare("UPDATE settings SET value = '[{broken' WHERE key = 'memoryVerses'").run()
    raw.close()
    db = UserDb.open(path)
    expect(db.getMemory()).toEqual([])
    db.setMemory(list)
    db.close()
    const after = new Database(path, { readonly: true })
    expect(after.prepare("SELECT value FROM settings WHERE key = 'memoryVerses.damaged'").get()).toEqual({ value: '[{broken' })
    after.close()
  })
})
