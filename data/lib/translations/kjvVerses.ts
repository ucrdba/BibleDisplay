import Database from 'better-sqlite3'
import type { VerseRef } from '../../../src/shared/pickerSelection'

/** Every verse of the KJV, in Bible order. */
export function kjvVerses(path: string): VerseRef[] {
  const db = new Database(path, { readonly: true, fileMustExist: true })
  try {
    return db.prepare('SELECT book_id AS bookId, chapter, verse FROM verses ORDER BY book_id, chapter, verse').all() as VerseRef[]
  } finally {
    db.close()
  }
}
