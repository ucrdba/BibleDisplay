import { describe, expect, it } from 'vitest'
import {
  BLACK,
  GRAY,
  layoutPages,
  PAGE,
  PAGE_STYLES,
  printedStrongs,
  RED,
  type LaidOutPage,
  type LayoutSection,
  type Measure,
} from '../../src/shared/exportLayout'
import type { ExportSize } from '../../src/shared/exportSelection'
import type { BibleVerse } from '../../src/shared/types'

// Every character is half as wide as its type size.
const measure: Measure = (text, _font, size) => (text.length * size) / 2

const verse = (chapter: number, n: number, text: string, rest: Partial<BibleVerse> = {}): BibleVerse => ({
  bookId: 43,
  chapter,
  verse: n,
  text,
  redLetter: [],
  ...rest,
})
const WORDS = 'and it came to pass in those days that he went out '
const many = (chapter: number, count: number) =>
  Array.from({ length: count }, (_, i) => verse(chapter, i + 1, WORDS.repeat(4).trim()))
const book = (verses: BibleVerse[], title = 'John', bookId = 43): LayoutSection => ({ kind: 'book', title, bookId, verses })
const passage = (title: string, verses: BibleVerse[]): LayoutSection => ({
  kind: 'passage',
  title,
  bookId: verses[0].bookId,
  verses,
})
const lay = (sections: LayoutSection[], size: ExportSize = 'standard', strongs = false): LaidOutPage[] => [
  ...layoutPages(sections, size, strongs, measure),
]

/** The page's lines of verse text, in reading order. */
function lines(page: LaidOutPage, size: ExportSize = 'standard') {
  const { heading, title } = PAGE_STYLES[size]
  const out: { x: number; endX: number; y: number; text: string }[] = []
  for (const r of page.runs) {
    if (r.size === heading || r.size === title) continue
    const endX = r.x + measure(r.text, r.font, r.size)
    const prev = out[out.length - 1]
    if (prev && Math.abs(prev.endX - r.x) < 0.01) {
      prev.text += r.text
      prev.endX = endX
    } else {
      out.push({ x: r.x, endX, y: r.y, text: r.text })
    }
  }
  return out
}
const runOf = (page: LaidOutPage, text: string) => page.runs.find(r => r.text === text)

describe('layoutPages', () => {
  it.each(['standard', 'large'] as const)('prints every word once, in order, inside the margins (%s)', size => {
    const verses = [...many(1, 40), ...many(2, 40)]
    const pages = lay([book(verses)], size)
    const printed = pages.flatMap(p => lines(p, size)).map(l => l.text).join(' ')
    expect(printed).toBe(verses.map(v => `${v.verse} ${v.text}`).join(' '))
    for (const r of pages.flatMap(p => p.runs)) {
      expect(r.x).toBeGreaterThanOrEqual(PAGE.margin)
      expect(r.x + measure(r.text, r.font, r.size)).toBeLessThanOrEqual(PAGE.width - PAGE.margin + 0.01)
      expect(r.y).toBeLessThanOrEqual(PAGE.height - PAGE.margin)
    }
    expect(pages.map(p => p.number)).toEqual(pages.map((_, i) => i + 1))
    expect(pages[pages.length - 1].versesDone).toBe(80)
  })

  it('fills the left column, then the right, then a new page', () => {
    const pages = lay([book(many(1, 60))])
    expect([...new Set(lines(pages[0]).map(l => l.x))]).toEqual([54, 54 + 243 + 18])
    expect(pages.length).toBeGreaterThan(1)
    const large = lay([book(many(1, 10))], 'large').flatMap(p => lines(p, 'large'))
    expect(large.every(l => l.x === 54)).toBe(true)
  })

  it('starts each book on a new page under its title', () => {
    const acts = book([verse(1, 1, 'The former', { bookId: 44 })], 'Acts', 44)
    const pages = lay([book([verse(1, 1, 'In the beginning')]), acts])
    expect(pages.map(p => p.heading)).toEqual(['JOHN 1', 'ACTS 1'])
    expect(runOf(pages[1], 'Acts')?.size).toBe(20)
    expect(runOf(pages[1], 'Chapter 1')?.size).toBe(12)
  })

  it('calls chapters of Psalms "Psalm"', () => {
    const page = lay([book([verse(23, 1, 'The LORD is my shepherd', { bookId: 19 })], 'Psalms', 19)])[0]
    expect(runOf(page, 'Psalm 23')).toBeDefined()
    expect(page.heading).toBe('PSALMS 23')
  })

  it('names the chapters on the page, or the first and last book', () => {
    const j3 = passage('John 3:16', [verse(3, 16, 'For God')])
    const j5 = passage('John 5:1', [verse(5, 1, 'After this')])
    const r8 = passage('Romans 8:1', [verse(8, 1, 'There is', { bookId: 45 })])
    expect(lay([j3])[0].heading).toBe('JOHN 3')
    expect(lay([j3, j5])[0].heading).toBe('JOHN 3–5')
    expect(lay([j3, r8])[0].heading).toBe('JOHN 3 – ROMANS 8')
    expect(lay([r8, j3])[0].heading).toBe('ROMANS 8 – JOHN 3')
  })

  it('runs passages on without a page break and numbers later chapters in full', () => {
    const pages = lay([
      passage('John 3:36-4:2', [verse(3, 36, 'He that'), verse(4, 1, 'When'), verse(4, 2, 'Though')]),
      passage('John 1:1', [verse(1, 1, 'In the')]),
    ])
    expect(pages).toHaveLength(1)
    expect(lines(pages[0]).map(l => l.text)).toEqual(['36 He that', '4:1 When', '2 Though', '1 In the'])
    expect(runOf(pages[0], 'John 1:1')).toBeDefined()
  })

  it('never leaves a heading at the bottom of a column', () => {
    for (let n = 1; n <= 120; n++) {
      const short = Array.from({ length: n }, (_, i) => verse(1, i + 1, 'x'))
      const page = lay([book([...short, verse(2, 1, 'next')])]).find(p => runOf(p, 'Chapter 2'))!
      const below = runOf(page, ' next')
      expect(below).toBeDefined()
      expect(below!.y).toBeGreaterThan(runOf(page, 'Chapter 2')!.y)
    }
  })

  it('bookmarks books with their chapters, and passages, on the page where they start', () => {
    const pages = lay([book([...many(1, 60), ...many(2, 1)])])
    expect(pages[0].bookmarks).toEqual([
      { title: 'John', level: 0, y: 54 },
      { title: 'Chapter 1', level: 1, y: 86 },
    ])
    const second = pages.find(p => runOf(p, 'Chapter 2'))!
    expect(second.bookmarks.map(b => b.title)).toEqual(['Chapter 2'])
    expect(second.bookmarks[0].y).toBeLessThan(runOf(second, 'Chapter 2')!.y)
    expect(lay([passage('John 3:16', [verse(3, 16, 'For')])])[0].bookmarks).toEqual([
      { title: 'John 3:16', level: 0, y: 54 },
    ])
  })

  it("prints Jesus' words in red, also across line breaks", () => {
    const text = `he said, ${WORDS.repeat(3).trim()}`
    const page = lay([passage('John 1:1', [verse(1, 1, text, { redLetter: [{ start: 9, end: text.length }] })])])[0]
    const red = page.runs.filter(r => r.color === RED)
    expect(new Set(red.map(r => r.y)).size).toBeGreaterThan(1)
    expect(red.map(r => r.text.trim()).join(' ')).toBe(text.slice(9))
    expect(runOf(page, ' he said,')?.color).toBe(BLACK)
  })

  it('reads sections only as they are needed', () => {
    let read = 0
    function* sections() {
      while (read < 5) {
        read++
        yield book(many(1, 60))
      }
    }
    layoutPages(sections(), 'standard', false, measure).next()
    expect(read).toBe(1)
  })
})

describe("Strong's numbers", () => {
  const text = 'God so loved the world, that'
  const strongs = [
    { start: 0, end: 3, id: 'G2316' },
    { start: 13, end: 16, id: 'G2889' },
    { start: 17, end: 22, id: 'G2889' },
  ]

  it('keeps only the last of neighboring words that share a number', () => {
    expect(printedStrongs(text, strongs).map(s => s.end)).toEqual([3, 22])
    const apart = [
      { start: 0, end: 3, id: 'H776' },
      { start: 5, end: 8, id: 'H776' },
    ]
    expect(printedStrongs('one, two', apart)).toHaveLength(2)
  })

  it('prints them raised and gray after the word and before its punctuation', () => {
    const section = passage('John 3:16', [verse(3, 16, text, { strongs, redLetter: [{ start: 0, end: text.length }] })])
    const page = lay([section], 'standard', true)[0]
    expect(lines(page).map(l => l.text)).toEqual(['16 GodG2316 so loved the worldG2889, that'])
    const tag = runOf(page, 'G2889')!
    expect([tag.color, tag.size]).toEqual([GRAY, 6])
    expect(tag.y).toBeLessThan(page.runs.find(r => r.text.startsWith(' so'))!.y)
    expect(lines(lay([section])[0]).map(l => l.text)).toEqual([`16 ${text}`])
  })

  it('never splits a number from its word', () => {
    const long = WORDS.repeat(6).trim()
    const tags = [...long.matchAll(/\w+/g)].map((m, i) => ({ start: m.index, end: m.index + m[0].length, id: `H${100 + i}` }))
    const page = lay([passage('John 1:1', [verse(1, 1, long, { strongs: tags })])], 'standard', true)[0]
    const all = lines(page).map(l => l.text)
    expect(all.length).toBeGreaterThan(3)
    for (const line of all) {
      expect(line).toMatch(/[a-z]H\d+$/)
      expect(line).not.toMatch(/^H\d/)
    }
  })
})
