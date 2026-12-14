import { bookById } from './books'
import type { ExportSize } from './exportSelection'
import type { BibleVerse, StrongsSpan } from './types'

// Page layout for PDF export. Everything is in points (1/72 inch) from the top left corner of the page, and
// knows nothing about PDF files: the caller supplies measure() and draws the pages.

export type FontName = 'roman' | 'bold'
export type Measure = (text: string, font: FontName, size: number) => number

export interface LayoutSection {
  /** A book starts a new page and has chapter headings; a passage has its label as its only heading. */
  kind: 'book' | 'passage'
  title: string
  bookId: number
  verses: BibleVerse[]
}

export interface TextRun {
  x: number
  /** The text's baseline. */
  y: number
  text: string
  font: FontName
  size: number
  color: string
}

export interface PageBookmark {
  title: string
  /** 0 for a book or passage, 1 for a chapter inside the book before it. */
  level: 0 | 1
  /** The top of the heading it points to. */
  y: number
}

export interface LaidOutPage {
  number: number
  heading: string
  runs: TextRun[]
  bookmarks: PageBookmark[]
  /** Verses finished by the end of this page, counting from the start of the export. */
  versesDone: number
}

export interface PageStyle {
  columns: number
  verse: number
  linePitch: number
  verseNumber: number
  strongs: number
  heading: number
  title: number
  pageText: number
}

export const PAGE = { width: 612, height: 792, margin: 54, gutter: 18 } as const

export const PAGE_STYLES: Record<ExportSize, PageStyle> = {
  standard: { columns: 2, verse: 9.5, linePitch: 11.5, verseNumber: 7.5, strongs: 6, heading: 12, title: 20, pageText: 9 },
  large: { columns: 1, verse: 18, linePitch: 25, verseNumber: 18, strongs: 12, heading: 24, title: 32, pageText: 14 },
}

export const BLACK = '#000000'
export const RED = '#c00000'
export const GRAY = '#555555'

interface Piece {
  text: string
  font: FontName
  size: number
  color: string
  /** How far above the baseline the text sits. */
  rise: number
}

/** Pieces with no space between them; a line never breaks inside one. */
type Word = Piece[]

interface PageRef {
  bookId: number
  chapter: number
}

/** When neighboring words share a Strong's number, keeps only the last of them. */
export function printedStrongs(text: string, spans: StrongsSpan[]): StrongsSpan[] {
  return spans.filter((s, i) => {
    const next = spans[i + 1]
    return !(next && next.id === s.id && /^\s*$/.test(text.slice(s.end, next.start)))
  })
}

function verseWords(v: BibleVerse, number: string, style: PageStyle, strongs: boolean): Word[] {
  const plain = { font: 'roman', size: style.verse, rise: 0 } as const
  const tags = strongs ? printedStrongs(v.text, v.strongs ?? []) : []
  const words: Word[] = [[{ text: number, font: 'bold', size: style.verseNumber, color: BLACK, rise: 0 }]]
  for (const m of v.text.matchAll(/\S+/g)) {
    const start = m.index
    const end = start + m[0].length
    const cuts = new Set([start, end])
    for (const s of [...v.redLetter, ...tags]) {
      if (s.start > start && s.start < end) cuts.add(s.start)
      if (s.end > start && s.end < end) cuts.add(s.end)
    }
    const at = [...cuts].sort((a, b) => a - b)
    const word: Word = []
    for (let i = 0; i + 1 < at.length; i++) {
      const red = v.redLetter.some(r => r.start <= at[i] && r.end >= at[i + 1])
      word.push({ ...plain, text: v.text.slice(at[i], at[i + 1]), color: red ? RED : BLACK })
      for (const t of tags) {
        if (t.end === at[i + 1]) {
          word.push({ text: t.id, font: 'roman', size: style.strongs, color: GRAY, rise: style.verse * 0.3 })
        }
      }
    }
    words.push(word)
  }
  return words
}

const sameLook = (a: Piece, b: Piece) =>
  a.font === b.font && a.size === b.size && a.color === b.color && a.rise === b.rise

/** Joins a line's words, with spaces between them, into as few pieces as possible. */
function joinLine(words: Word[], space: Omit<Piece, 'text' | 'color'>): Piece[] {
  const out: Piece[] = []
  const add = (p: Piece) => {
    const last = out[out.length - 1]
    if (last && sameLook(last, p)) last.text += p.text
    else out.push({ ...p })
  }
  words.forEach((word, i) => {
    // The space takes the next word's color so a run of red words stays in one piece.
    if (i > 0) add({ ...space, text: ' ', color: word[0].color })
    word.forEach(add)
  })
  return out
}

function pageHeading(first: PageRef, last: PageRef): string {
  const name = (r: PageRef) => bookById(r.bookId).name.toUpperCase()
  if (first.bookId !== last.bookId) return `${name(first)} ${first.chapter} – ${name(last)} ${last.chapter}`
  if (first.chapter !== last.chapter) return `${name(first)} ${first.chapter}–${last.chapter}`
  return `${name(first)} ${first.chapter}`
}

/** Lays sections out page by page. Sections may be read lazily: only the current one is held. */
export function* layoutPages(
  sections: Iterable<LayoutSection>,
  size: ExportSize,
  strongs: boolean,
  measure: Measure,
): Generator<LaidOutPage> {
  const style = PAGE_STYLES[size]
  const { margin, gutter } = PAGE
  const bodyWidth = PAGE.width - 2 * margin
  const bottom = PAGE.height - margin
  const columnWidth = (bodyWidth - gutter * (style.columns - 1)) / style.columns
  const space = { font: 'roman', size: style.verse, rise: 0 } as const
  const spaceWidth = measure(' ', 'roman', style.verse)
  const headingPitch = style.heading * 1.25
  const headingGap = style.heading * 0.35

  let pageNumber = 0
  let versesDone = 0
  let runs: TextRun[] = []
  let bookmarks: PageBookmark[] = []
  let first: PageRef | null = null
  let last: PageRef | null = null
  let column = 0
  let columnTop: number = margin
  let y: number = margin

  const finishPage = (): LaidOutPage => {
    const heading = first && last ? pageHeading(first, last) : ''
    const page = { number: ++pageNumber, heading, runs, bookmarks, versesDone }
    runs = []
    bookmarks = []
    first = last = null
    column = 0
    columnTop = y = margin
    return page
  }

  /** Moves to the next column, or finishes the page, when fewer than `height` points are left. */
  function* ensure(height: number): Generator<LaidOutPage> {
    if (y + height <= bottom + 0.01) return
    if (column + 1 < style.columns) {
      column++
      y = columnTop
    } else {
      yield finishPage()
    }
  }

  const columnX = () => margin + column * (columnWidth + gutter)

  const addCentered = (text: string, textSize: number, baseline: number, x: number, width: number) =>
    runs.push({
      x: x + (width - measure(text, 'bold', textSize)) / 2,
      y: baseline,
      text,
      font: 'bold',
      size: textSize,
      color: BLACK,
    })

  /** A heading in the column, kept with the first line of the verse after it. */
  function* addHeading(text: string, level: 0 | 1): Generator<LaidOutPage> {
    const before = y > columnTop ? headingGap * 2 : 0
    yield* ensure(before + headingPitch + headingGap + style.linePitch)
    if (y > columnTop) y += before
    bookmarks.push({ title: text, level, y })
    addCentered(text, style.heading, y + style.heading, columnX(), columnWidth)
    y += headingPitch + headingGap
  }

  function* addVerse(v: BibleVerse, number: string): Generator<LaidOutPage> {
    const words = verseWords(v, number, style, strongs)
    let i = 0
    while (i < words.length) {
      const line: Word[] = []
      let width = 0
      while (i < words.length) {
        const w = words[i].reduce((sum, p) => sum + measure(p.text, p.font, p.size), 0)
        const next = line.length === 0 ? w : width + spaceWidth + w
        if (line.length > 0 && next > columnWidth) break
        line.push(words[i++])
        width = next
      }
      yield* ensure(style.linePitch)
      let x = columnX()
      for (const p of joinLine(line, space)) {
        runs.push({ x, y: y + style.verse - p.rise, text: p.text, font: p.font, size: p.size, color: p.color })
        x += measure(p.text, p.font, p.size)
      }
      y += style.linePitch
      last = { bookId: v.bookId, chapter: v.chapter }
      first ??= last
    }
    versesDone++
  }

  for (const section of sections) {
    if (section.kind === 'book') {
      if (runs.length > 0) yield finishPage()
      bookmarks.push({ title: section.title, level: 0, y })
      addCentered(section.title, style.title, y + style.title, margin, bodyWidth)
      columnTop = y = y + style.title * 1.6
    } else {
      yield* addHeading(section.title, 0)
    }
    let chapter = section.kind === 'book' ? 0 : section.verses[0]?.chapter
    for (const v of section.verses) {
      let number = `${v.verse}`
      if (v.chapter !== chapter) {
        chapter = v.chapter
        if (section.kind === 'book') {
          const title = `${section.title === 'Psalms' ? 'Psalm' : 'Chapter'} ${chapter}`
          yield* addHeading(title, 1)
        } else {
          number = `${chapter}:${v.verse}`
        }
      }
      yield* addVerse(v, number)
    }
  }
  if (runs.length > 0) yield finishPage()
}
