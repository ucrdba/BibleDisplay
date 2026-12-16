import { BibleDb } from '../../../src/main/bibleDb'
import { spanLabel } from '../../../src/shared/parser'
import type { VerseRef } from '../../../src/shared/pickerSelection'

export interface CrossRefExpectations {
  /** More rows than this. */
  minRows: number
  /** A verse whose first reference must be `label`. */
  first: { from: VerseRef; label: string }
  /** A verse whose references must include `label`. */
  contains: { from: VerseRef; label: string }
}

export const CROSSREF_EXPECTATIONS: CrossRefExpectations = {
  minRows: 300_000,
  first: { from: { bookId: 43, chapter: 3, verse: 16 }, label: 'Romans 5:8' },
  contains: { from: { bookId: 1, chapter: 1, verse: 1 }, label: '2 Peter 3:5' },
}

const verseLabel = (v: VerseRef) => spanLabel({ bookId: v.bookId, startChapter: v.chapter, startVerse: v.verse, endChapter: v.chapter, endVerse: v.verse })

/** What is wrong with the Bible database's cross-references; empty when nothing is. */
export function checkCrossRefs(dbPath: string, expect: CrossRefExpectations = CROSSREF_EXPECTATIONS): string[] {
  const db = BibleDb.open(dbPath)
  try {
    if (!db.hasCrossRefs || db.crossRefCount() === 0) return ['There are no cross-references in the Bible database. Run: npm run import-crossrefs']
    const problems: string[] = []
    const count = db.crossRefCount()
    if (count <= expect.minRows) problems.push(`Only ${count} cross-references; expected more than ${expect.minRows}.`)
    const first = db.crossRefs(expect.first.from)?.[0]
    const firstLabel = first ? spanLabel(first.target) : 'nothing'
    if (firstLabel !== expect.first.label) {
      problems.push(`${verseLabel(expect.first.from)} should list ${expect.first.label} first, but lists ${firstLabel}.`)
    }
    const labels = (db.crossRefs(expect.contains.from) ?? []).map(r => spanLabel(r.target))
    if (!labels.includes(expect.contains.label)) problems.push(`${verseLabel(expect.contains.from)} should list ${expect.contains.label}.`)
    return problems
  } finally {
    db.close()
  }
}
