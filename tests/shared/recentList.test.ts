import { describe, expect, it } from 'vitest'
import { parseLesson } from '../../src/shared/lesson'
import { readRecentFile, recentFileText } from '../../src/shared/recentList'
import { createIndex } from '../../src/shared/bibleIndex'
import { COUNTS } from '../helpers/fakeControlApi'

const bible = createIndex(COUNTS)

describe('Recent as a file', () => {
  it('comes back the same, in the same order', () => {
    const items = ['Gen 1:3, Gen 1:5', 'jn 3:16', 'ps 23']
    expect(readRecentFile(recentFileText(items), bible)).toEqual({ items, over: 0, unreadable: 0 })
  })

  it('opens as a lesson too, one step per line', () => {
    expect(parseLesson(recentFileText(['jn 3:16', 'ps 23'])).steps).toHaveLength(2)
  })

  it('counts lines without a verse, and passes over blank lines and what belongs to a lesson', () => {
    const r = readRecentFile('Lesson: Love\n# mine\n\njn 3:16\r\n> say jn 3:17\nshopping\n  ps 23  \njn 3:16', bible)
    expect(r).toEqual({ items: ['jn 3:16', 'ps 23'], over: 0, unreadable: 1 })
  })

  it('keeps the first 50', () => {
    const lines = Array.from({ length: 53 }, (_, i) => `ps ${i + 1}`)
    const r = readRecentFile(lines.join('\n'), bible)
    expect(r.items).toEqual(lines.slice(0, 50))
    expect(r.over).toBe(3)
  })
})
