import { parseChapterKey } from '../../../src/shared/audio'
import type { LibrivoxFile, TimingPart } from '../../../src/shared/audioTimings'

export interface Word {
  word: string
  start: number
  end: number
}

export interface Transcript {
  duration: number
  words: Word[]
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

/**
 * A heading Whisper wrote without "Chapter" or "Psalm": the number alone, with its full stop, starting the file
 * or a sentence ("…God of Jacob. 82. God standeth"). Roman numerals count only in capitals ("XXIX."), so the
 * pronoun "I" is never taken for one.
 */
function bareHeadingIs(t: Transcript, word: number, n: number): boolean {
  const w = t.words[word].word
  const m = /^(\d+|[IVXLC]+)[.:]$/.exec(w)
  if (!m) return false
  if (word > 0 && !/[.?!:;]["')]*$/.test(t.words[word - 1].word)) return false
  return /^\d+$/.test(m[1]) ? Number(m[1]) === n : romanValue(m[1].toLowerCase()) === n
}

/** How many words of a chapter's opening are compared with the transcript. */
const OPENING = 10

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

/**
 * Whether the chapter's opening words start at token i: its first word must match, and most of the rest in
 * order (Whisper may add, drop or misspell a word). Openings shared by several chapters ("And the LORD spake unto
 * Moses, saying") differ within the ten words compared.
 */
function openingAt(texts: string[], i: number, opening: string[]): boolean {
  if (opening.length === 0 || !similar(texts[i], opening[0])) return false
  const window = texts.slice(i, i + opening.length + 3)
  let row = new Array<number>(window.length + 1).fill(0)
  for (const want of opening) {
    const next = [0]
    for (let j = 1; j <= window.length; j++) next[j] = similar(want, window[j - 1]) ? row[j - 1] + 1 : Math.max(row[j], next[j - 1])
    row = next
  }
  return row[window.length] >= Math.ceil(opening.length * 0.8)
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
    const words = openingTokens(opening(key) ?? '')
    let found = -1
    let at = 0
    for (let i = cursor; i < toks.length && found < 0; i++) {
      const word = toks[i].word
      const firstOfWord = i === 0 || toks[i - 1].word !== word
      if ((ANNOUNCE.has(texts[i]) && numberIs(texts, i + 1, ref.chapter)) || (firstOfWord && bareHeadingIs(t, word, ref.chapter))) {
        found = i
        at = Math.max(0, t.words[word].start - LEAD)
      } else if (firstOfWord && openingAt(texts, i, words)) {
        // The heading was read in the pause before the opening words, so start just after the word before it.
        found = i
        const before = word > 0 ? t.words[word - 1].end + 0.1 : 0
        at = Math.max(before, t.words[word].start - 3)
      }
    }
    if (found < 0) {
      problems.push(`${key}: announcement not found in ${file.name}`)
      return
    }
    starts.push({ key, at })
    cursor = found + 1
  })
  const end = beforeEnd(t, toks)
  const parts: Record<string, TimingPart> = {}
  starts.forEach((s, i) => {
    parts[s.key] = { file: file.name, start: round1(s.at), end: round1(i + 1 < starts.length ? starts[i + 1].at : end) }
  })
  return { parts, problems }
}
