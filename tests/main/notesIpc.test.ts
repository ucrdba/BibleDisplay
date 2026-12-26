import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ dialog: {}, ipcMain: {}, shell: {} }))
import { noteRequests } from '../../src/main/notesIpc'
import { UserDb } from '../../src/main/userDb'
import { fakeIndex } from '../helpers/fakeIndex'

const V16 = { bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 16 }
let folder: string
let db: UserDb
let ask: ReturnType<typeof noteRequests>
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'notes-ipc-'))
  db = UserDb.open(join(folder, 'user.db'))
  ask = noteRequests(db.notes, fakeIndex)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  try {
    db.close()
  } catch {
    // Already closed by the test.
  }
})

describe('note requests', () => {
  it('saves a checked note and refuses anything else', () => {
    expect(ask.save(null, V16, 'a\r\nb')).toMatchObject({ span: V16, text: 'a\nb' })
    expect(ask.save(null, { ...V16, startVerse: 99 }, 'a')).toBeNull()
    expect(ask.save(null, V16, '  ')).toBeNull()
    expect(ask.save('1', V16, 'a')).toBeNull()
    expect(db.notes.list()).toHaveLength(1)
  })
  it('deletes and restores', () => {
    const n = ask.save(null, V16, 'a')!
    expect(ask.remove(n.id)).toBe(true)
    expect(ask.restore({ ...n, text: '' })).toBe(false)
    expect(ask.restore(n)).toBe(true)
    expect(db.notes.list()).toEqual([n])
  })
  it('says so, rather than throwing, when the database fails', () => {
    db.close()
    expect(ask.save(null, V16, 'a')).toBeNull()
    expect(ask.remove(1)).toBe(false)
  })
  it('brings in a file, and explains one it cannot', async () => {
    const path = join(folder, 'n.txt')
    writeFileSync(path, 'Bible Display notes\n\nJohn 3:16\n> hi\n\nNowhere 1\n> x\n')
    expect(await ask.bringIn(path)).toEqual({ kind: 'ok', added: 1, already: 0, unreadable: ['Nowhere 1'] })
    writeFileSync(path, 'shopping')
    expect(await ask.bringIn(path)).toEqual({ kind: 'error', message: 'This is not a Bible Display notes file.' })
    expect((await ask.bringIn(join(folder, 'missing.txt'))).kind).toBe('error')
  })
})
