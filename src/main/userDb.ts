import Database from 'better-sqlite3'
import { existsSync, renameSync, rmSync } from 'node:fs'
import { RECENT_LIMIT } from '../shared/recentList'
import { normalizeAudioPrefs, type AudioPrefs } from '../shared/audio'
import type { VerseFixes } from '../shared/verseStarts'
import { normalizeKeptLesson, type KeptLesson } from '../shared/lesson'
import { FOLDED_AT_FIRST, type PanelName } from '../shared/panels'
import { emptyPopouts, normalizePopouts, type PopoutBounds, type PopoutPanel, type PopoutState } from '../shared/popouts'
import { normalizeMemory, type MemoryVerse } from '../shared/memory'
import { normalizePlan, type ReadingPlan } from '../shared/readingPlan'
import { DEFAULT_SEARCH_PREFS, normalizeSearchPrefs, type SearchPrefs } from '../shared/search'
import { DEFAULT_LINKS, normalizeLinks, type ResourceLink } from '../shared/resourceLinks'
import { normalizeStudyPrefs, type StudyPrefs } from '../shared/studyPrefs'
import { normalizeStyles, type Styles } from '../shared/styles'
import type { Highlight, VerseRange, VerseSpan, WordMark, WordMarkKind } from '../shared/types'
import { covered } from '../shared/wordMarks'
import { NOTES_SCHEMA, NotesDb } from './notesDb'
import type { Rect } from './placeDisplay'

export type StoredHighlight = Highlight & { chapter: number; verse: number }
export type StoredWordMark = WordMark & { chapter: number; verse: number }


const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS highlights (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL,
  chapter INTEGER NOT NULL,
  verse INTEGER NOT NULL,
  start_pos INTEGER NOT NULL,
  end_pos INTEGER NOT NULL,
  color TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS highlights_verse ON highlights (book_id, chapter, verse);
CREATE TABLE IF NOT EXISTS word_marks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL,
  chapter INTEGER NOT NULL,
  verse INTEGER NOT NULL,
  start_pos INTEGER NOT NULL,
  end_pos INTEGER NOT NULL,
  kind TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS word_marks_verse ON word_marks (book_id, chapter, verse);
CREATE TABLE IF NOT EXISTS recent (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  input TEXT NOT NULL,
  used_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS verse_time_fixes (
  fix_key TEXT NOT NULL,
  verse INTEGER NOT NULL,
  seconds REAL NOT NULL,
  PRIMARY KEY (fix_key, verse)
);
`

function readMemory(text: string): MemoryVerse[] | null {
  try {
    return normalizeMemory(JSON.parse(text))
  } catch {
    return null
  }
}

function connect(path: string): Database.Database {
  let db: Database.Database | undefined
  try {
    db = new Database(path)
    const check = db.pragma('quick_check', { simple: true })
    if (check !== 'ok') throw new Error(`quick_check: ${String(check)}`)
    db.exec(SCHEMA + NOTES_SCHEMA)
    // A failed move must not set the whole database aside: the imported table stays for a later try.
    try {
      moveImportedList(db)
    } catch (e) {
      console.error('Could not move the Imported list into a lesson:', e)
    }
    return db
  } catch (e) {
    db?.close()
    throw e
  }
}

/** Older versions kept one imported verse list; it becomes the open lesson, once. */
function moveImportedList(db: Database.Database): void {
  const table = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'imported'").get()
  if (!table) return
  db.transaction(() => {
    const kept = db.prepare('SELECT 1 FROM settings WHERE key = ?').get('lesson')
    const lines = (db.prepare('SELECT input FROM imported ORDER BY position').all() as { input: string }[]).map(r => r.input)
    if (!kept && lines.length > 0) {
      const lesson: KeptLesson = {
        lesson: { title: 'Imported list', opening: '', steps: lines.map(text => ({ kind: 'passage', text, note: '' })) },
        path: null,
        dirty: false,
      }
      db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('lesson', JSON.stringify(lesson))
    }
    db.exec('DROP TABLE imported')
  })()
}

const PANEL_KEYS: Record<PanelName, string> = {
  find: 'findColumnCollapsed',
  study: 'studyColumnCollapsed',
  browse: 'browseSectionCollapsed',
  search: 'searchSectionCollapsed',
  lists: 'listsSectionCollapsed',
  strongs: 'strongsSectionCollapsed',
  crossrefs: 'crossrefsSectionCollapsed',
  notes: 'notesSectionCollapsed',
  commentary: 'commentarySectionCollapsed',
  dictionary: 'dictionarySectionCollapsed',
  topics: 'topicsSectionCollapsed',
  display: 'displaySectionCollapsed',
  maps: 'mapsSectionCollapsed',
  harmony: 'harmonySectionCollapsed',
}

export class UserDb {
  /** The teacher's notes on verses. */
  readonly notes: NotesDb

  private constructor(private readonly db: Database.Database) {
    this.notes = new NotesDb(db)
  }

  static open(path: string): UserDb {
    try {
      return new UserDb(connect(path))
    } catch {
      const bad = `${path}.bad`
      rmSync(bad, { force: true })
      if (existsSync(path)) renameSync(path, bad)
      return new UserDb(connect(path))
    }
  }

  getStyles(): Styles {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('styles') as { value: string } | undefined
    if (!row) return normalizeStyles(undefined)
    try {
      return normalizeStyles(JSON.parse(row.value))
    } catch {
      return normalizeStyles(undefined)
    }
  }

  setStyles(styles: Styles): void {
    this.db
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('styles', JSON.stringify(normalizeStyles(styles)))
  }

  highlightsFor(span: VerseSpan): StoredHighlight[] {
    return this.db
      .prepare(
        `SELECT id, chapter, verse, start_pos AS start, end_pos AS end, color FROM highlights
         WHERE book_id = ? AND chapter * 1000 + verse BETWEEN ? AND ? ORDER BY id`,
      )
      .all(
        span.bookId,
        span.startChapter * 1000 + span.startVerse,
        span.endChapter * 1000 + span.endVerse,
      ) as StoredHighlight[]
  }

  addHighlights(ranges: VerseRange[], color: string): void {
    const insert = this.db.prepare(
      'INSERT INTO highlights (book_id, chapter, verse, start_pos, end_pos, color) VALUES (?, ?, ?, ?, ?, ?)',
    )
    this.db.transaction(() => {
      for (const r of ranges) if (r.end > r.start) insert.run(r.bookId, r.chapter, r.verse, r.start, r.end, color)
    })()
  }

  /** Takes the color, bold and underline off the words. */
  removeHighlights(ranges: VerseRange[]): void {
    const find = this.db.prepare(
      `SELECT id, start_pos AS start, end_pos AS end, color FROM highlights
       WHERE book_id = ? AND chapter = ? AND verse = ? AND start_pos < ? AND end_pos > ?`,
    )
    const del = this.db.prepare('DELETE FROM highlights WHERE id = ?')
    const insert = this.db.prepare(
      'INSERT INTO highlights (book_id, chapter, verse, start_pos, end_pos, color) VALUES (?, ?, ?, ?, ?, ?)',
    )
    this.db.transaction(() => {
      for (const r of ranges) {
        const hits = find.all(r.bookId, r.chapter, r.verse, r.end, r.start) as Highlight[]
        for (const h of hits) {
          del.run(h.id)
          if (h.start < r.start) insert.run(r.bookId, r.chapter, r.verse, h.start, r.start, h.color)
          if (r.end < h.end) insert.run(r.bookId, r.chapter, r.verse, r.end, h.end, h.color)
        }
        this.cutMarks(r, 'bold')
        this.cutMarks(r, 'underline')
      }
    })()
  }

  wordMarksFor(span: VerseSpan): StoredWordMark[] {
    return this.db
      .prepare(
        `SELECT chapter, verse, start_pos AS start, end_pos AS end, kind FROM word_marks
         WHERE book_id = ? AND chapter * 1000 + verse BETWEEN ? AND ? ORDER BY id`,
      )
      .all(
        span.bookId,
        span.startChapter * 1000 + span.startVerse,
        span.endChapter * 1000 + span.endVerse,
      ) as StoredWordMark[]
  }

  /** Marks all the words, or, when every one of them has the mark already, takes it off. */
  toggleWordMark(ranges: VerseRange[], kind: WordMarkKind): void {
    const real = ranges.filter(r => r.end > r.start)
    this.db.transaction(() => {
      const on = !real.every(r => covered(r, this.marksAt(r), kind))
      for (const r of real) {
        this.cutMarks(r, kind)
        if (on) this.addMark(r, r.start, r.end, kind)
      }
    })()
  }

  private marksAt(r: VerseRange): WordMark[] {
    return this.wordMarksFor({ bookId: r.bookId, startChapter: r.chapter, startVerse: r.verse, endChapter: r.chapter, endVerse: r.verse })
  }

  private addMark(r: VerseRange, start: number, end: number, kind: WordMarkKind): void {
    this.db
      .prepare('INSERT INTO word_marks (book_id, chapter, verse, start_pos, end_pos, kind) VALUES (?, ?, ?, ?, ?, ?)')
      .run(r.bookId, r.chapter, r.verse, start, end, kind)
  }

  /** Takes one mark off the range; what sticks out on either side keeps it. */
  private cutMarks(r: VerseRange, kind: WordMarkKind): void {
    const hits = this.db
      .prepare(
        `SELECT id, start_pos AS start, end_pos AS end FROM word_marks
         WHERE book_id = ? AND chapter = ? AND verse = ? AND kind = ? AND start_pos < ? AND end_pos > ?`,
      )
      .all(r.bookId, r.chapter, r.verse, kind, r.end, r.start) as { id: number; start: number; end: number }[]
    for (const m of hits) {
      this.db.prepare('DELETE FROM word_marks WHERE id = ?').run(m.id)
      if (m.start < r.start) this.addMark(r, m.start, r.start, kind)
      if (r.end < m.end) this.addMark(r, r.end, m.end, kind)
    }
  }

  addRecent(input: string): void {
    const text = input.trim()
    if (!text) return
    this.db.transaction(() => {
      this.db.prepare('DELETE FROM recent WHERE input = ?').run(text)
      this.db.prepare('INSERT INTO recent (input) VALUES (?)').run(text)
      this.db
        .prepare('DELETE FROM recent WHERE id NOT IN (SELECT id FROM recent ORDER BY id DESC LIMIT ?)')
        .run(RECENT_LIMIT)
    })()
  }

  clearRecent(): void {
    this.db.prepare('DELETE FROM recent').run()
  }

  /** In one step, so a failure leaves the old list. */
  replaceRecent(inputs: string[]): void {
    this.db.transaction(() => {
      this.clearRecent()
      // The last one added is shown first.
      for (const input of [...inputs].reverse()) this.addRecent(input)
    })()
  }

  listRecent(): string[] {
    const rows = this.db.prepare('SELECT input FROM recent ORDER BY id DESC LIMIT ?').all(RECENT_LIMIT) as {
      input: string
    }[]
    return rows.map(r => r.input)
  }

  removeRecent(inputs: string[]): void {
    const del = this.db.prepare('DELETE FROM recent WHERE input = ?')
    this.db.transaction(() => {
      for (const input of inputs) del.run(input)
    })()
  }

  getDisplayMonitorId(): number | null {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('displayMonitor') as { value: string } | undefined
    if (!row) return null
    try {
      const n: unknown = JSON.parse(row.value)
      return typeof n === 'number' && Number.isInteger(n) ? n : null
    } catch {
      return null
    }
  }

  /** Where the user last left the display as an ordinary window. */
  getDisplayWindowBounds(): Rect | null {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('displayWindow') as { value: string } | undefined
    if (!row) return null
    try {
      const { x, y, width, height } = JSON.parse(row.value) as Record<string, unknown>
      const int = (n: unknown): n is number => Number.isInteger(n)
      return int(x) && int(y) && int(width) && int(height) && width > 0 && height > 0 ? { x, y, width, height } : null
    } catch {
      return null
    }
  }

  setDisplayWindowBounds(bounds: Rect): void {
    this.db
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('displayWindow', JSON.stringify(bounds))
  }

  /** Which sections are in their own windows, and where each window last was. */
  getPopouts(): PopoutState {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('popouts') as { value: string } | undefined
    if (!row) return emptyPopouts()
    try {
      return normalizePopouts(JSON.parse(row.value))
    } catch {
      return emptyPopouts()
    }
  }

  setPopoutOpen(panel: PopoutPanel, open: boolean): void {
    const s = this.getPopouts()
    s[panel] = { ...s[panel], open }
    this.savePopouts(s)
  }

  setPopoutBounds(panel: PopoutPanel, bounds: PopoutBounds): void {
    const s = this.getPopouts()
    s[panel] = { ...s[panel], bounds }
    this.savePopouts(s)
  }

  private savePopouts(s: PopoutState): void {
    this.db
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('popouts', JSON.stringify(s))
  }

  setDisplayMonitorId(id: number | null): void {
    this.db
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('displayMonitor', JSON.stringify(id))
  }

  getPanelCollapsed(panel: PanelName): boolean {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(PANEL_KEYS[panel]) as { value: string } | undefined
    return row ? row.value === 'true' : FOLDED_AT_FIRST.includes(panel)
  }

  setPanelCollapsed(panel: PanelName, collapsed: boolean): void {
    this.db
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(PANEL_KEYS[panel], JSON.stringify(collapsed))
  }

  getStrongsOnDisplay(): boolean {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('strongsOnDisplay') as { value: string } | undefined
    return row?.value === 'true'
  }

  setStrongsOnDisplay(on: boolean): void {
    this.db
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('strongsOnDisplay', JSON.stringify(on))
  }

  getStudyPrefs(): StudyPrefs {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('study') as { value: string } | undefined
    if (!row) return normalizeStudyPrefs(null)
    try {
      return normalizeStudyPrefs(JSON.parse(row.value))
    } catch {
      return normalizeStudyPrefs(null)
    }
  }

  setStudyPrefs(prefs: StudyPrefs): void {
    this.db
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('study', JSON.stringify(normalizeStudyPrefs(prefs)))
  }

  /** The online resource links: the ready-made ones until a list has been saved (an empty list stays empty). */
  getLinks(): ResourceLink[] {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('links') as { value: string } | undefined
    const ready = () => DEFAULT_LINKS.map(l => ({ ...l }))
    if (!row) return ready()
    try {
      return normalizeLinks(JSON.parse(row.value))
    } catch {
      return ready()
    }
  }

  /** Saves the links, cleaned; returns what was saved. */
  setLinks(raw: unknown): ResourceLink[] {
    const links = normalizeLinks(raw)
    this.db
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('links', JSON.stringify(links))
    return links
  }

  getAudioPrefs(): AudioPrefs {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('audio') as { value: string } | undefined
    if (!row) return normalizeAudioPrefs(null)
    try {
      return normalizeAudioPrefs(JSON.parse(row.value))
    } catch {
      return normalizeAudioPrefs(null)
    }
  }

  setAudioPrefs(prefs: AudioPrefs): void {
    this.db
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('audio', JSON.stringify(normalizeAudioPrefs(prefs)))
  }

  /** The user's corrected verse starts for one recording of a chapter (see librivoxFixKey and ownFixKey). */
  getVerseFixes(fixKey: string): VerseFixes {
    const rows = this.db.prepare('SELECT verse, seconds FROM verse_time_fixes WHERE fix_key = ?').all(fixKey) as {
      verse: number
      seconds: number
    }[]
    return Object.fromEntries(rows.map(r => [r.verse, r.seconds]))
  }

  /** Saves a corrected start for a verse; null goes back to the automatic one. */
  setVerseFix(fixKey: string, verse: number, seconds: number | null): void {
    if (seconds === null) {
      this.db.prepare('DELETE FROM verse_time_fixes WHERE fix_key = ? AND verse = ?').run(fixKey, verse)
      return
    }
    this.db
      .prepare(
        `INSERT INTO verse_time_fixes (fix_key, verse, seconds) VALUES (?, ?, ?)
         ON CONFLICT (fix_key, verse) DO UPDATE SET seconds = excluded.seconds`,
      )
      .run(fixKey, verse, seconds)
  }

  getSearchPrefs(): SearchPrefs {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('search') as { value: string } | undefined
    if (!row) return { ...DEFAULT_SEARCH_PREFS }
    try {
      return normalizeSearchPrefs(JSON.parse(row.value))
    } catch {
      return { ...DEFAULT_SEARCH_PREFS }
    }
  }

  setSearchPrefs(prefs: SearchPrefs): void {
    this.db
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('search', JSON.stringify(normalizeSearchPrefs(prefs)))
  }

  getLesson(): KeptLesson | null {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('lesson') as { value: string } | undefined
    if (!row) return null
    try {
      return normalizeKeptLesson(JSON.parse(row.value))
    } catch {
      return null
    }
  }

  setLesson(kept: KeptLesson | null): void {
    const value = normalizeKeptLesson(kept)
    if (!value) {
      this.db.prepare('DELETE FROM settings WHERE key = ?').run('lesson')
      return
    }
    this.db
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('lesson', JSON.stringify(value))
  }

  /** The reading plan being followed; null when there is none or it cannot be read (what is kept is left alone then). */
  getPlan(): ReadingPlan | null {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('readingPlan') as { value: string } | undefined
    if (!row) return null
    try {
      return normalizePlan(JSON.parse(row.value))
    } catch {
      return null
    }
  }

  setPlan(raw: unknown): void {
    const plan = normalizePlan(raw)
    if (!plan) throw new Error('Not a reading plan')
    this.db
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('readingPlan', JSON.stringify(plan))
  }

  /** The verses being learned; none when what was kept cannot be read. */
  getMemory(): MemoryVerse[] {
    const text = this.memoryText()
    return (text !== null && readMemory(text)) || []
  }

  setMemory(raw: unknown): void {
    const list = normalizeMemory(raw)
    if (!list) throw new Error('Not a list of memory verses')
    const before = this.memoryText()
    const put = this.db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    this.db.transaction(() => {
      // A list that cannot be read is put aside, not lost.
      if (before !== null && !readMemory(before)) put.run('memoryVerses.damaged', before)
      put.run('memoryVerses', JSON.stringify(list))
    })()
  }

  private memoryText(): string | null {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('memoryVerses') as { value: string } | undefined
    return row?.value ?? null
  }

  close(): void {
    this.db.close()
  }
}
