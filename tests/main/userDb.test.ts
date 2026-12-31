import Database from 'better-sqlite3'
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { UserDb } from '../../src/main/userDb'
import { DEFAULT_AUDIO_PREFS } from '../../src/shared/audio'
import { PANEL_NAMES } from '../../src/shared/panels'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import { DEFAULT_STYLES } from '../../src/shared/styles'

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

const JOHN_3 = { bookId: 43, startChapter: 3, startVerse: 1, endChapter: 3, endVerse: 36 }
const brief = (db: UserDb) => db.highlightsFor(JOHN_3).map(h => [h.verse, h.start, h.end, h.color])

describe('UserDb styles', () => {
  it('starts with default styles', () => {
    expect(open(newPath()).getStyles()).toEqual(DEFAULT_STYLES)
  })

  it('saves styles and keeps them after reopening', () => {
    const path = newPath()
    const db = open(path)
    db.setStyles({ ...DEFAULT_STYLES, jesusColor: '#cc0000', scale: 1.5, empty: 'blank' })
    db.close()
    opened.pop()
    const again = open(path).getStyles()
    expect(again.jesusColor).toBe('#cc0000')
    expect(again.scale).toBe(1.5)
    expect(again.empty).toBe('blank')
  })

  it('replaces a corrupt file with a fresh one and keeps the old one as .bad', () => {
    const path = newPath()
    writeFileSync(path, 'this is not a database, just some text that is long enough to be read')
    const db = open(path)
    expect(existsSync(`${path}.bad`)).toBe(true)
    expect(db.getStyles()).toEqual(DEFAULT_STYLES)
  })
})

describe('UserDb highlights', () => {
  it('adds highlights and returns only those in the span', () => {
    const db = open(newPath())
    db.addHighlights(
      [
        { bookId: 43, chapter: 3, verse: 16, start: 0, end: 10 },
        { bookId: 43, chapter: 3, verse: 17, start: 4, end: 8 },
        { bookId: 43, chapter: 4, verse: 1, start: 0, end: 5 },
        { bookId: 43, chapter: 3, verse: 18, start: 5, end: 5 },
      ],
      '#ffd84a',
    )
    expect(brief(db)).toEqual([
      [16, 0, 10, '#ffd84a'],
      [17, 4, 8, '#ffd84a'],
    ])
  })

  it('removes only the selected part of a highlight', () => {
    const db = open(newPath())
    db.addHighlights([{ bookId: 43, chapter: 3, verse: 16, start: 0, end: 20 }], 'gold')
    db.removeHighlights([{ bookId: 43, chapter: 3, verse: 16, start: 5, end: 10 }])
    expect(brief(db)).toEqual([
      [16, 0, 5, 'gold'],
      [16, 10, 20, 'gold'],
    ])
  })

  it('removes a highlight completely when the selection covers it', () => {
    const db = open(newPath())
    db.addHighlights([{ bookId: 43, chapter: 3, verse: 16, start: 3, end: 8 }], 'gold')
    db.removeHighlights([{ bookId: 43, chapter: 3, verse: 16, start: 0, end: 30 }])
    expect(brief(db)).toEqual([])
  })
})

describe('UserDb bold and underline', () => {
  const at = (start: number, end: number, verse = 16) => ({ bookId: 43, chapter: 3, verse, start, end })
  const marks = (db: UserDb) => db.wordMarksFor(JOHN_3).map(m => [m.verse, m.start, m.end, m.kind])

  it('puts each on and takes it off again, without touching the other or the color', () => {
    const db = open(newPath())
    db.addHighlights([at(0, 10)], 'gold')
    db.toggleWordMark([at(0, 10)], 'bold')
    db.toggleWordMark([at(0, 10)], 'underline')
    expect(marks(db)).toEqual([[16, 0, 10, 'bold'], [16, 0, 10, 'underline']])
    db.toggleWordMark([at(0, 10)], 'bold')
    expect(marks(db)).toEqual([[16, 0, 10, 'underline']])
    expect(brief(db)).toEqual([[16, 0, 10, 'gold']])
  })

  it('marks everything when only some of the words have it, then takes it all off', () => {
    const db = open(newPath())
    db.toggleWordMark([at(4, 8)], 'bold')
    const across = [at(0, 20), at(0, 5, 17)]
    db.toggleWordMark(across, 'bold')
    expect(marks(db)).toEqual([[16, 0, 20, 'bold'], [17, 0, 5, 'bold']])
    db.toggleWordMark(across, 'bold')
    expect(marks(db)).toEqual([])
  })

  it('takes it off part of the words, and counts pieces side by side as one', () => {
    const db = open(newPath())
    db.toggleWordMark([at(0, 20)], 'underline')
    db.toggleWordMark([at(5, 10)], 'underline')
    expect(marks(db)).toEqual([[16, 0, 5, 'underline'], [16, 10, 20, 'underline']])
    db.toggleWordMark([at(5, 10)], 'underline')
    db.toggleWordMark([at(2, 18)], 'underline')
    expect(marks(db)).toEqual([[16, 0, 2, 'underline'], [16, 18, 20, 'underline']])
  })

  it('goes with the color when all is removed, only from the chosen words', () => {
    const db = open(newPath())
    db.addHighlights([at(0, 20)], 'gold')
    db.toggleWordMark([at(0, 20)], 'bold')
    db.toggleWordMark([at(0, 20)], 'underline')
    db.removeHighlights([at(5, 20)])
    expect(brief(db)).toEqual([[16, 0, 5, 'gold']])
    expect(marks(db)).toEqual([[16, 0, 5, 'bold'], [16, 0, 5, 'underline']])
  })

  it('is there after reopening', () => {
    const path = newPath()
    const db = open(path)
    db.toggleWordMark([at(0, 3)], 'bold')
    db.close()
    opened.pop()
    expect(marks(open(path))).toEqual([[16, 0, 3, 'bold']])
  })
})

describe('UserDb recent inputs', () => {
  it('clears the whole list and keeps working afterwards', () => {
    const db = open(newPath())
    db.addRecent('jn 3:16')
    db.addRecent('ps 23')
    db.clearRecent()
    expect(db.listRecent()).toEqual([])
    db.addRecent('rom 5:8')
    expect(db.listRecent()).toEqual(['rom 5:8'])
  })

  it('lists newest first, removes duplicates, and keeps 50', () => {
    const db = open(newPath())
    for (let i = 1; i <= 52; i++) db.addRecent(`jn 3:${i}`)
    db.addRecent('  jn 3:5  ')
    db.addRecent('   ')
    const list = db.listRecent()
    expect(list).toHaveLength(50)
    expect(list[0]).toBe('jn 3:5')
    expect(list[1]).toBe('jn 3:52')
    expect(list.filter(x => x === 'jn 3:5')).toHaveLength(1)
    expect(list).not.toContain('jn 3:1')
  })

  it('puts another list in place of this one, in its order', () => {
    const db = open(newPath())
    db.addRecent('jn 3:16')
    db.replaceRecent(['ps 1', 'ps 23', 'ps 100'])
    expect(db.listRecent()).toEqual(['ps 1', 'ps 23', 'ps 100'])
    db.addRecent('rom 5:8')
    expect(db.listRecent()[0]).toBe('rom 5:8')
  })

  it('removes recent entries by text', () => {
    const db = open(newPath())
    for (const s of ['jn 3:16', 'ps 23', 'rom 8:28']) db.addRecent(s)
    db.removeRecent(['ps 23', 'not there'])
    expect(db.listRecent()).toEqual(['rom 8:28', 'jn 3:16'])
  })
})

describe('UserDb display monitor', () => {
  it('starts as automatic and remembers a choice across reopening', () => {
    const path = newPath()
    const db = open(path)
    expect(db.getDisplayMonitorId()).toBeNull()
    db.setDisplayMonitorId(42)
    db.close()
    opened.pop()
    const again = open(path)
    expect(again.getDisplayMonitorId()).toBe(42)
    again.setDisplayMonitorId(null)
    expect(again.getDisplayMonitorId()).toBeNull()
  })
})

/** Writes a raw settings row, as an older or damaged file might hold it. */
function writeSetting(path: string, key: string, value: string) {
  const raw = new Database(path)
  raw.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value)
  raw.close()
}

describe('UserDb damaged settings', () => {
  it('reads a damaged display monitor as automatic', () => {
    const path = newPath()
    open(path).close()
    opened.pop()
    writeSetting(path, 'displayMonitor', '{not json')
    expect(open(path).getDisplayMonitorId()).toBeNull()
  })

  it('remembers where the display window was, and ignores damaged values', () => {
    const path = newPath()
    const bounds = { x: -50, y: 20, width: 800, height: 450 }
    const db = open(path)
    expect(db.getDisplayWindowBounds()).toBeNull()
    db.setDisplayWindowBounds(bounds)
    expect(db.getDisplayWindowBounds()).toEqual(bounds)
    for (const bad of ['{not json', 'null', '{"x":1,"y":2,"width":"a","height":4}', '{"x":1,"y":2,"width":0,"height":4}']) {
      writeSetting(path, 'displayWindow', bad)
      expect(open(path).getDisplayWindowBounds()).toBeNull()
    }
  })

  it("ignores the old layout's folded Strong's panel", () => {
    const path = newPath()
    open(path).close()
    opened.pop()
    writeSetting(path, 'strongsPanelCollapsed', 'true')
    expect(open(path).getPanelCollapsed('strongs')).toBe(false)
  })
})

describe('UserDb panel collapse', () => {
  it('starts expanded and remembers each panel separately across reopening', () => {
    const path = newPath()
    const db = open(path)
    expect(db.getPanelCollapsed('find')).toBe(false)
    expect(db.getPanelCollapsed('browse')).toBe(false)
    db.setPanelCollapsed('browse', true)
    db.close()
    opened.pop()
    const again = open(path)
    expect(again.getPanelCollapsed('browse')).toBe(true)
    expect(again.getPanelCollapsed('find')).toBe(false)
    again.setPanelCollapsed('find', true)
    again.setPanelCollapsed('browse', false)
    expect(again.getPanelCollapsed('find')).toBe(true)
    expect(again.getPanelCollapsed('browse')).toBe(false)
  })

  it("remembers the Strong's panel separately", () => {
    const path = newPath()
    const db = open(path)
    expect(db.getPanelCollapsed('strongs')).toBe(false)
    db.setPanelCollapsed('strongs', true)
    db.close()
    opened.pop()
    const again = open(path)
    expect(again.getPanelCollapsed('strongs')).toBe(true)
    expect(again.getPanelCollapsed('find')).toBe(false)
  })

  it('starts with the Maps section open and remembers it', () => {
    const path = newPath()
    const db = open(path)
    expect(db.getPanelCollapsed('maps')).toBe(false)
    db.setPanelCollapsed('maps', true)
    db.close()
    opened.pop()
    expect(open(path).getPanelCollapsed('maps')).toBe(true)
  })

})

describe('UserDb study window', () => {
  it('folds only the My Work, Notes, Dictionary, Topics and Harmony sections the first time', () => {
    const db = open(newPath())
    expect(PANEL_NAMES.filter(p => db.getPanelCollapsed(p))).toEqual(['lists', 'notes', 'dictionary', 'topics', 'harmony'])
    db.setPanelCollapsed('lists', false)
    expect(db.getPanelCollapsed('lists')).toBe(false)
  })

  it('starts with the defaults and remembers changes across reopening', () => {
    const path = newPath()
    const db = open(path)
    expect(db.getStudyPrefs()).toEqual(DEFAULT_STUDY_PREFS)
    const changed = { ...DEFAULT_STUDY_PREFS, theme: 'dark' as const, chapter: { bookId: 43, chapter: 3 } }
    db.setStudyPrefs(changed)
    db.close()
    opened.pop()
    expect(open(path).getStudyPrefs()).toEqual(changed)
  })

  it('falls back to defaults when the stored value is damaged', () => {
    const path = newPath()
    open(path).close()
    opened.pop()
    const raw = new Database(path)
    raw.prepare("INSERT INTO settings (key, value) VALUES ('study', '{nope')").run()
    raw.close()
    expect(open(path).getStudyPrefs()).toEqual(DEFAULT_STUDY_PREFS)
  })
})

describe('UserDb search prefs', () => {
  it('starts with All words / Whole Bible and remembers changes across reopening', () => {
    const path = newPath()
    const db = open(path)
    expect(db.getSearchPrefs()).toEqual({ mode: 'all', scope: 'bible' })
    db.setSearchPrefs({ mode: 'regex', scope: 'book:43' })
    db.close()
    opened.pop()
    expect(open(path).getSearchPrefs()).toEqual({ mode: 'regex', scope: 'book:43' })
  })

  it('falls back to defaults when the stored value is damaged', () => {
    const path = newPath()
    open(path).close()
    opened.pop()
    const raw = new Database(path)
    raw.prepare("INSERT INTO settings (key, value) VALUES ('search', 'not json')").run()
    raw.close()
    expect(open(path).getSearchPrefs()).toEqual({ mode: 'all', scope: 'bible' })
  })
})

describe("UserDb Strong's on display", () => {
  it('starts off and remembers the choice across reopening', () => {
    const path = newPath()
    const db = open(path)
    expect(db.getStrongsOnDisplay()).toBe(false)
    db.setStrongsOnDisplay(true)
    db.close()
    opened.pop()
    const again = open(path)
    expect(again.getStrongsOnDisplay()).toBe(true)
    again.setStrongsOnDisplay(false)
    expect(again.getStrongsOnDisplay()).toBe(false)
  })
})

describe('audio settings', () => {
  it('starts with the defaults and keeps what is saved', () => {
    const db = open(newPath())
    expect(db.getAudioPrefs()).toEqual(DEFAULT_AUDIO_PREFS)
    const prefs = { ...DEFAULT_AUDIO_PREFS, preferred: 'own' as const, ownFolder: 'C:\\Audio', ownName: 'Scourby', speed: 1.25 as const, volume: 35 }
    db.setAudioPrefs(prefs)
    expect(db.getAudioPrefs()).toEqual(prefs)
  })
})
