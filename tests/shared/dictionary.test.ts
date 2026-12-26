import { describe, expect, it } from 'vitest'
import { DictionaryIndex, dictionaryKey, keysAt, SUGGEST_MAX, type DictionaryRow, type DictionaryWork } from '../../src/shared/dictionary'

const rows = (work: DictionaryWork, ...headings: string[]): DictionaryRow[] => headings.map(h => [dictionaryKey(h), work, h, 0])
const index = new DictionaryIndex([
  ...rows('easton', 'Nicodemus', 'Pharisees', 'King', 'Offering', 'Cherub', 'On', 'No', 'So', 'Reuben', 'Arimathea', 'Beersheba', 'Aaron', 'Mark', 'Mary', 'Saw', 'City', 'Baptism, Christian'),
  ...rows('smith', 'Nicodemus', 'Burnt Offering', 'Mary', 'Mary Magdalene', 'Mary the Virgin', 'Abrahams Bosom'),
  ['kings', 'easton', 'Kings, the Books of', 1],
  ['christian baptism', 'easton', 'Baptism, Christian', 1],
  ['baptism', 'easton', 'Baptism, Christian', 1],
])
/** What a click on the word at "|" finds. */
const click = (marked: string, prefer: DictionaryWork = 'easton', strongs: string | null = null) => {
  const offset = marked.indexOf('|')
  const f = index.find(keysAt(marked.replace('|', ''), offset, strongs), prefer)
  return f && `${f.head.work}: ${f.head.heading}`
}

describe('looking up a word', () => {
  it.each([
    ['named |Nicodemus, a ruler', 'easton: Nicodemus'],
    ['a |Pharisee', 'easton: Pharisees'],
    ['make thee |cherubims', 'easton: Cherub'],
    ["|Aaron's sons", 'easton: Aaron'],
    ['the |king’s son', 'easton: King'],
    ['the |cities', 'easton: City'],
    ['to |Beer-sheba', 'easton: Beersheba'],
    ['the |Reubenites', 'easton: Reuben'],
    ['Joseph of |Arimathaea', 'easton: Arimathea'],
    ['a |burnt offering', 'smith: Burnt Offering'],
    ['burnt |offerings unto', 'smith: Burnt Offering'],
    ['the |burnt, offering', null],
    ['an |offering', 'easton: Offering'],
    ["into |Abraham's bosom", 'smith: Abrahams Bosom'],
    ['the |loved', null],
    ['', null],
  ])('"%s" finds %s', (text, expected) => expect(click(text)).toBe(expected))

  it('takes little words as names only when their Strong’s number says so', () => {
    expect(click('priest of |On', 'easton', 'H204')).toBe('easton: On')
    expect(click('populous |No, that', 'easton', 'H4996')).toBe('easton: No')
    for (const t of ['|on the earth', '|No man', 'the |ones', 'he |saw', '|So Abram', 'set a |mark']) expect(click(t, 'easton', 'H1')).toBeNull()
    expect(click('surname was |Mark', 'easton', 'G3138')).toBe('easton: Mark')
  })
  it('prefers the chosen dictionary, and uses the other when only it has the article', () => {
    expect(click('|Nicodemus', 'smith')).toBe('smith: Nicodemus')
    expect(click('|Pharisees', 'smith')).toBe('easton: Pharisees')
  })
  it('gives the others that fit, from the same dictionary', () => {
    expect(index.find([['mary']], 'smith')!.also.map(h => h.heading)).toEqual(['Mary Magdalene', 'Mary the Virgin'])
    expect(index.find([['mary']], 'easton')!.also).toEqual([])
    expect(index.find([['christian baptism']], 'easton')!.head.heading).toBe('Baptism, Christian')
  })
})

describe('suggesting headings', () => {
  it('lists those it starts first, then later words, once each', () => {
    expect(index.suggest('MARY').map(s => s.heading)).toEqual(['Mary', 'Mary Magdalene', 'Mary the Virgin'])
    expect(index.suggest('o').map(s => s.heading)).toEqual(['Offering', 'On', 'Burnt Offering'])
    expect(index.suggest(' - ')).toEqual([])
  })
  it('stops at a dozen', () => {
    const many = new DictionaryIndex(rows('easton', ...Array.from({ length: 30 }, (_, i) => `Ab${String.fromCharCode(97 + (i % 26))}${i}`)))
    expect(many.suggest('ab')).toHaveLength(SUGGEST_MAX)
  })
})
