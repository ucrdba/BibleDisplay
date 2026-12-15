import { parseChapterKey } from '../../../src/shared/audio'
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

/** Whether the number at tokens[i] can be `n`; also tries it without a trailing ones-word, as in "twenty. One day". */
function numberIs(tokens: string[], i: number, n: number): boolean {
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

/** Just after the LibriVox notice ("… please visit librivox.org"); 0 when there is none. */
function afterNotice(t: Transcript, toks: Token[]): number {
  let last = -1
  for (const tok of toks) {
    if (t.words[tok.word].start > EDGE) break
    if (tok.text.includes('librivox')) last = tok.word
  }
  return last < 0 ? 0 : t.words[last].end + 0.2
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
 * previous file, so it has no announcement and starts after the LibriVox notice.
 */
export function findChapterParts(
  t: Transcript,
  file: LibrivoxFile,
  continued: boolean,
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
    let found = -1
    for (let i = cursor; i < toks.length && found < 0; i++) {
      if (ANNOUNCE.has(texts[i]) && numberIs(texts, i + 1, ref.chapter)) found = i
    }
    if (found < 0 && ref.chapter === 1) {
      const name = clean(bookById(ref.bookId).name.split(' ').at(-1)!)
      for (let i = cursor; i < toks.length && found < 0; i++) if (texts[i] === name) found = i
    }
    if (found < 0) {
      problems.push(`${key}: announcement not found in ${file.name}`)
      return
    }
    starts.push({ key, at: Math.max(0, t.words[toks[found].word].start - LEAD) })
    cursor = found + 1
  })
  const end = beforeEnd(t, toks)
  const parts: Record<string, TimingPart> = {}
  starts.forEach((s, i) => {
    parts[s.key] = { file: file.name, start: round1(s.at), end: round1(i + 1 < starts.length ? starts[i + 1].at : end) }
  })
  return { parts, problems }
}
