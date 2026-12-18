import Database from 'better-sqlite3'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { UserDb } from '../../src/main/userDb'
import { emptyPopouts } from '../../src/shared/popouts'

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

function writeSetting(path: string, key: string, value: string) {
  const raw = new Database(path)
  raw.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value)
  raw.close()
}

describe('UserDb pop-outs', () => {
  it('starts with nothing popped out', () => {
    expect(open(newPath()).getPopouts()).toEqual(emptyPopouts())
  })

  it('keeps whether a section is popped out apart from where its window was', () => {
    const path = newPath()
    const db = open(path)
    db.setPopoutBounds('commentary', { x: 10, y: 20, width: 460, height: 640 })
    db.setPopoutOpen('commentary', true)
    db.setPopoutOpen('maps', true)
    db.setPopoutOpen('maps', false)
    db.close()
    opened.pop()
    const s = open(path).getPopouts()
    expect(s.commentary).toEqual({ open: true, bounds: { x: 10, y: 20, width: 460, height: 640 } })
    expect(s.maps).toEqual({ open: false, bounds: null })
  })

  it('bringing a section back keeps its place for next time', () => {
    const db = open(newPath())
    db.setPopoutOpen('strongs', true)
    db.setPopoutBounds('strongs', { x: 1, y: 2, width: 300, height: 400 })
    db.setPopoutOpen('strongs', false)
    expect(db.getPopouts().strongs).toEqual({ open: false, bounds: { x: 1, y: 2, width: 300, height: 400 } })
  })

  it('treats damaged settings as nothing popped out', () => {
    const path = newPath()
    open(path).close()
    opened.pop()
    for (const bad of ['{not json', 'null', '[]', '"x"']) {
      writeSetting(path, 'popouts', bad)
      expect(open(path).getPopouts()).toEqual(emptyPopouts())
    }
  })
})
