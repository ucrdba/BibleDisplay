import Database from 'better-sqlite3'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { UserDb } from '../../src/main/userDb'

const opened: UserDb[] = []
const newPath = () => join(mkdtempSync(join(tmpdir(), 'notes-')), 'user.db')
const open = (path = newPath()) => {
  const db = UserDb.open(path)
  opened.push(db)
  return db
}
afterEach(() => {
  while (opened.length) opened.pop()!.close()
})
const V16 = { bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 16 }
const P1_8 = { ...V16, startVerse: 1, endVerse: 8 }

describe('NotesDb', () => {
  it('keeps notes after reopening, in Bible order', () => {
    const path = newPath()
    const db = open(path)
    const a = db.notes.save(null, V16, 'a')
    const b = db.notes.save(null, P1_8, 'b')
    opened.pop()!.close()
    expect(open(path).notes.list()).toEqual([b, a])
  })
  it('changes the text and passage, and keeps when it was written', () => {
    const { notes } = open()
    const a = notes.save(null, P1_8, 'a')
    const changed = notes.save(a.id, V16, 'better')
    expect(changed).toMatchObject({ id: a.id, span: V16, text: 'better', createdAt: a.createdAt })
    expect(notes.list()).toEqual([changed])
  })
  it('writes the note anew when the one being changed is gone', () => {
    const { notes } = open()
    notes.save(99, V16, 'kept')
    expect(notes.list().map(n => n.text)).toEqual(['kept'])
  })
  it('deletes a note and brings the same one back', () => {
    const { notes } = open()
    const a = notes.save(null, V16, 'a')
    notes.remove(a.id)
    expect(notes.list()).toEqual([])
    notes.restore(a)
    notes.restore(a)
    expect(notes.list()).toEqual([a])
  })
  it('brings in only what is not here, and changes nothing', () => {
    const { notes } = open()
    const a = notes.save(null, V16, 'a')
    const file = [{ span: V16, text: 'a \n' }, { span: V16, text: 'older' }, { span: P1_8, text: 'a' }]
    expect(notes.bringIn(file)).toEqual({ added: 2, already: 1 })
    expect(notes.bringIn(file)).toEqual({ added: 0, already: 3 })
    expect(notes.list()).toHaveLength(3)
    expect(notes.list()).toContainEqual(a)
  })
  it('brings in all of a file or none of it', () => {
    const { notes } = open()
    const broken = { span: V16, text: null as unknown as string }
    expect(() => notes.bringIn([{ span: P1_8, text: 'ok' }, broken])).toThrow()
    expect(notes.list()).toEqual([])
  })
  it('adds the table to an older settings file', () => {
    const path = newPath()
    const old = new Database(path)
    old.exec("CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL); INSERT INTO settings VALUES ('strongsOnDisplay', 'true')")
    old.close()
    const db = open(path)
    expect(db.notes.list()).toEqual([])
    expect(db.getStrongsOnDisplay()).toBe(true)
  })
})
