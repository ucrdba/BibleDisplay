import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { UserDb } from '../../src/main/userDb'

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

describe('UserDb verse start corrections', () => {
  it('keeps corrections per recording across restarts, replaces them, and removes them', () => {
    const path = newPath()
    const db = open(path)
    expect(db.getVerseFixes('librivox|John 3')).toEqual({})
    db.setVerseFix('librivox|John 3', 16, 120.5)
    db.setVerseFix('librivox|John 3', 17, 130)
    db.setVerseFix('own|John 03.mp3|5', 16, 99)
    db.setVerseFix('librivox|John 3', 16, 121)
    db.close()
    opened.pop()
    const again = open(path)
    expect(again.getVerseFixes('librivox|John 3')).toEqual({ 16: 121, 17: 130 })
    expect(again.getVerseFixes('own|John 03.mp3|5')).toEqual({ 16: 99 })
    again.setVerseFix('librivox|John 3', 17, null)
    expect(again.getVerseFixes('librivox|John 3')).toEqual({ 16: 121 })
  })
})
