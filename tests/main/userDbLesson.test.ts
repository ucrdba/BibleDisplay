import Database from 'better-sqlite3'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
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
