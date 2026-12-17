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
