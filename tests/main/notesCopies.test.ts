import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { copyName, localDay, writeDailyCopy } from '../../src/main/notesCopies'
import type { VerseNote } from '../../src/shared/notes'

const dir = () => join(mkdtempSync(join(tmpdir(), 'copies-')), 'Notes copies')
const span = { bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 16 }
const notes = (text: string): VerseNote[] => [{ id: 1, span, text, createdAt: '', changedAt: '' }]
const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`

describe('the automatic copies', () => {
  it('names the day by the clock on the wall', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
    expect(copyName('2026-01-05')).toBe('Bible Display notes 2026-01-05.txt')
  })
  it('makes one a day and leaves it as it was', () => {
    const d = dir()
    writeDailyCopy(d, notes('morning'), day(1))
    writeDailyCopy(d, notes('evening'), day(1))
    expect(readdirSync(d)).toEqual([copyName(day(1))])
    expect(readFileSync(join(d, copyName(day(1))), 'utf8')).toContain('> morning')
  })
  it('keeps the 10 newest and touches no other file', () => {
    const d = dir()
    writeDailyCopy(d, notes('x'), day(1))
    writeFileSync(join(d, 'mine.txt'), 'mine')
    for (let n = 2; n <= 12; n++) writeDailyCopy(d, notes('x'), day(n))
    expect(readdirSync(d).sort()).toEqual([...Array.from({ length: 10 }, (_, i) => copyName(day(i + 3))), 'mine.txt'])
  })
  it('does nothing without notes', () => {
    const d = dir()
    writeDailyCopy(d, [], day(1))
    expect(existsSync(d)).toBe(false)
  })
})
