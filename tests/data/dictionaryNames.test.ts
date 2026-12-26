import { join } from 'node:path'
import { expect, it } from 'vitest'
import { BibleDb } from '../../src/main/bibleDb'
import { DictionaryIndex, keysAt } from '../../src/shared/dictionary'
import { strongsAt } from '../../src/shared/strongs'

/** Looks up names all through the real KJV, so a change to the matching cannot quietly lose them. */
it('finds an article for nearly every use of a name', () => {
  const db = BibleDb.open(join(__dirname, '../../resources/bible.db'))
  try {
    const index = new DictionaryIndex(db.dictionaryRows()!)
    const find = (bookId: number, chapter: number, verse: number, word: string) => {
      const [v] = db.getVerses({ bookId, startChapter: chapter, startVerse: verse, endChapter: chapter, endVerse: verse })
      const at = v.text.indexOf(word)
      expect(at, `${word} in ${v.text}`).toBeGreaterThanOrEqual(0)
      return index.find(keysAt(v.text, at, strongsAt(v.strongs ?? [], at)?.id ?? null), 'easton')?.head.heading ?? null
    }
    expect(find(43, 3, 1, 'Nicodemus')).toBe('Nicodemus')
    expect(find(1, 41, 45, 'On.')).toBe('On')
    expect(find(34, 3, 8, 'No,')).toBe('No')
    expect(find(43, 3, 13, 'no man')).not.toBe('No')
    expect(find(44, 12, 12, 'Mark')).toBe('Mark')
    expect(find(40, 27, 57, 'Arimath')).toMatch(/^Arimathea/)

    let names = 0
    let found = 0
    for (let bookId = 1; bookId <= 66; bookId++) {
      for (const v of db.getVerses({ bookId, startChapter: 1, startVerse: 1, endChapter: 999, endVerse: 999 })) {
        // A capital straight after a small letter's word is a name, or the start of what someone says.
        for (const m of v.text.matchAll(/(?<=[a-z] )[A-Z][a-z]{5,}/g)) {
          names++
          if (index.find(keysAt(v.text, m.index, null), 'easton')) found++
        }
      }
    }
    expect(names).toBeGreaterThan(5_000)
    expect(found / names).toBeGreaterThan(0.95)
  } finally {
    db.close()
  }
})
