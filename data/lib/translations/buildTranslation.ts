import Database from 'better-sqlite3'
import type { VerseRef } from '../../../src/shared/pickerSelection'
import type { UsfmVerse } from './usfm'
import { keyOf, type TranslationSource } from './sources'

export interface TranslationVerse extends UsfmVerse {
  /** Where the KJV has this verse. */
  at: VerseRef
}

export interface Lined {
  verses: TranslationVerse[]
  problems: string[]
}

/** Puts a translation's verses under the KJV's numbers. Anything but the known differences is a problem. */
export function lineUp(source: TranslationSource, books: Map<number, UsfmVerse[]>, kjv: VerseRef[]): Lined {
  const problems: string[] = []
  const own = new Map<string, UsfmVerse>()
  for (const [bookId, verses] of books) {
    for (const v of verses) {
      const key = keyOf({ bookId, ...v })
      if (own.has(key)) problems.push(`${source.short}: ${key} is there twice`)
      own.set(key, v)
      if (/[\\|]/.test(v.text)) problems.push(`${source.short}: ${key} has markup left in it: ${v.text}`)
    }
  }
  const moved = new Map(source.moved)
  const missing = new Set(source.missing)
  const used = new Set<string>()
  const verses: TranslationVerse[] = []
  for (const at of kjv) {
    const key = keyOf(at)
    const from = moved.get(key) ?? key
    const v = own.get(from)
    // The place it was moved from may be there with only a footnote.
    used.add(from).add(key)
    if (!v || v.text === '') {
      if (!missing.has(key)) problems.push(`${source.short}: ${key} is not there`)
      continue
    }
    if (missing.has(key)) problems.push(`${source.short}: ${key} is there, but is listed as missing`)
    verses.push({ ...v, at })
  }
  for (const key of own.keys()) if (!used.has(key)) problems.push(`${source.short}: ${key} is not in the KJV`)
  return { verses, problems }
}

/** Writes one translation to a file of its own. */
export function writeTranslation(source: TranslationSource, verses: TranslationVerse[], path: string): void {
  const db = new Database(path)
  try {
    db.exec(`
      CREATE TABLE about (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
      CREATE TABLE verses (
        book_id INTEGER NOT NULL, chapter INTEGER NOT NULL, verse INTEGER NOT NULL,
        text TEXT NOT NULL,
        red TEXT,
        own_chapter INTEGER, own_verse INTEGER,
        PRIMARY KEY (book_id, chapter, verse)
      ) WITHOUT ROWID;
    `)
    db.transaction(() => {
      const about = db.prepare('INSERT INTO about VALUES (?, ?)')
      const { id, short, name, position, copyright, terms } = source
      for (const [key, value] of Object.entries({ format: 1, id, short, name, position, copyright, terms })) about.run(key, String(value))
      const add = db.prepare('INSERT INTO verses VALUES (?, ?, ?, ?, ?, ?, ?)')
      for (const v of verses) {
        const same = v.chapter === v.at.chapter && v.verse === v.at.verse
        const red = v.redLetter.length > 0 ? JSON.stringify(v.redLetter.map(s => [s.start, s.end])) : null
        add.run(v.at.bookId, v.at.chapter, v.at.verse, v.text, red, same ? null : v.chapter, same ? null : v.verse)
      }
    })()
  } finally {
    db.close()
  }
}
