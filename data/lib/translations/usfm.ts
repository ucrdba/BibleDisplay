import type { Span } from '../../../src/shared/types'

export interface UsfmVerse {
  chapter: number
  verse: number
  text: string
  /** The words of Jesus. */
  redLetter: Span[]
}

/** Lines that are not Bible text: headings, titles (also of Psalms), the Hebrew letters of Psalm 119, speakers and what describes the book. */
const NOT_TEXT = /^\\(?:id|ide|usfm|sts|rem|h\d?|toca?\d|mt[er]?\d?|imt\d?|is\d?|ip[ir]?|im|iot|io\d?|ie|ms\d?|mr|s\d?|sr|r|d|sp|sd\d?|cl|cp|cd|qa|qc|restore)(?=\s|$)/
/** With the space before one that has punctuation after it. */
const NOTES = /\s+\\(f|fe|x|fig)\s[\s\S]*?\\\1\*(?=[,.;:!?])|\\(f|fe|x|fig)\s[\s\S]*?\\\2\*/g
/** \w word|strong="H1"\w*: only the word. */
const ATTRIBUTES = /\|[^\\|]*(?=\\\+?w\*)/g
const MARKER = /\\(\+?)([a-z]+\d*)(\*?) ?/g
/** Markers for a few letters inside a line. The others start a new line or paragraph. */
const INLINE = new Set(['w', 'wj', 'nd', 'add', 'qs', 'tl', 'it', 'bd', 'bdit', 'em', 'sc', 'no', 'bk', 'k', 'pn', 'qt', 'sls', 'sig', 'ord', 'sup'])

/** The words of a verse without markup, and which of them are marked as Jesus'. */
function plain(raw: string): Pick<UsfmVerse, 'text' | 'redLetter'> {
  const source = raw.replace(NOTES, '').replace(ATTRIBUTES, '')
  let text = ''
  let redFrom: number | null = null
  const redLetter: Span[] = []
  const add = (s: string) => {
    for (const ch of s) {
      if (!/\s/.test(ch)) text += ch
      else if (text !== '' && !text.endsWith(' ')) text += ' '
    }
  }
  const endRed = () => {
    if (redFrom === null) return
    let start = redFrom
    while (text[start] === ' ') start++
    const end = text.trimEnd().length
    if (end > start) redLetter.push({ start, end })
    redFrom = null
  }
  let at = 0
  for (const m of source.matchAll(MARKER)) {
    add(source.slice(at, m.index))
    at = m.index + m[0].length
    const [, , name, close] = m
    // The space after a closing marker is part of the text.
    if (close) add(m[0].endsWith(' ') ? ' ' : '')
    else if (!INLINE.has(name)) add(' ')
    if (name === 'wj') {
      if (close) endRed()
      else redFrom ??= text.length
    }
  }
  add(source.slice(at))
  endRed()
  return { text: text.trimEnd(), redLetter }
}

/** The verses of one USFM book. A verse with only a footnote has no text. */
export function parseVerses(usfm: string): UsfmVerse[] {
  const out: { chapter: number; verse: number; raw: string }[] = []
  let chapter = 0
  let inVerse = false
  for (const line of usfm.replace(/^\ufeff/, '').split(/\r?\n/)) {
    if (NOT_TEXT.test(line)) continue
    for (const piece of line.split(/(?=\\[cv]\s+\d)/)) {
      const c = /^\\c\s+(\d+)/.exec(piece)
      const v = /^\\v\s+(\d+)(\S*)\s?([\s\S]*)$/.exec(piece)
      if (c) {
        chapter = Number(c[1])
        inVerse = false
      } else if (v) {
        if (v[2] !== '') throw new Error(`Chapter ${chapter} has a verse numbered ${v[1]}${v[2]}`)
        out.push({ chapter, verse: Number(v[1]), raw: v[3] })
        inVerse = true
      } else if (inVerse) out[out.length - 1].raw += `\n${piece}`
    }
  }
  return out.map(({ raw, ...at }) => ({ ...at, ...plain(raw) }))
}
