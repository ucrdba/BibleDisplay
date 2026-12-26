import Database from 'better-sqlite3'
import { existsSync } from 'node:fs'
import type { CommentaryNote, CommentaryWork } from '../shared/commentary'
import type { CrossRef } from '../shared/crossRefs'
import type { ArticleText, DictionaryRow, DictionaryWork } from '../shared/dictionary'
import type { VerseRef } from '../shared/pickerSelection'
import type { SearchHit, VerseRow } from '../shared/search'
import type { BibleVerse, Span, StrongsEntry, StrongsSpan, VerseCounts, VerseSpan } from '../shared/types'

export class BibleDbError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BibleDbError'
  }
}

const key = (chapter: number, verse: number) => chapter * 1000 + verse

export class BibleDb {
  private constructor(
    private readonly db: Database.Database,
    readonly hasStrongs: boolean,
    readonly hasCrossRefs: boolean,
    readonly hasCommentary: boolean,
    readonly hasDictionary: boolean,
  ) {}

  static open(path: string): BibleDb {
    if (!existsSync(path)) throw new BibleDbError(`Bible database not found: ${path}`)
    let db: Database.Database | undefined
    try {
      db = new Database(path, { readonly: true, fileMustExist: true })
      const row = db.prepare('SELECT count(*) AS n FROM verses').get() as { n: number }
      if (row.n === 0) throw new Error('it contains no verses')
      const tables = db
        .prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name IN ('word_strongs', 'strongs_entries')")
        .get() as { n: number }
      const crossRefs = db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'cross_refs'").get() as { n: number }
      const commentary = db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'commentary'").get() as { n: number }
      const dictionary = db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name IN ('dictionary', 'dictionary_keys')").get() as { n: number }
      return new BibleDb(db, tables.n === 2, crossRefs.n === 1, commentary.n === 1, dictionary.n === 2)
    } catch (e) {
      db?.close()
      throw new BibleDbError(`Bible database is damaged (${(e as Error).message}): ${path}`)
    }
  }

  verseCounts(): VerseCounts {
    const rows = this.db
      .prepare('SELECT book_id AS b, chapter AS c, max(verse) AS n FROM verses GROUP BY book_id, chapter')
      .all() as { b: number; c: number; n: number }[]
    const out: VerseCounts = {}
    for (const r of rows) (out[r.b] ??= [])[r.c - 1] = r.n
    return out
  }

  allVerses(): VerseRow[] {
    return this.db
      .prepare('SELECT book_id, chapter, verse, text FROM verses ORDER BY book_id, chapter, verse')
      .raw()
      .all() as VerseRow[]
  }

  getVerses(span: VerseSpan): BibleVerse[] {
    const lo = key(span.startChapter, span.startVerse)
    const hi = key(span.endChapter, span.endVerse)
    const rows = this.db
      .prepare(
        'SELECT chapter, verse, text FROM verses WHERE book_id = ? AND chapter * 1000 + verse BETWEEN ? AND ? ORDER BY chapter, verse',
      )
      .all(span.bookId, lo, hi) as { chapter: number; verse: number; text: string }[]
    const reds = this.db
      .prepare(
        'SELECT chapter, verse, start_pos AS start, end_pos AS end FROM red_letter WHERE book_id = ? AND chapter * 1000 + verse BETWEEN ? AND ? ORDER BY start_pos',
      )
      .all(span.bookId, lo, hi) as { chapter: number; verse: number; start: number; end: number }[]
    const byVerse = new Map<number, Span[]>()
    for (const r of reds) {
      const list = byVerse.get(key(r.chapter, r.verse)) ?? []
      list.push({ start: r.start, end: r.end })
      byVerse.set(key(r.chapter, r.verse), list)
    }
    const strongsByVerse = new Map<number, StrongsSpan[]>()
    if (this.hasStrongs) {
      const tags = this.db
        .prepare(
          'SELECT chapter, verse, start_pos AS start, end_pos AS end, strongs AS id FROM word_strongs WHERE book_id = ? AND chapter * 1000 + verse BETWEEN ? AND ? ORDER BY chapter, verse, start_pos',
        )
        .all(span.bookId, lo, hi) as { chapter: number; verse: number; start: number; end: number; id: string }[]
      for (const t of tags) {
        const list = strongsByVerse.get(key(t.chapter, t.verse)) ?? []
        list.push({ start: t.start, end: t.end, id: t.id })
        strongsByVerse.set(key(t.chapter, t.verse), list)
      }
    }
    return rows.map(r => ({
      bookId: span.bookId,
      chapter: r.chapter,
      verse: r.verse,
      text: r.text,
      redLetter: byVerse.get(key(r.chapter, r.verse)) ?? [],
      strongs: strongsByVerse.get(key(r.chapter, r.verse)) ?? [],
    }))
  }

  strongsEntry(id: string): StrongsEntry | null {
    if (!this.hasStrongs) return null
    const row = this.db
      .prepare('SELECT id, lemma, xlit, pron, derivation, definition, kjv_def AS kjvDef FROM strongs_entries WHERE id = ?')
      .get(id) as StrongsEntry | undefined
    return row ?? null
  }

  /** In how many verses the word with this Strong's number is used. */
  wordCount(id: string): number {
    if (!this.hasStrongs) return 0
    return (this.db.prepare('SELECT count(DISTINCT book_id * 1000000 + chapter * 1000 + verse) AS n FROM word_strongs WHERE strongs = ?').get(id) as { n: number }).n
  }

  /** Those verses in Bible order, with the words that translate it marked. */
  wordStudy(id: string): SearchHit[] {
    if (!this.hasStrongs) return []
    const rows = this.db
      .prepare(
        `SELECT w.book_id AS b, w.chapter AS c, w.verse AS v, w.start_pos AS start, w.end_pos AS end, t.text
         FROM word_strongs w JOIN verses t ON t.book_id = w.book_id AND t.chapter = w.chapter AND t.verse = w.verse
         WHERE w.strongs = ?
         ORDER BY w.book_id, w.chapter, w.verse, w.start_pos`,
      )
      .all(id) as { b: number; c: number; v: number; start: number; end: number; text: string }[]
    const hits: SearchHit[] = []
    for (const r of rows) {
      const last = hits.at(-1)
      const mark = { start: r.start, end: r.end }
      if (last && last.bookId === r.b && last.chapter === r.c && last.verse === r.v) last.marks.push(mark)
      else hits.push({ bookId: r.b, chapter: r.c, verse: r.v, text: r.text, marks: [mark] })
    }
    return hits
  }

  /** A verse's cross-references, most votes first; null when this database has none. */
  crossRefs(v: VerseRef): CrossRef[] | null {
    if (!this.hasCrossRefs) return null
    const rows = this.db
      .prepare(
        `SELECT c.to_book AS b, c.to_chapter AS sc, c.to_verse AS sv, c.to_end_chapter AS ec, c.to_end_verse AS ev,
           (SELECT group_concat(text, ' ') FROM (
              SELECT t.text FROM verses t
              WHERE t.book_id = c.to_book AND t.chapter * 1000 + t.verse BETWEEN c.to_chapter * 1000 + c.to_verse AND c.to_end_chapter * 1000 + c.to_end_verse
              ORDER BY t.chapter, t.verse)) AS text
         FROM cross_refs c
         WHERE c.from_book = ? AND c.from_chapter = ? AND c.from_verse = ?
         ORDER BY c.votes DESC, c.to_book, c.to_chapter, c.to_verse, c.to_end_chapter, c.to_end_verse`,
      )
      .all(v.bookId, v.chapter, v.verse) as { b: number; sc: number; sv: number; ec: number; ev: number; text: string | null }[]
    return rows.map(r => ({
      target: { bookId: r.b, startChapter: r.sc, startVerse: r.sv, endChapter: r.ec, endVerse: r.ev },
      text: r.text ?? '',
    }))
  }

  crossRefCount(): number {
    if (!this.hasCrossRefs) return 0
    return (this.db.prepare('SELECT count(*) AS n FROM cross_refs').get() as { n: number }).n
  }

  /** The notes of one commentary covering a verse, in order; null when this database has no commentary. */
  commentary(work: CommentaryWork, v: VerseRef): CommentaryNote[] | null {
    if (!this.hasCommentary) return null
    const at = key(v.chapter, v.verse)
    const rows = this.db
      .prepare(
        `SELECT book_id AS b, start_chapter AS sc, start_verse AS sv, end_chapter AS ec, end_verse AS ev, text
         FROM commentary
         WHERE work = ? AND book_id = ? AND start_chapter <= ? AND end_chapter >= ?
           AND start_chapter * 1000 + start_verse <= ? AND end_chapter * 1000 + end_verse >= ?
         ORDER BY start_chapter, start_verse, rowid`,
      )
      .all(work, v.bookId, v.chapter, v.chapter, at, at) as { b: number; sc: number; sv: number; ec: number; ev: number; text: string }[]
    return rows.map(r => ({ range: { bookId: r.b, startChapter: r.sc, startVerse: r.sv, endChapter: r.ec, endVerse: r.ev }, text: r.text }))
  }

  commentaryCount(work: CommentaryWork): number {
    if (!this.hasCommentary) return 0
    return (this.db.prepare('SELECT count(*) AS n FROM commentary WHERE work = ?').get(work) as { n: number }).n
  }

  /** Every heading of the dictionaries and the other keys that find it; null when this database has no dictionary. */
  dictionaryRows(): DictionaryRow[] | null {
    if (!this.hasDictionary) return null
    return this.db.prepare('SELECT key, work, heading, rank FROM dictionary_keys').raw().all() as DictionaryRow[]
  }

  /** One article; null when there is none with that heading. */
  article(work: DictionaryWork, heading: string): ArticleText | null {
    if (!this.hasDictionary) return null
    const row = this.db.prepare('SELECT body, meaning FROM dictionary WHERE work = ? AND heading = ?').get(work, heading) as
      | { body: string; meaning: string | null }
      | undefined
    return row ? { blocks: JSON.parse(row.body) as ArticleText['blocks'], meaning: row.meaning } : null
  }

  close(): void {
    this.db.close()
  }
}
