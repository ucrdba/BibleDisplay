export const DICTIONARIES = [
  { id: 'easton', short: "Easton's", name: "Easton's Bible Dictionary" },
  { id: 'smith', short: "Smith's", name: "Smith's Bible Dictionary" },
] as const
export type DictionaryWork = (typeof DICTIONARIES)[number]['id']
export const isDictionaryWork = (x: unknown): x is DictionaryWork => DICTIONARIES.some(d => d.id === x)

/** Part of a paragraph: plain text, italics, Bible references (`refs` as the verse box takes them), or a link to an article (its key) of the same dictionary. */
export type ArticleRun = string | { i: string } | { refs: string; text: string } | { see: string; text: string }
/** A paragraph, or a numbered list item. */
export interface ArticleBlock {
  n?: number
  runs: ArticleRun[]
}
export interface ArticleText {
  blocks: ArticleBlock[]
  /** What the name means, from Hitchcock; null when he does not have it. */
  meaning: string | null
}

/** One way to find an article. Rank 0: its heading; 1: another form of it. */
export type DictionaryRow<W extends string = DictionaryWork> = [key: string, work: W, heading: string, rank: 0 | 1]
export interface ArticleHead<W extends string = DictionaryWork> {
  work: W
  heading: string
}

/** A heading or a word as it is compared: no capitals, accents, apostrophes or hyphens. */
export const dictionaryKey = (s: string): string =>
  s
    .replace(/æ/gi, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’‘-]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/**
 * Words that are nearly always ordinary English although an article has the same name, with the Strong's numbers for
 * which they are the name (On and No are cities in Egypt, So was a king).
 */
const LITTLE_WORDS = new Map<string, string[]>([
  ['on', ['H203', 'H204']],
  ['no', ['H4996']],
  ['so', ['H5471']],
  ['put', ['H6316']],
  // The evangelist, not a mark; and the book is never named in the text.
  ['mark', ['G3138']],
  ['numbers', []],
  // As ordinary words these are nearly always a verb: only the animal, the metal, the flower and the tool.
  ['bear', ['H1677', 'G715']],
  ['lead', ['H5777']],
  ['rose', ['H2261']],
  ['saw', ['H4050', 'H4883']],
  ...'a an and any are as at be but by came come did do for from go had has hath have he her here him his how i if in into is it its let may me might mine my nay not now of off one or our out over own said saith say see she shall some such than that the their them then there these they thing things this those thou thy till to too two unto up upon us was way we well went were what when where which who whom why will with would ye yea you your'
    .split(' ')
    .map(w => [w, []] as [string, string[]]),
])

/** The ways a word may be written in a heading, the closest first. */
function forms(word: string): string[] {
  // "king's" is "king" before "kings".
  const k = dictionaryKey(word.replace(/['’]s$/, ''))
  const out = [k, dictionaryKey(word)]
  if (k.length > 3) {
    if (k.endsWith('ies')) out.push(`${k.slice(0, -3)}y`)
    if (k.endsWith('es')) out.push(k.slice(0, -2))
    if (k.endsWith('s') && !k.endsWith('ss')) out.push(k.slice(0, -1))
    if (k.endsWith('y')) out.push(`${k.slice(0, -1)}ies`)
    out.push(`${k}s`, `${k}es`)
    // "cherubims", "seraphim".
    const plural = /^(.{4,})ims?$/.exec(k)
    if (plural) out.push(plural[1])
    // "Reubenites", "Jezreelite", "Moabitess": the tribe or place, when the people have no article.
    const people = /^(.{3,})ite(?:s|ss)?$/.exec(k)
    if (people) out.push(people[1])
    if (SPELLINGS[k]) out.push(SPELLINGS[k])
  }
  // Not "ones" as "on".
  return [...new Set(out)].filter((f, i) => f && (i === 0 || !LITTLE_WORDS.has(f)))
}

/** The KJV's spelling, where the dictionaries have only another. */
const SPELLINGS: Record<string, string> = {
  arimathaea: 'arimathea', aminadab: 'amminadab', askelon: 'ashkelon', assyrian: 'assyria', assyrians: 'assyria', benjamite: 'benjamin',
  benjamites: 'benjamin', bethlehemjudah: 'bethlehem', bethshan: 'bethshean', galilaeans: 'galilee', gomorrha: 'gomorrah', grecia: 'greece',
  israelitish: 'israel', josedech: 'jehozadak', kadeshbarnea: 'kadesh', midianitish: 'midian', noe: 'noah', palestina: 'palestine',
  persians: 'persia', pharaohnechoh: 'necho', syrian: 'syria', syrians: 'syria',
}

const WORD = /[A-Za-zÀ-ɏ]+(?:['’-][A-Za-zÀ-ɏ]+)*['’]?/g
const LONGEST = 6

/** The keys to try for the word at an offset of a verse, in groups, the best first: the longest phrases it is in, then the word. */
export function keysAt(text: string, offset: number, strongs: string | null): string[][] {
  const words = [...text.matchAll(WORD)].map(m => ({ word: m[0], start: m.index, end: m.index + m[0].length }))
  const at = words.findIndex(w => w.start <= offset && offset <= w.end)
  if (at < 0) return []
  /** Only spaces before word i: a phrase does not run over punctuation. */
  const joined = (i: number) => /^\s+$/.test(text.slice(words[i - 1].end, words[i].start))
  let first = at
  let last = at
  while (first > 0 && at - first < LONGEST - 1 && joined(first)) first--
  while (last < words.length - 1 && last - at < LONGEST - 1 && joined(last + 1)) last++
  const groups: string[][] = []
  for (let n = Math.min(LONGEST, last - first + 1); n > 1; n--) {
    for (let from = Math.max(first, at - n + 1); from <= at && from + n - 1 <= last; from++) {
      const start = words.slice(from, from + n - 1).map(w => dictionaryKey(w.word)).join(' ')
      groups.push(forms(words[from + n - 1].word).map(end => `${start} ${end}`))
    }
  }
  const word = words[at].word
  const names = LITTLE_WORDS.get(dictionaryKey(word))
  if (!names) groups.push(forms(word))
  else if (strongs && names.includes(strongs)) groups.push([dictionaryKey(word)])
  return groups
}

const ALSO_MAX = 8
export const SUGGEST_MAX = 12

/** Finds articles by heading. Built once from the rows the Bible database has. */
export class DictionaryIndex<W extends string = DictionaryWork> {
  private readonly byKey = new Map<string, { head: ArticleHead<W>; rank: 0 | 1 }[]>()
  private readonly rows: DictionaryRow<W>[]

  constructor(rows: DictionaryRow<W>[]) {
    this.rows = [...rows].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[3] - b[3]))
    for (const [key, work, heading, rank] of this.rows) {
      const list = this.byKey.get(key)
      const entry = { head: { work, heading }, rank }
      if (list) list.push(entry)
      else this.byKey.set(key, [entry])
    }
  }

  /**
   * The article for the first group of keys that has one (a heading itself before another form of one), from `prefer` if
   * it can be; `also` are the others that fit there.
   */
  find(groups: string[][], prefer: W): { key: string; head: ArticleHead<W>; also: ArticleHead<W>[] } | null {
    for (const group of groups) {
      const key = group.find(k => this.byKey.get(k)?.some(e => e.rank === 0)) ?? group.find(k => this.byKey.has(k))
      if (key === undefined) continue
      const all = this.byKey.get(key)!
      const work = all.some(e => e.head.work === prefer) ? prefer : all[0].head.work
      const mine = all.filter(e => e.head.work === work)
      const longer = this.startingWith(`${key} `).filter(r => r[1] === work && r[3] === 0).map(([, w, heading]) => ({ work: w, heading }))
      const heads = [...mine.map(e => e.head), ...longer]
      const also = heads.filter((h, i) => heads.findIndex(x => x.heading === h.heading) === i).slice(1, ALSO_MAX + 1)
      return { key, head: heads[0], also }
    }
    return null
  }

  /** Headings for what is typed: those it starts, then those with a later word it starts. */
  suggest(typed: string): { key: string; heading: string }[] {
    const k = dictionaryKey(typed)
    if (!k) return []
    const out = new Map<string, { key: string; heading: string }>()
    const add = (rows: Iterable<DictionaryRow<W>>) => {
      for (const [key, , heading, rank] of rows) {
        if (out.size >= SUGGEST_MAX) return
        if (rank === 0 && !out.has(key)) out.set(key, { key, heading })
      }
    }
    add(this.startingWith(k))
    if (out.size < SUGGEST_MAX) add(this.rows.filter(r => r[0].includes(` ${k}`)))
    return [...out.values()]
  }

  /** The rows whose key starts with this, in order. */
  private startingWith(start: string): DictionaryRow<W>[] {
    let low = 0
    let high = this.rows.length
    while (low < high) {
      const mid = (low + high) >> 1
      if (this.rows[mid][0] < start) low = mid + 1
      else high = mid
    }
    const from = low
    while (low < this.rows.length && this.rows[low][0].startsWith(start)) low++
    return this.rows.slice(from, low)
  }
}
