import Database from 'better-sqlite3'
import type { VerseCounts } from '../../../src/shared/types'

/** How many verses each chapter has in the app's Bible. */
export function readVerseCounts(dbPath: string): VerseCounts {
  const db = new Database(dbPath, { readonly: true })
  try {
    const rows = db.prepare('SELECT book_id AS b, chapter AS c, MAX(verse) AS n FROM verses GROUP BY book_id, chapter ORDER BY book_id, chapter').all() as { b: number; c: number; n: number }[]
    const out: VerseCounts = {}
    for (const { b, n } of rows) (out[b] ??= []).push(n)
    return out
  } finally {
    db.close()
  }
}
