import { describe, expect, it } from 'vitest'
import type { SearchHit } from '../../src/shared/search'
import { inForm, inScope, studyScopes, translations } from '../../src/shared/wordStudy'

/** A verse with the words in [brackets] marked. */
const v = (bookId: number, verse: number, marked: string): SearchHit => {
  const marks: SearchHit['marks'] = []
  let text = ''
  for (const part of marked.split(/(\[[^\]]*\])/)) {
    if (part.startsWith('[')) marks.push({ start: text.length, end: text.length + part.length - 2 })
    text += part.replace(/[[\]]/g, '')
  }
  return { bookId, chapter: 1, verse, text, marks }
}
const HITS = [
  v(40, 1, 'the [love] of many'),
  v(43, 2, '[Love] and [love]'),
  v(45, 3, 'for the [love’s] sake'),
  v(46, 4, '[the] feast of [charity]'),
]

describe('translations', () => {
  it('counts each rendering, most used first, spelled the usual way, with possessives counted together', () => {
    expect(translations(HITS)).toEqual([
      { key: 'love', label: 'love', count: 4 },
      { key: 'charity', label: 'charity', count: 1 },
      { key: '', label: 'other', count: 1 },
    ])
  })

  it('keeps a small word that is the main translation', () => {
    expect(translations([v(40, 1, '[And] he [and] she [also]')])).toEqual([
      { key: 'and', label: 'And', count: 2 },
      { key: 'also', label: 'also', count: 1 },
    ])
  })

  it('has none for no verses', () => expect(translations([])).toEqual([]))
})

describe('inForm', () => {
  it('keeps the verses with that translation, and marks only it', () => {
    expect(inForm(HITS, 'love').map(h => [h.verse, h.marks.length])).toEqual([[1, 1], [2, 2], [3, 1]])
    expect(inForm(HITS, '').map(h => h.text.slice(h.marks[0].start, h.marks[0].end))).toEqual(['the'])
    expect(inForm(HITS, null)).toEqual(HITS)
  })
})

describe('scopes', () => {
  it('offers only where the word is, and narrows to it', () => {
    expect(studyScopes(HITS).map(s => s.label)).toEqual(['Whole Bible', 'New Testament', 'Gospels', 'Matthew', 'John', 'Romans', '1 Corinthians'])
    expect(inScope(HITS, 'gospels').map(h => h.bookId)).toEqual([40, 43])
  })
})
