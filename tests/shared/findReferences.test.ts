import { describe, expect, it } from 'vitest'
import { bookById } from '../../src/shared/books'
import { findReferences } from '../../src/shared/findReferences'
import type { BibleIndex } from '../../src/shared/types'

const index: BibleIndex = { verseCount: (b, c) => (c <= bookById(b).chapters ? 40 : 0) }
const found = (t: string) => findReferences(t, index).map(r => [t.slice(r.start, r.end), ...r.groups.map(g => g.label)])

describe('findReferences', () => {
  it.each([
    ['See Romans 5:8.', [['Romans 5:8', 'Romans 5:8']]],
    ['1 Cor 13:4-7 and Rom. 8:1', [['1 Cor 13:4-7', '1 Corinthians 13:4-7'], ['Rom. 8:1', 'Romans 8:1']]],
    ['Jn 3:16, 18 say', [['Jn 3:16, 18', 'John 3:16', 'John 3:18']]],
    ['John 3:16, 2 Cor 5:17', [['John 3:16', 'John 3:16'], ['2 Cor 5:17', '2 Corinthians 5:17']]],
    ['Matthew 5:30-6:1', [['Matthew 5:30-6:1', 'Matthew 5:30-6:1']]],
    ['Song of Solomon 2:1', [['Song of Solomon 2:1', 'Song of Solomon 2:1']]],
    ['read Romans 8, Psalm 23', [['Romans 8', 'Romans 8'], ['Psalm 23', 'Psalms 23']]],
    ['(1 John 4:9)', [['1 John 4:9', '1 John 4:9']]],
  ])('finds the references in "%s"', (text, expected) => expect(found(text)).toEqual(expected))

  it.each([
    'Romans 99:1', '1 John 9:3', 'John 3:160', 'Rom 8', 'romans 5:8', 'Then 5:8', 'at 5:30', 'Romans 8th', 'Bob 3:16',
    'https://example.com/John 3', 'www.example.com/?q=Romans+5:8', '',
  ])('leaves "%s" as plain text', text => expect(found(text)).toEqual([]))
})
