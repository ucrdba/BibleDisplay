import Database from 'better-sqlite3'
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UserDb } from '../../src/main/userDb'
import type { KeptLesson } from '../../src/shared/lesson'

const opened: UserDb[] = []
const newPath = () => join(mkdtempSync(join(tmpdir(), 'user-')), 'user.db')
const open = (path: string) => {
  const db = UserDb.open(path)
  opened.push(db)
  return db
}
afterEach(() => {
  while (opened.length) opened.pop()!.close()
})

const KEPT: KeptLesson = {
  lesson: { title: 'Ruth', opening: '', steps: [{ kind: 'passage', text: 'ruth 1:16', note: 'Ask why.' }] },
  path: 'C:\\Lessons\\Ruth.txt',
  dirty: true,
}

describe('UserDb lesson', () => {
  it('has none at first', () => {
    expect(open(newPath()).getLesson()).toBeNull()
  })

  it('keeps the lesson across a restart, and forgets it with null', () => {
    const path = newPath()
    open(path).setLesson(KEPT)
    opened.pop()!.close()
    const db = open(path)
    expect(db.getLesson()).toEqual(KEPT)
    db.setLesson(null)
    expect(db.getLesson()).toBeNull()
  })
})

describe('moving the Imported list over', () => {
  // An older version's database: the imported table with rows, no lesson.
  function oldDb(lines: string[], lesson?: string) {
    const path = newPath()
    const raw = new Database(path)
    raw.exec('CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
    raw.exec('CREATE TABLE imported (position INTEGER PRIMARY KEY, input TEXT NOT NULL)')
    lines.forEach((l, i) => raw.prepare('INSERT INTO imported (position, input) VALUES (?, ?)').run(i, l))
    if (lesson) raw.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('lesson', lesson)
    raw.close()
    return path
  }
  const hasImported = (path: string) => {
    const raw = new Database(path)
    const row = raw.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'imported'").get()
    raw.close()
    return row !== undefined
  }

  it('turns the imported lines into a lesson called Imported list, and drops the table', () => {
    const path = oldDb(['jn 3:16', 'ps 23'])
    expect(open(path).getLesson()).toEqual({
      lesson: { title: 'Imported list', opening: '', steps: [{ kind: 'passage', text: 'jn 3:16', note: '' }, { kind: 'passage', text: 'ps 23', note: '' }] },
      path: null,
      dirty: false,
    })
    opened.pop()!.close()
    expect(hasImported(path)).toBe(false)
  })

  it('leaves a kept lesson alone, and still drops the table', () => {
    const kept = JSON.stringify(KEPT)
    const path = oldDb(['jn 3:16'], kept)
    expect(open(path).getLesson()).toEqual(KEPT)
    opened.pop()!.close()
    expect(hasImported(path)).toBe(false)
  })

  it('makes no lesson from an empty imported list', () => {
    expect(open(oldDb([])).getLesson()).toBeNull()
  })
})

describe('moving the Imported list over, safely', () => {
  // The tables as SCHEMA in userDb.ts makes them, with a row in each, plus an imported table of the given shape.
  function fullOldDb(importedTable: string, rows: [number, string][] = []) {
    const path = newPath()
    const raw = new Database(path)
    raw.exec(`
      CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE highlights (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        book_id INTEGER NOT NULL,
        chapter INTEGER NOT NULL,
        verse INTEGER NOT NULL,
        start_pos INTEGER NOT NULL,
        end_pos INTEGER NOT NULL,
        color TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX highlights_verse ON highlights (book_id, chapter, verse);
      CREATE TABLE recent (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        input TEXT NOT NULL,
        used_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `)
    raw.exec(importedTable)
    for (const r of rows) raw.prepare('INSERT INTO imported VALUES (?, ?)').run(...r)
    raw.prepare('INSERT INTO highlights (book_id, chapter, verse, start_pos, end_pos, color) VALUES (43, 3, 16, 0, 5, ?)').run('#ffff00')
    raw.prepare('INSERT INTO recent (input) VALUES (?)').run('mk 3:3')
    raw.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('custom', 'kept')
    raw.close()
    return path
  }
  const JOHN_3 = { bookId: 43, startChapter: 3, startVerse: 1, endChapter: 3, endVerse: 36 }
  const highlights = (db: UserDb) => db.highlightsFor(JOHN_3).map(h => [h.verse, h.start, h.end, h.color])
  const setting = (path: string, key: string) => {
    const raw = new Database(path)
    const row = raw.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
    raw.close()
    return row?.value
  }
  const tableExists = (path: string, name: string) => {
    const raw = new Database(path)
    const row = raw.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name)
    raw.close()
    return row !== undefined
  }
  const IMPORTED = 'CREATE TABLE imported (position INTEGER PRIMARY KEY, input TEXT NOT NULL)'

  it('keeps highlights, recent entries and settings while migrating', () => {
    const path = fullOldDb(IMPORTED, [[0, 'jn 3:16']])
    const db = open(path)
    expect(db.getLesson()?.lesson.steps).toEqual([{ kind: 'passage', text: 'jn 3:16', note: '' }])
    expect(highlights(db)).toEqual([[16, 0, 5, '#ffff00']])
    expect(db.listRecent()).toEqual(['mk 3:3'])
    opened.pop()!.close()
    expect(setting(path, 'custom')).toBe('kept')
  })

  it('opening a migrated database again leaves the lesson as it is', () => {
    const path = fullOldDb(IMPORTED, [[0, 'jn 3:16'], [1, 'ps 23']])
    const first = open(path).getLesson()
    opened.pop()!.close()
    expect(open(path).getLesson()).toEqual(first)
  })

  it('a failed migration leaves the imported table, keeps everything else, and does not set the database aside', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      // No input column: reading the lines fails.
      const path = fullOldDb('CREATE TABLE imported (position INTEGER PRIMARY KEY, text TEXT NOT NULL)', [[0, 'jn 3:16']])
      const db = open(path)
      expect(highlights(db)).toEqual([[16, 0, 5, '#ffff00']])
      expect(db.listRecent()).toEqual(['mk 3:3'])
      expect(db.getLesson()).toBeNull()
      expect(error).toHaveBeenCalled()
      opened.pop()!.close()
      expect(existsSync(`${path}.bad`)).toBe(false)
      expect(tableExists(path, 'imported')).toBe(true)
      expect(setting(path, 'custom')).toBe('kept')
    } finally {
      error.mockRestore()
    }
  })
})
