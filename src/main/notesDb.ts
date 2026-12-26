import type Database from 'better-sqlite3'
import { sameNoteKey, sortNotes, type NoteText, type VerseNote } from '../shared/notes'
import type { VerseSpan } from '../shared/types'

export const NOTES_SCHEMA = `
CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL,
  start_chapter INTEGER NOT NULL,
  start_verse INTEGER NOT NULL,
  end_chapter INTEGER NOT NULL,
  end_verse INTEGER NOT NULL,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL,
  changed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS notes_start ON notes (book_id, start_chapter, start_verse);
`

interface Row {
  id: number
  book_id: number
  start_chapter: number
  start_verse: number
  end_chapter: number
  end_verse: number
  text: string
  created_at: string
  changed_at: string
}

const place = (s: VerseSpan) => [s.bookId, s.startChapter, s.startVerse, s.endChapter, s.endVerse]

/** The teacher's own notes. Whoever calls it has checked the passage and the text. */
export class NotesDb {
  constructor(private readonly db: Database.Database) {}

  list(): VerseNote[] {
    const rows = this.db.prepare('SELECT * FROM notes').all() as Row[]
    return sortNotes(
      rows.map(r => ({
        id: r.id,
        span: { bookId: r.book_id, startChapter: r.start_chapter, startVerse: r.start_verse, endChapter: r.end_chapter, endVerse: r.end_verse },
        text: r.text,
        createdAt: r.created_at,
        changedAt: r.changed_at,
      })),
    )
  }

  /** Writes a new note (id null) or changes one. A note that is gone is written anew, so its text is never lost. */
  save(id: number | null, span: VerseSpan, text: string): VerseNote {
    const now = new Date().toISOString()
    if (id !== null) {
      const row = this.db
        .prepare(
          `UPDATE notes SET book_id = ?, start_chapter = ?, start_verse = ?, end_chapter = ?, end_verse = ?, text = ?, changed_at = ?
           WHERE id = ? RETURNING created_at`,
        )
        .get(...place(span), text, now, id) as { created_at: string } | undefined
      if (row) return { id, span, text, createdAt: row.created_at, changedAt: now }
    }
    return this.insert(null, { span, text }, now, now)
  }

  remove(id: number): void {
    this.db.prepare('DELETE FROM notes WHERE id = ?').run(id)
  }

  /** Puts back a deleted note as it was. */
  restore(note: VerseNote): void {
    if (this.db.prepare('SELECT 1 FROM notes WHERE id = ?').get(note.id)) return
    this.insert(note.id, note, note.createdAt, note.changedAt)
  }

  /** Adds the notes that are not here yet: all of them, or none if something goes wrong. */
  bringIn(notes: NoteText[]): { added: number; already: number } {
    return this.db.transaction(() => {
      const here = new Set(this.list().map(sameNoteKey))
      const now = new Date().toISOString()
      let added = 0
      for (const n of notes) {
        const key = sameNoteKey(n)
        if (here.has(key)) continue
        this.insert(null, n, now, now)
        here.add(key)
        added++
      }
      return { added, already: notes.length - added }
    })()
  }

  private insert(id: number | null, n: NoteText, createdAt: string, changedAt: string): VerseNote {
    const { lastInsertRowid } = this.db
      .prepare(
        `INSERT INTO notes (id, book_id, start_chapter, start_verse, end_chapter, end_verse, text, created_at, changed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, ...place(n.span), n.text, createdAt, changedAt)
    return { id: Number(lastInsertRowid), span: n.span, text: n.text, createdAt, changedAt }
  }
}
