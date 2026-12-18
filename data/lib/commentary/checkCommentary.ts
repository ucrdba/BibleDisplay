import { BibleDb } from '../../../src/main/bibleDb'
import type { CommentaryWork } from '../../../src/shared/commentary'
import { spanLabel } from '../../../src/shared/parser'
import type { VerseRef } from '../../../src/shared/pickerSelection'

export interface CommentaryExpectations {
  /** At least this many notes of each commentary. */
  minNotes: Record<CommentaryWork, number>
  /** A verse whose notes must include one on `range` that mentions `contains`. */
  samples: { work: CommentaryWork; verse: VerseRef; range: string; contains: string }[]
}

export const COMMENTARY_EXPECTATIONS: CommentaryExpectations = {
  minNotes: { jfb: 10_000, mhc: 3_000 },
  samples: [
    { work: 'jfb', verse: { bookId: 43, chapter: 3, verse: 16 }, range: 'John 3:14-16', contains: 'Moses' },
    { work: 'mhc', verse: { bookId: 43, chapter: 3, verse: 16 }, range: 'John 3:1-21', contains: 'Nicodemus' },
  ],
}

const verseLabel = (v: VerseRef) => spanLabel({ bookId: v.bookId, startChapter: v.chapter, startVerse: v.verse, endChapter: v.chapter, endVerse: v.verse })

/** What is wrong with the Bible database's commentary; empty when nothing is. */
export function checkCommentary(dbPath: string, expect: CommentaryExpectations = COMMENTARY_EXPECTATIONS): string[] {
  const db = BibleDb.open(dbPath)
  try {
    if (!db.hasCommentary) return ['There is no commentary in the Bible database. Run: npm run import-commentaries']
    const problems: string[] = []
    for (const work of ['jfb', 'mhc'] as const) {
      const n = db.commentaryCount(work)
      if (n < expect.minNotes[work]) problems.push(`Only ${n} ${work} notes; expected at least ${expect.minNotes[work]}.`)
    }
    for (const s of expect.samples) {
      const notes = db.commentary(s.work, s.verse) ?? []
      const hit = notes.find(n => spanLabel(n.range) === s.range)
      if (!hit) {
        const has = notes.map(n => spanLabel(n.range)).join(', ') || 'none'
        problems.push(`${s.work} on ${verseLabel(s.verse)} should have a note on ${s.range}; it has ${has}.`)
      } else if (!hit.text.includes(s.contains)) problems.push(`${s.work}’s note on ${s.range} should mention "${s.contains}".`)
    }
    return problems
  } finally {
    db.close()
  }
}
