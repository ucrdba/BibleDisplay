import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { accountLabel, buildHarmony, checkHarmony, readSpans, readTitles } from '../../data/lib/harmony/buildHarmony'
import { readVerseCounts } from '../../data/lib/harmony/verseCounts'
import { HARMONY } from '../../src/shared/harmony'

const counts = readVerseCounts(resolve(__dirname, '../../resources/bible.db'))
const titles = readTitles(readFileSync(resolve(__dirname, '../../data/harmony/titles.txt'), 'utf8'))

describe('reading the harmony', () => {
  it('reads every way its references are written', () => {
    const read = (book: number, text: string) => {
      const spans = readSpans(text, book, counts)
      return [spans, accountLabel(book, spans, counts)]
    }
    expect(read(40, '24, 25')).toEqual([[[24, 1, 24, 51], [25, 1, 25, 46]], 'Matthew 24; 25'])
    expect(read(40, '5-7')).toEqual([[[5, 1, 7, 29]], 'Matthew 5-7'])
    expect(read(43, '14')).toEqual([[[14, 1, 14, 31]], 'John 14'])
    expect(read(40, '7:13-8:1')).toEqual([[[7, 13, 8, 1]], 'Matthew 7:13-8:1'])
    expect(read(40, '21:18-19, 12-13')).toEqual([[[21, 18, 21, 19], [21, 12, 21, 13]], 'Matthew 21:18-19, 12-13'])
    expect(read(43, '11:55-12:1, 9-11')).toEqual([[[11, 55, 12, 1], [12, 9, 12, 11]], 'John 11:55-12:1, 9-11'])
    expect(read(42, '23:45, 47-49')).toEqual([[[23, 45, 23, 45], [23, 47, 23, 49]], 'Luke 23:45, 47-49'])
  })
  it('stops at a verse that is not in the Bible', () => {
    expect(() => readSpans('28:19-21', 40, counts)).toThrow('Not in the Bible: Matthew 28:19-21')
  })
  it('stops when the source is not whole, or a title is missing or left over', () => {
    const outline = (sections: string) =>
      `\nANALYTICAL OUTLINE OF THE HARMONY\n\nPART I: X\n${sections}\nTABLE FOR FINDING ANY PASSAGE IN THE HARMONY\n`
    const one = outline('  Sect. 1: LUKE\n     Luke 1:1-4.\n')
    expect(() => buildHarmony('nothing', titles, counts)).toThrow('The outline was not found')
    expect(() => buildHarmony(one, titles, counts)).toThrow('Expected 14 periods and 185 events, found 1 and 1.')
    expect(() => buildHarmony(one, new Map([['P1', 'A']]), counts)).toThrow('No title for 1')
    expect(() => readTitles('72 Feeding\n72 Again')).toThrow('Two titles for 72')
  })
})

describe('the finished harmony', () => {
  it('has every event, and a place for every verse of the four Gospels', () => {
    expect(checkHarmony(HARMONY, counts)).toEqual([])
  })
  it('has the titles as they are in the list', () => {
    expect(HARMONY.flatMap((p, i) => [[`P${i + 1}`, p.title], ...p.entries.map(e => [e.id, e.title])])).toEqual([...titles])
  })
  it('would show a verse that was lost', () => {
    const cut = HARMONY.map(p => ({ ...p, entries: p.entries.filter(e => e.id !== '32') }))
    expect(checkHarmony(cut, counts)).toContain('John 3:16 has no place in the harmony.')
  })
})
