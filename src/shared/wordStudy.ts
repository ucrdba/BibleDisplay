import { scopeIncludes, scopeOptions, type SearchHit, type SearchScope } from './search'

/** One way the KJV translates a word. Key '' holds the leftovers: small words tagged as part of a phrase. */
export interface Translation {
  key: string
  label: string
  /** How many times, not in how many verses. */
  count: number
}

const SMALL = new Set(
  'a an and as at be by did do doth for from had hath have he her him his i in is it me my no not of on or our out shall she so that the their them they thing things this thou thy to unto up upon us was were which who will with ye you your'.split(' '),
)

const wordAt = (h: SearchHit, m: { start: number; end: number }) => h.text.slice(m.start, m.end)
/** "Love's" is counted with "love". */
const plain = (word: string) => word.toLowerCase().replace(/['\u2019]s?$/, '')

/** The small words count as leftovers, except when the most common translation is one of them. */
function keysOf(hits: SearchHit[]): (word: string) => string {
  const counts = new Map<string, number>()
  for (const h of hits) for (const m of h.marks) counts.set(plain(wordAt(h, m)), (counts.get(plain(wordAt(h, m))) ?? 0) + 1)
  const top = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0]
  return word => (SMALL.has(plain(word)) && plain(word) !== top ? '' : plain(word))
}

/** Every translation of the word, most used first, the leftovers last. */
export function translations(hits: SearchHit[]): Translation[] {
  const keyOf = keysOf(hits)
  const found = new Map<string, { count: number; spellings: Map<string, number> }>()
  for (const h of hits) {
    for (const m of h.marks) {
      const word = wordAt(h, m)
      const t = found.get(keyOf(word)) ?? { count: 0, spellings: new Map<string, number>() }
      t.count++
      const spelling = word.replace(/['\u2019]s?$/, '')
      t.spellings.set(spelling, (t.spellings.get(spelling) ?? 0) + 1)
      found.set(keyOf(word), t)
    }
  }
  return [...found]
    .map(([key, t]) => ({ key, label: key === '' ? 'other' : [...t.spellings].sort((a, b) => b[1] - a[1])[0][0], count: t.count }))
    .sort((a, b) => Number(a.key === '') - Number(b.key === '') || b.count - a.count)
}

/** The verses with one translation, only it marked; all of them for null. */
export function inForm(hits: SearchHit[], key: string | null): SearchHit[] {
  if (key === null) return hits
  const keyOf = keysOf(hits)
  return hits.map(h => ({ ...h, marks: h.marks.filter(m => keyOf(wordAt(h, m)) === key) })).filter(h => h.marks.length > 0)
}

export const inScope = (hits: SearchHit[], scope: SearchScope) => hits.filter(h => scopeIncludes(scope, h.bookId))

/** The whole Bible, and the parts and books of it that have the word. */
export function studyScopes(hits: SearchHit[]) {
  const books = [...new Set(hits.map(h => h.bookId))]
  return scopeOptions().filter(o => o.value === 'bible' || books.some(b => scopeIncludes(o.value, b)))
}
