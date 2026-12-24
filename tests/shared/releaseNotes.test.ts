import { describe, expect, it } from 'vitest'
import { version } from '../../package.json'
import { checkReleaseNotes, nextPatch, RELEASE_NOTES, releaseDate } from '../../src/shared/releaseNotes'

const number = (v: string) => v.split('.').reduce((n, part) => n * 1000 + Number(part), 0)

describe('release notes', () => {
  it('cover the current version, newest first, each with a date and changes', () => {
    expect(RELEASE_NOTES.map(n => n.version)).toContain(version)
    RELEASE_NOTES.forEach((n, i) => {
      expect(n.changes.length).toBeGreaterThan(0)
      expect(releaseDate(n.date)).toMatch(/^[A-Z][a-z]+ \d{1,2}, 20\d\d$/)
      if (i === 0) return
      expect(number(n.version)).toBeLessThan(number(RELEASE_NOTES[i - 1].version))
      expect(n.date <= RELEASE_NOTES[i - 1].date).toBe(true)
    })
  })

  it('stop a build of a version without notes', () => {
    const notes = [{ version: '1.2.9', date: '2026-01-01', changes: ['x'] }]
    expect(checkReleaseNotes('1.2.9', notes)).toEqual([])
    expect(checkReleaseNotes(nextPatch('1.2.9'), notes)[0]).toContain('No release notes for 1.2.10')
    expect(checkReleaseNotes('1.2.9', [{ ...notes[0], changes: [' '] }])[0]).toContain('empty')
  })

  it('show the day written, in any time zone', () => {
    expect(releaseDate('2026-12-01')).toBe('December 1, 2026')
  })
})
