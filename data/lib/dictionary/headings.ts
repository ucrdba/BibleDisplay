import { dictionaryKey } from '../../../src/shared/dictionary'

const SMALL = new Set(['a', 'an', 'and', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to', 'with'])

/** "MARY THE VIRGIN" as "Mary the Virgin". */
export function titleCase(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[\p{L}\p{N}'’]+/gu, (w, at: number) => (at > 0 && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
}

/** The other keys that find a heading: "BAPTISM, CHRISTIAN" by "christian baptism" and "baptism"; "ABIA, OR ABIJAH" by each name. */
export function otherKeys(heading: string): string[] {
  const own = dictionaryKey(heading)
  const bare = heading.replace(/\([^)]*\)/g, ' ')
  const out: string[] = [dictionaryKey(bare)]
  const without = (s: string) => dictionaryKey(s).replace(/^(?:the|a|an) /, '')
  if (/\bor\b/i.test(bare)) {
    const names = bare.split(/,|;|\bor\b/i).map(without).filter(Boolean)
    // "ABSALOM'S PILLAR, OR PLACE": a lone word after a longer name belongs to it and is no name itself.
    names.forEach((n, i) => (i === 0 || n.includes(' ') || !names[0].includes(' ')) && out.push(n))
  } else if (bare.includes(',')) {
    const [first, ...rest] = bare.split(',')
    out.push(without(first), without(`${rest.join(' ')} ${first}`))
  } else out.push(without(bare))
  return [...new Set(out)].filter(k => k && k !== own && !/ (?:of|the|and|to|in)$/.test(k))
}
