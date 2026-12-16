import { describe, expect, it } from 'vitest'
import { buildCrossRefs } from '../../data/lib/crossrefs/buildCrossRefs'
import { checkCrossRefs, type CrossRefExpectations } from '../../data/lib/crossrefs/checkCrossRefs'
import { makeFixtureBible } from '../helpers/fixtureBible'

const EXPECT: CrossRefExpectations = {
  minRows: 1,
  first: { from: { bookId: 43, chapter: 3, verse: 16 }, label: 'John 3:17' },
  contains: { from: { bookId: 43, chapter: 3, verse: 18 }, label: 'Mark 3:3' },
}

const bible = (lines: string[]) => {
  const path = makeFixtureBible()
  if (lines.length > 0) buildCrossRefs(path, lines.join('\n'))
  return path
}

describe('checkCrossRefs', () => {
  it('passes a good table', () => {
    expect(checkCrossRefs(bible(['John.3.16\tJohn.3.17\t50', 'John.3.16\tJohn.3.18\t9', 'John.3.18\tMark.3.3\t2']), EXPECT)).toEqual([])
  })

  it('names each problem', () => {
    expect(checkCrossRefs(bible([]), EXPECT)).toEqual(['There are no cross-references in the Bible database. Run: npm run import-crossrefs'])
    expect(checkCrossRefs(bible(['John.3.16\tJohn.3.18\t50', 'John.3.16\tJohn.3.17\t9']), EXPECT)).toEqual([
      'John 3:16 should list John 3:17 first, but lists John 3:18.',
      'John 3:18 should list Mark 3:3.',
    ])
    expect(checkCrossRefs(bible(['John.3.16\tJohn.3.17\t50']), EXPECT)).toEqual([
      'Only 1 cross-references; expected more than 1.',
      'John 3:18 should list Mark 3:3.',
    ])
  })
})
