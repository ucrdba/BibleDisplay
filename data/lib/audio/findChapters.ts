import { chapterKey, NOT_RECORDED, parseChapterKey } from '../../../src/shared/audio'
import type { LibrivoxFile, TimingPart } from '../../../src/shared/audioTimings'
import { bookById } from '../../../src/shared/books'

export interface Word {
  word: string
  start: number
  end: number
}

export interface Transcript {
  duration: number
  words: Word[]
  /** Quiet stretches, [start, end] in seconds; written by find-words.py, missing from older transcripts. */
  pauses?: [number, number][]
}

/** Playback starts this long before the announcement, so its first sound is not clipped. */
export const LEAD = 0.3
const ANNOUNCE = new Set(['chapter', 'psalm', 'psalms'])
/** How far into a file the LibriVox notice can reach, and how near the end "End of section" is looked for. */
const EDGE = 60

const ONES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
  twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
}
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }

/** A number written as digits or words starting at tokens[i], and how many tokens it used. */
export function numberAt(tokens: string[], i: number): { value: number; length: number } | null {
  const t = tokens[i]
  if (t === undefined) return null
  if (/^\d+$/.test(t)) return { value: Number(t), length: 1 }
  let j = i
  let value = 0
  let seen = false
  if (ONES[tokens[j]] !== undefined && tokens[j + 1] === 'hundred') {
    value = ONES[tokens[j]] * 100
    j += 2
    seen = true
    if (tokens[j] === 'and') j++
  }
  if (TENS[tokens[j]] !== undefined) {
    value += TENS[tokens[j]]
    j++
    seen = true
    const one = ONES[tokens[j]]
    if (one !== undefined && one > 0 && one < 10) {
      value += one
      j++
    }
  } else if (ONES[tokens[j]] !== undefined) {
    value += ONES[tokens[j]]
    j++
    seen = true
  }
  if (!seen) return null
  // "one hundred and" with nothing after: do not count the "and".
  if (tokens[j - 1] === 'and') j--
  return { value, length: j - i }
}

const ROMAN: [number, string][] = [[100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]

function toRoman(n: number): string {
  let out = ''
  for (const [value, letters] of ROMAN) for (; n >= value; n -= value) out += letters
  return out
}

/** A Roman numeral in lower case ("xxix" is 29), as Whisper sometimes writes "CHAPTER IX."; null when it is not one. */
export function romanValue(t: string): number | null {
  if (!/^[ivxlc]+$/.test(t)) return null
  const digit: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100 }
  let value = 0
  for (let k = 0; k < t.length; k++) {
    const here = digit[t[k]]
    value += here < (digit[t[k + 1]] ?? 0) ? -here : here
  }
  return toRoman(value) === t ? value : null
}

/** Whether the number at tokens[i] can be `n`; also tries it without a trailing ones-word, as in "twenty. One day". */
function numberIs(tokens: string[], i: number, n: number): boolean {
  if (tokens[i] !== undefined && romanValue(tokens[i]) === n) return true
  const full = numberAt(tokens, i)
  if (!full) return false
  if (full.value === n) return true
  if (full.length < 2) return false
  const shorter = numberAt(tokens.slice(0, i + full.length - 1), i)
  return shorter?.value === n
}

interface Token {
  text: string
  /** Index into the transcript's words. */
  word: number
}

const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Lower-case tokens with punctuation removed; "twenty-five" becomes two tokens. */
function tokenize(words: Word[]): Token[] {
  return words.flatMap((w, word) =>
    w.word.split(/[-\s]+/).map(clean).filter(Boolean).map(text => ({ text, word })),
  )
}

const round1 = (n: number) => Math.round(n * 10) / 10

/**
 * Just after the LibriVox notice ("… please visit librivox.org"). Whisper usually leaves the notice out, so
 * when there is none this is just before the first word.
 */
function afterNotice(t: Transcript, toks: Token[]): number {
  let last = -1
  for (const tok of toks) {
    if (t.words[tok.word].start > EDGE) break
    if (tok.text.includes('librivox')) last = tok.word
  }
  if (last >= 0) return t.words[last].end + 0.2
  return t.words.length > 0 ? Math.max(0, t.words[0].start - LEAD) : 0
}

/** A number as Whisper writes a heading's: digits or capital Roman numerals, perhaps with a full stop. */
const NUMBER_WORD = /^(\d+|[IVXLC]+)([.:]?)$/

/**
 * A heading Whisper wrote without "Chapter" or "Psalm": the number alone starting the file or a sentence ("…God of
 * Jacob. 82. God standeth"). It needs its full stop unless `loose` ("years. 16 Then went Samson"), which is only
 * trusted when the chapter's opening follows. Roman numerals count only in capitals ("XXIX."); the pronoun "I" can
 * still be a candidate for chapter 1 when `loose` (a sentence-initial "I"), and is accepted only when chapter 1's
 * opening follows it.
 */
function bareHeadingIs(t: Transcript, word: number, n: number, loose: boolean): boolean {
  const m = NUMBER_WORD.exec(t.words[word].word)
  if (!m || (!loose && !m[2])) return false
  if (word > 0 && !/[.?!:;]["')]*$/.test(t.words[word - 1].word)) return false
  return /^\d+$/.test(m[1]) ? Number(m[1]) === n : romanValue(m[1].toLowerCase()) === n
}

/** How many words of a chapter's opening are compared with the transcript. */
const OPENING = 16
/** How far after a heading its chapter's opening may start: a psalm's title ("A Psalm of David…") comes first. */
const TITLE_ROOM = 30
/** No chapter is shorter than this many words, so the next one's opening words are not looked for sooner. */
const SHORTEST = 12

/** The first words of a chapter's text, as tokens like the transcript's. */
export function openingTokens(text: string): string[] {
  return text.split(/[-\s]+/).map(clean).filter(Boolean).slice(0, OPENING)
}

/** Whisper spells names its own way ("Amrafel" for Amraphel), so a letter or two may differ in longer words. */
function similar(a: string, b: string): boolean {
  if (a === b) return true
  const longest = Math.max(a.length, b.length)
  if (Math.min(a.length, b.length) < 4) return false
  const allowed = longest >= 7 ? 2 : 1
  if (Math.abs(a.length - b.length) > allowed) return false
  let row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length] <= allowed
}

/** How many words of the opening, in order, the transcript has between tokens from and to. */
function openingMatches(texts: string[], from: number, to: number, opening: string[]): number {
  const window = texts.slice(from, to)
  let row = new Array<number>(window.length + 1).fill(0)
  for (const want of opening) {
    const next = [0]
    for (let j = 1; j <= window.length; j++) next[j] = similar(want, window[j - 1]) ? row[j - 1] + 1 : Math.max(row[j], next[j - 1])
    row = next
  }
  return row[window.length]
}

/**
 * Whether the chapter's opening words start at token i: its first word must match, and 80% of them in order
 * (Whisper may add, drop or misspell a word). Openings shared by several chapters ("And the LORD spake unto Moses,
 * saying") differ within the sixteen words compared.
 */
function openingAt(texts: string[], i: number, opening: string[]): boolean {
  if (opening.length === 0 || !similar(texts[i], opening[0])) return false
  return openingMatches(texts, i, i + opening.length + 3, opening) >= Math.ceil(opening.length * 0.8)
}

/** Just before "End of section …" near the end of the file; the file's end when it is not found. */
function beforeEnd(t: Transcript, toks: Token[]): number {
  for (let i = toks.length - 3; i >= 0; i--) {
    const start = t.words[toks[i].word].start
    if (start < t.duration - EDGE) break
    if (toks[i].text === 'end' && toks[i + 1].text === 'of' && toks[i + 2].text === 'section') return Math.max(0, start - 0.2)
  }
  return t.duration
}

/**
 * Where each chapter in a LibriVox file starts and ends. `continued`: the file's first chapter began in the
 * previous file, so it has no announcement and starts after the LibriVox notice. A chapter starts at its heading
 * ("Chapter 14", "Psalm 82", "CHAPTER IX.", or the number alone starting a sentence); when Whisper left the
 * heading out, at the pause before its opening words, which `opening` gives (the start of the chapter's text).
 */
export function findChapterParts(
  t: Transcript,
  file: LibrivoxFile,
  continued: boolean,
  opening: (key: string) => string | undefined = () => undefined,
): { parts: Record<string, TimingPart>; problems: string[] } {
  const toks = tokenize(t.words)
  const texts = toks.map(x => x.text)
  const starts: { key: string; at: number }[] = []
  const problems: string[] = []
  let cursor = 0
  /** Where chapter `previous` was found: the next chapter's opening is not looked for in its first few words. */
  let previous = -SHORTEST
  const firstOfWord = (i: number) => i === 0 || toks[i - 1].word !== toks[i].word
  const isHeading = (i: number, n: number, loose: boolean): boolean =>
    (ANNOUNCE.has(texts[i]) && numberIs(texts, i + 1, n)) || (firstOfWord(i) && bareHeadingIs(t, toks[i].word, n, loose))
  /** The first heading for chapter n from token `from` on ("Chapter 14", "Psalm 82", "CHAPTER IX.", "82."); -1 if none. */
  const headingFrom = (n: number, from: number, loose = false): number => {
    for (let i = from; i < toks.length; i++) if (isHeading(i, n, loose)) return i
    return -1
  }
  /**
   * How many tokens after a heading at i its opening words start (after its number, and a psalm's title); -1 if not
   * soon. With the heading for evidence, 70% of the opening will do, and the first word may be wrong ("Yea, have
   * heard" for "We have heard").
   */
  const openingAfter = (i: number, words: string[]): number => {
    if (words.length === 0) return -1
    const enough = Math.ceil(words.length * 0.7)
    for (let j = i + 1; j <= i + TITLE_ROOM && j < toks.length; j++) {
      if (openingMatches(texts, j, j + words.length + 3, words) >= enough) return j - i
    }
    return -1
  }
  /**
   * A heading for chapter n that its opening words follow, as Whisper sometimes makes one up mid-chapter; of
   * several, the one the opening follows soonest. -1 if none.
   */
  const confirmedHeading = (n: number, from: number, words: string[]): number => {
    let found = -1
    let nearest = Infinity
    for (let i = headingFrom(n, from, true); i >= 0; i = headingFrom(n, i + 1, true)) {
      const d = openingAfter(i, words)
      if (d >= 0 && d < nearest) {
        found = i
        nearest = d
      }
    }
    return found
  }
  /** The next chapter of the book that the recording has after `chapter`; null when there is none. */
  const nextRecorded = (bookId: number, chapter: number): number | null => {
    for (let c = chapter + 1; c <= bookById(bookId).chapters; c++) if (!NOT_RECORDED.includes(chapterKey({ bookId, chapter: c }))) return c
    return null
  }
  const openingOf = (bookId: number, chapter: number): string[] =>
    chapter > bookById(bookId).chapters ? [] : openingTokens(opening(chapterKey({ bookId, chapter })) ?? '')
  /** When a chapter is found by its opening words: at the heading Whisper wrote with a wrong number ("41. Judge me"),
   * or else just after the word before, as the heading was read in the pause between. */
  const startBefore = (w: number): number => {
    if (w > 0 && NUMBER_WORD.test(t.words[w - 1].word)) {
      const h = w > 1 && ANNOUNCE.has(clean(t.words[w - 2].word)) ? w - 2 : w - 1
      return Math.max(0, t.words[h].start - LEAD)
    }
    const before = w > 0 ? t.words[w - 1].end + 0.1 : 0
    return Math.max(before, t.words[w].start - 3)
  }
  file.chapters.forEach((key, n) => {
    if (n === 0 && continued) {
      starts.push({ key, at: afterNotice(t, toks) })
      return
    }
    const ref = parseChapterKey(key)
    if (!ref) {
      problems.push(`${key}: not a chapter`)
      return
    }
    const words = openingOf(ref.bookId, ref.chapter)
    let found = confirmedHeading(ref.chapter, cursor, words)
    let at = found < 0 ? 0 : Math.max(0, t.words[toks[found].word].start - LEAD)
    if (found < 0) {
      // Whisper left the heading out: look for the chapter's opening words, but only before the next chapter's
      // heading, as chapters often open alike ("And the LORD spake unto Moses, saying"). The next chapter is the next one
      // in the file: a chapter the recording leaves out (2 Chronicles 4) is not there to be looked for.
      const after = file.chapters[n + 1] === undefined ? null : parseChapterKey(file.chapters[n + 1])
      const next = after ? confirmedHeading(after.chapter, cursor, openingOf(after.bookId, after.chapter)) : -1
      const nextHeading = next >= 0 || !after ? next : headingFrom(after.chapter, cursor)
      const limit = nextHeading < 0 ? toks.length : nextHeading
      for (let i = Math.max(cursor, previous + SHORTEST); i < limit && found < 0; i++) {
        if (firstOfWord(i) && openingAt(texts, i, words)) {
          found = i
          at = startBefore(toks[i].word)
        }
      }
    }
    const first = headingFrom(ref.chapter, cursor)
    if (found < 0 && first >= 0) {
      // Neither the opening after a heading nor on its own: Whisper garbled it, so trust the first heading.
      found = first
      at = Math.max(0, t.words[toks[first].word].start - LEAD)
    }
    if (found < 0) {
      problems.push(`${key}: announcement not found in ${file.name}`)
      return
    }
    starts.push({ key, at })
    cursor = found + 1
    previous = found
  })
  let end = beforeEnd(t, toks)
  // A file sometimes goes on to read the next file's first chapter too (1 Samuel 26 is read twice): the last chapter
  // ends where that chapter's heading is.
  const last = parseChapterKey(file.chapters.at(-1) ?? '')
  const afterLast = last ? nextRecorded(last.bookId, last.chapter) : null
  if (last && afterLast !== null && starts.length > 0) {
    const extra = confirmedHeading(afterLast, cursor, openingOf(last.bookId, afterLast))
    if (extra >= 0) end = Math.min(end, Math.max(0, t.words[toks[extra].word].start - LEAD))
  }
  const parts: Record<string, TimingPart> = {}
  starts.forEach((s, i) => {
    parts[s.key] = { file: file.name, start: round1(s.at), end: round1(i + 1 < starts.length ? starts[i + 1].at : end) }
  })
  return { parts, problems }
}
