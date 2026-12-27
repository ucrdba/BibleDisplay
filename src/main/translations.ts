import Database from 'better-sqlite3'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { findMissing, findMoved, type MissingVerses, type TranslationInfo, type TranslationRow } from '../shared/compare'
import type { VerseRow } from '../shared/search'

/** The kind of file this version of the app can read. */
const FORMAT = '1'

interface Found extends TranslationInfo {
  path: string
  position: number
}

interface Row {
  b: number
  c: number
  v: number
  text: string
  red: string | null
  oc: number | null
  ov: number | null
}

function read<T>(path: string, use: (db: Database.Database) => T): T {
  const db = new Database(path, { readonly: true, fileMustExist: true })
  try {
    return use(db)
  } finally {
    db.close()
  }
}

const describe = (path: string): Found =>
  read(path, db => {
    const about = new Map(db.prepare('SELECT key, value FROM about').raw().all() as [string, string][])
    const get = (key: string) => {
      const value = about.get(key)
      if (!value) throw new Error(`it has no ${key}`)
      return value
    }
    if (get('format') !== FORMAT) throw new Error('it was made for another version')
    return { path, id: get('id'), short: get('short'), name: get('name'), copyright: get('copyright'), terms: get('terms'), position: Number(get('position')) }
  })

const verseRows = (path: string) =>
  read(path, db => db.prepare('SELECT book_id AS b, chapter AS c, verse AS v, text, red, own_chapter AS oc, own_verse AS ov FROM verses ORDER BY 1, 2, 3').all() as Row[])

/** The translations in a folder, each in a file of its own. It does not know which come with the app. */
export class Translations {
  private readonly found: Found[] = []
  private missingNow: MissingVerses | null = null

  constructor(dir: string) {
    let files: string[] = []
    try {
      files = readdirSync(dir).filter(f => f.endsWith('.db')).sort()
    } catch (e) {
      console.error('The translations could not be found:', (e as Error).message)
    }
    for (const file of files) {
      try {
        const next = describe(join(dir, file))
        if (!this.found.some(f => f.id === next.id)) this.found.push(next)
      } catch (e) {
        console.error(`The translation ${file} could not be read:`, (e as Error).message)
      }
    }
    this.found.sort((a, b) => a.position - b.position || a.short.localeCompare(b.short))
  }

  list(): TranslationInfo[] {
    return this.found.map(({ id, short, name, copyright, terms }) => ({ id, short, name, copyright, terms }))
  }

  rows(id: unknown): TranslationRow[] {
    const one = this.found.find(f => f.id === id)
    if (!one) throw new Error('There is no such translation')
    return verseRows(one.path).map(r => [r.b, r.c, r.v, r.text, r.red === null ? null : (JSON.parse(r.red) as [number, number][]), r.oc === null ? null : `${r.oc}:${r.ov}`])
  }

  /** Worked out once, when first asked for. */
  missing(kjv: VerseRow[]): MissingVerses {
    if (this.missingNow) return this.missingNow
    const all = this.found.map(f => ({ id: f.id, rows: verseRows(f.path) }))
    this.missingNow = {
      verses: findMissing(kjv, all.map(t => ({ id: t.id, keys: new Set(t.rows.map(r => `${r.b}.${r.c}.${r.v}`)) }))),
      moved: all.flatMap(t =>
        findMoved(
          t.id,
          t.rows.filter(r => r.oc !== null).map(r => ({ at: { bookId: r.b, chapter: r.c, verse: r.v }, own: { chapter: r.oc!, verse: r.ov! } })),
        ),
      ),
    }
    return this.missingNow
  }
}
