import type { Word } from './findChapters'

const norm = (w: string) => w.toLowerCase().replace(/[^a-z]/g, '')
const round = (t: number) => Math.round(t * 100) / 100

/** Vowel groups: roughly how long a verse takes to read aloud. */
export const syllables = (text: string): number => Math.max(1, (text.toLowerCase().match(/[aeiouy]+/g) ?? []).length)

/** The longest run of words common to both lists, in order: verse word index → heard word index. */
function commonWords(heard: string[], text: string[]): Map<number, number> {
  const n = heard.length
  const m = text.length
  const w = m + 1
  // t[i * w + j]: how many words heard[i..] and text[j..] have in common, in order.
  const t = new Uint16Array((n + 1) * w)
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      t[i * w + j] = heard[i] === text[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1])
    }
  }
  const pairs = new Map<number, number>()
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (heard[i] === text[j]) {
      pairs.set(j, i)
      i++
      j++
    } else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) i++
    else j++
  }
  return pairs
}

/**
 * Seconds from `offset` at which each verse starts, from the words Whisper heard (times in the file) and the verse texts.
 * A verse starts at its first word when its first two words were both heard. The others are placed between their
 * neighbours by length: an unheard first verse at the chapter's start, unheard last verses before `end`. The starts
 * always rise.
 */
export function alignVerses(words: Word[], verses: string[], offset: number, end: number): { starts: number[]; heard: number } {
  const heardWords = words.map(w => ({ t: norm(w.word), start: w.start })).filter(w => w.t !== '')
  const text: string[] = []
  const first: number[] = []
  const count: number[] = []
  for (const v of verses) {
    const tokens = v.split(/\s+/).map(norm).filter(t => t !== '')
    first.push(text.length)
    count.push(tokens.length)
    text.push(...tokens)
  }
  const match = commonWords(heardWords.map(w => w.t), text)
  const length = end - offset

  const starts: (number | null)[] = verses.map((_, i) => {
    const at = match.get(first[i])
    if (count[i] === 0 || at === undefined) return null
    if (count[i] > 1 && !match.has(first[i] + 1)) return null
    const t = heardWords[at].start - offset
    return t >= 0 && t < length ? t : null
  })
  let last = -Infinity
  for (let i = 0; i < starts.length; i++) {
    const t = starts[i]
    if (t === null) continue
    if (t <= last) starts[i] = null
    else last = t
  }
  const heard = starts.filter(t => t !== null).length

  // Between each two placed verses (or the last one and the chapter's end), the others share the time by length.
  const w = verses.map(syllables)
  if (starts[0] === null) starts[0] = 0
  let p = 0
  for (let q = 1; q <= verses.length; q++) {
    if (q < verses.length && starts[q] === null) continue
    const from = starts[p]!
    const to = q < verses.length ? starts[q]! : length
    let total = 0
    for (let k = p; k < q; k++) total += w[k]
    let before = 0
    for (let k = p + 1; k < q; k++) {
      before += w[k - 1]
      starts[k] = from + ((to - from) * before) / total
    }
    p = q
  }

  const out = (starts as number[]).map(round)
  for (let i = 1; i < out.length; i++) if (out[i] <= out[i - 1]) out[i] = round(out[i - 1] + 0.01)
  return { starts: out, heard }
}

/** A verse start moves to a pause that ends this long before it at most… */
export const PAUSE_BEFORE = 1.2
/** …or this long after it. */
export const PAUSE_AFTER = 1.0
/** It starts this long before the pause ends, so the first sound is not clipped. */
export const PAUSE_LEAD = 0.05

/**
 * Readers pause between verses, so each start moves to just before the end of the nearest pause that ends from
 * PAUSE_BEFORE before to PAUSE_AFTER after it. A start with no pause in reach, or one whose move would stop the starts
 * rising, stays where it is. Starts and pauses are seconds in the same file.
 */
export function placeAtPauses(starts: number[], pauses: [number, number][]): number[] {
  const out = [...starts]
  for (let i = 0; i < out.length; i++) {
    const s = starts[i]
    let best: number | null = null
    for (const [, end] of pauses) {
      if (end < s - PAUSE_BEFORE || end > s + PAUSE_AFTER) continue
      if (best === null || Math.abs(end - s) < Math.abs(best - s)) best = end
    }
    if (best === null) continue
    const t = round(Math.max(0, best - PAUSE_LEAD))
    const before = i > 0 ? out[i - 1] : -Infinity
    const after = i + 1 < starts.length ? starts[i + 1] : Infinity
    if (t > before && t < after) out[i] = t
  }
  return out
}

/** The words of a chapter's parts (times in their own files) as times from the chapter's start, and its length. */
export function chapterWords(parts: { start: number; end: number }[], words: Word[][]): { words: Word[]; length: number } {
  const out: Word[] = []
  let at = 0
  parts.forEach((p, i) => {
    for (const w of words[i]) {
      if (w.start >= p.start && w.start < p.end) out.push({ word: w.word, start: at + w.start - p.start, end: at + w.end - p.start })
    }
    at += p.end - p.start
  })
  return { words: out, length: at }
}
