import Database from 'better-sqlite3'
import { strFromU8, unzipSync } from 'fflate'
import type { CommentaryWork } from '../../../src/shared/commentary'
import { verseChecksum } from '../strongs/buildStrongs'
import { osisToNote } from './noteText'
import { readZCom, testamentSlots, type Slot, type SwordEntry, type ZComFiles } from './sword'

export interface CommentaryModule {
  work: CommentaryWork
  /** CrossWire's zip of the module (packages/rawzip). */
  zip: Uint8Array
  /** Empty verses after a note in the same chapter take that note (Matthew Henry's module leaves them empty). */
  emptyVersesJoinNote: boolean
}

export interface CommentaryRow {
  work: CommentaryWork
  book: number
  chapter: number
  startVerse: number
  endVerse: number
  text: string
}

export interface CommentaryReport {
  work: CommentaryWork
  notes: number
  /** Verses with a note, a verse counted once per note on it. */
  versesCovered: number
}

export class CommentaryBuildError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CommentaryBuildError'
  }
}

/** The first value of each key=value line of a SWORD .conf file. */
export function parseConf(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of text.split(/\r?\n/)) {
    const m = /^(\w+)=(.*)$/.exec(line.trim())
    if (m && !(m[1] in out)) out[m[1]] = m[2].trim()
  }
  return out
}

interface Module {
  driver: 'zCom' | 'zCom4'
  ot: ZComFiles | null
  nt: ZComFiles | null
}

function readModule(zip: Uint8Array): Module {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(zip)
  } catch (e) {
    throw new CommentaryBuildError(`The module is not a zip file (${(e as Error).message})`)
  }
  const confName = Object.keys(files).find(n => /^mods\.d\/[^/]+\.conf$/i.test(n))
  if (!confName) throw new CommentaryBuildError('The zip has no mods.d/*.conf: is it a SWORD module?')
  const conf = parseConf(strFromU8(files[confName]))
  const driver = conf.ModDrv
  if (driver !== 'zCom' && driver !== 'zCom4') throw new CommentaryBuildError(`ModDrv ${driver} is not supported (only zCom and zCom4)`)
  if ((conf.CompressType ?? '').toUpperCase() !== 'ZIP') throw new CommentaryBuildError(`CompressType ${conf.CompressType} is not supported (only ZIP)`)
  if ((conf.SourceType ?? '').toUpperCase() !== 'OSIS') throw new CommentaryBuildError(`SourceType ${conf.SourceType} is not supported (only OSIS)`)
  const versification = conf.Versification ?? 'KJV'
  if (versification !== 'KJV') throw new CommentaryBuildError(`Versification ${versification} is not supported (only KJV)`)
  const dir = (conf.DataPath ?? '').replace(/^\.\//, '').replace(/\/?$/, '/')
  const part = (t: 'ot' | 'nt'): ZComFiles | null => {
    const [bzs, bzv, bzz] = ['bzs', 'bzv', 'bzz'].map(ext => files[`${dir}${t}.${ext}`])
    return bzs && bzv && bzz ? { bzs, bzv, bzz } : null
  }
  return { driver, ot: part('ot'), nt: part('nt') }
}

/**
 * One testament's notes. Verses sharing one entry make one note; a book's or chapter's introduction is a note on the
 * chapter's first verse. A note never runs past its chapter.
 */
export function notesFromSlots(
  work: CommentaryWork,
  slots: (Slot | null)[],
  entries: SwordEntry[],
  emptyVersesJoinNote: boolean,
): CommentaryRow[] {
  if (entries.length !== slots.length) {
    throw new CommentaryBuildError(`The ${work} module has ${entries.length} verse slots where KJV versification has ${slots.length}`)
  }
  const rows: CommentaryRow[] = []
  let run: { row: CommentaryRow; key: string } | null = null
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i]
    const entry = entries[i]
    if (!slot) continue
    if (slot.verse === 0) {
      run = null
      const text = entry.size > 0 ? osisToNote(entry.text) : ''
      if (text) rows.push({ work, book: slot.book, chapter: Math.max(1, slot.chapter), startVerse: 1, endVerse: 1, text })
      continue
    }
    const sameChapter = run !== null && run.row.book === slot.book && run.row.chapter === slot.chapter
    if (entry.size === 0) {
      if (run && sameChapter && emptyVersesJoinNote) run.row.endVerse = slot.verse
      else run = null
      continue
    }
    const key = `${entry.block}:${entry.offset}:${entry.size}`
    if (run && sameChapter && run.key === key) {
      run.row.endVerse = slot.verse
      continue
    }
    const text = osisToNote(entry.text)
    if (!text) {
      run = null
      continue
    }
    run = { row: { work, book: slot.book, chapter: slot.chapter, startVerse: slot.verse, endVerse: slot.verse, text }, key }
    rows.push(run.row)
  }
  return rows
}

const SCHEMA = `
DROP TABLE IF EXISTS commentary;
CREATE TABLE commentary (
  work TEXT NOT NULL, book_id INTEGER NOT NULL,
  start_chapter INTEGER NOT NULL, start_verse INTEGER NOT NULL,
  end_chapter INTEGER NOT NULL, end_verse INTEGER NOT NULL,
  text TEXT NOT NULL
);
CREATE INDEX commentary_verse ON commentary (work, book_id, start_chapter, start_verse);
`

/** Replaces the commentary table in the Bible database with the notes of `modules`. */
export function buildCommentary(dbPath: string, modules: CommentaryModule[]): CommentaryReport[] {
  const db = new Database(dbPath)
  try {
    const before = verseChecksum(db)
    const counts: Record<number, number[]> = {}
    const chapters = db.prepare('SELECT book_id, chapter, max(verse) FROM verses GROUP BY book_id, chapter').raw().all() as [number, number, number][]
    for (const [book, chapter, verses] of chapters) {
      const list = (counts[book] ??= [])
      while (list.length < chapter - 1) list.push(0)
      list[chapter - 1] = verses
    }

    const rows: CommentaryRow[] = []
    const reports: CommentaryReport[] = []
    for (const m of modules) {
      const module = readModule(m.zip)
      const mine: CommentaryRow[] = []
      for (const t of ['ot', 'nt'] as const) {
        const files = module[t]
        if (!files) throw new CommentaryBuildError(`The ${m.work} module has no ${t === 'ot' ? 'Old' : 'New'} Testament files`)
        mine.push(...notesFromSlots(m.work, testamentSlots(t, counts), readZCom(files, module.driver), m.emptyVersesJoinNote))
      }
      reports.push({ work: m.work, notes: mine.length, versesCovered: mine.reduce((n, r) => n + r.endVerse - r.startVerse + 1, 0) })
      rows.push(...mine)
    }

    db.transaction(() => {
      db.exec(SCHEMA)
      const insert = db.prepare('INSERT INTO commentary VALUES (?, ?, ?, ?, ?, ?, ?)')
      for (const r of rows) insert.run(r.work, r.book, r.chapter, r.startVerse, r.chapter, r.endVerse, r.text)
    })()
    db.exec('VACUUM')

    const after = verseChecksum(db)
    if (after.sha256 !== before.sha256 || after.count !== before.count) throw new CommentaryBuildError('The verse text changed during the import')
    return reports
  } finally {
    db.close()
  }
}
