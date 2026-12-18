import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { afterEach, describe, expect, it } from 'vitest'
import { UserDb } from '../../src/main/userDb'
import { DEFAULT_LINKS } from '../../src/shared/resourceLinks'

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

const HUB = { id: 'hub', name: 'Bible Hub', url: 'https://biblehub.com/{book}/{chapter}.htm', follows: true }

describe('UserDb links', () => {
  it('has the ready-made links until a list is saved', () => {
    expect(open(newPath()).getLinks()).toEqual(DEFAULT_LINKS)
  })

  it('keeps the saved list, even an empty one, across restarts', () => {
    const path = newPath()
    const db = open(path)
    expect(db.setLinks([HUB])).toEqual([HUB])
    db.close()
    opened.pop()
    expect(open(path).getLinks()).toEqual([HUB])
    open(path).setLinks([])
    expect(open(path).getLinks()).toEqual([])
  })

  it('cleans what it saves and reads', () => {
    const path = newPath()
    expect(open(path).setLinks([HUB, { id: 'bad', name: 'Bad', url: 'file:///C:/x', follows: false }])).toEqual([HUB])
    const raw = new Database(path)
    raw.prepare("UPDATE settings SET value = 'not json' WHERE key = 'links'").run()
    raw.close()
    expect(open(path).getLinks()).toEqual(DEFAULT_LINKS)
  })
})
