import { BibleDb } from '../../../src/main/bibleDb'
import { DictionaryIndex, type DictionaryWork } from '../../../src/shared/dictionary'
import { plainText } from './articleText'

export interface DictionaryExpectations {
  minArticles: Record<DictionaryWork, number>
  /** Looking up `key` in `work` must give `heading`, whose text (or meaning) mentions `contains`. */
  samples: { work: DictionaryWork; key: string; heading: string; contains: string }[]
}

export const DICTIONARY_EXPECTATIONS: DictionaryExpectations = {
  minArticles: { easton: 3_900, smith: 4_500 },
  samples: [
    { work: 'easton', key: 'nicodemus', heading: 'Nicodemus', contains: 'Sanhedrin' },
    { work: 'smith', key: 'nicodemus', heading: 'Nicodemus', contains: 'Joseph of Arimathaea' },
    { work: 'smith', key: 'nicodemus', heading: 'Nicodemus', contains: 'victory of the people' },
    { work: 'easton', key: 'ephah', heading: 'Ephah', contains: 'a grain measure' },
    { work: 'smith', key: 'mary magdalene', heading: 'Mary Magdalene', contains: 'Magdala' },
    { work: 'easton', key: 'christian baptism', heading: 'Baptism, Christian', contains: 'ordinance' },
  ],
}

/** What is wrong with the Bible database's dictionaries; empty when nothing is. */
export function checkDictionary(dbPath: string, expect: DictionaryExpectations = DICTIONARY_EXPECTATIONS): string[] {
  const db = BibleDb.open(dbPath)
  try {
    const rows = db.dictionaryRows()
    if (!rows) return ['There is no dictionary in the Bible database. Run: npm run import-dictionaries']
    const problems: string[] = []
    for (const work of ['easton', 'smith'] as const) {
      const n = rows.filter(r => r[1] === work && r[3] === 0).length
      if (n < expect.minArticles[work]) problems.push(`Only ${n} ${work} articles; expected at least ${expect.minArticles[work]}.`)
    }
    const index = new DictionaryIndex(rows)
    for (const s of expect.samples) {
      const head = index.find([[s.key]], s.work)?.head
      const article = head && head.work === s.work ? db.article(head.work, head.heading) : null
      if (!article || head?.heading !== s.heading) problems.push(`"${s.key}" should find ${s.work}’s ${s.heading}; it finds ${head ? `${head.work}’s ${head.heading}` : 'nothing'}.`)
      else if (!`${article.meaning}\n${plainText(article.blocks)}`.includes(s.contains)) problems.push(`${s.work}’s ${s.heading} should mention "${s.contains}".`)
    }
    return problems
  } finally {
    db.close()
  }
}
