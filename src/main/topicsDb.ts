import Database from 'better-sqlite3'
import type { VerseRef } from '../shared/pickerSelection'
import type { TopicPoint, TopicRow, TopicWork, VerseTopic } from '../shared/topics'

/** The kind of file this version of the app can read. */
const FORMAT = '1'

/** The topical books, in a file of their own. */
export class TopicsDb {
  private constructor(private readonly db: Database.Database) {}

  /** Null, with the reason in the log, when the file is missing, damaged or for another version. */
  static open(path: string): TopicsDb | null {
    let db: Database.Database | undefined
    try {
      db = new Database(path, { readonly: true, fileMustExist: true })
      if (db.prepare("SELECT value FROM about WHERE key = 'format'").pluck().get() !== FORMAT) throw new Error('it was made for another version')
      return new TopicsDb(db)
    } catch (e) {
      db?.close()
      console.error('The topics could not be read:', (e as Error).message)
      return null
    }
  }

  /** Every subject and the other keys that find it. */
  rows(): TopicRow[] {
    return this.db.prepare('SELECT key, work, heading, rank FROM topic_keys').raw().all() as TopicRow[]
  }

  topic(work: TopicWork, heading: string): TopicPoint[] | null {
    const body = this.db.prepare('SELECT body FROM topics WHERE work = ? AND heading = ?').pluck().get(work, heading) as string | undefined
    return body === undefined ? null : (JSON.parse(body) as TopicPoint[])
  }

  /** The subjects that cite a verse, the shortest passage first, then by name. */
  forVerse({ bookId, chapter, verse }: VerseRef): VerseTopic[] {
    return this.db
      .prepare(
        `SELECT t.work, t.heading, c.point FROM cites c JOIN topics t ON t.id = c.topic_id
         WHERE c.verse = ? ORDER BY c.span, t.heading, t.work`,
      )
      .all(bookId * 1_000_000 + chapter * 1000 + verse) as VerseTopic[]
  }

  close(): void {
    this.db.close()
  }
}
