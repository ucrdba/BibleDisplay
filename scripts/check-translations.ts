// Run before building an installer: the translations must be there, whole, and in step with the KJV.
import { join } from 'node:path'
import { checkTranslations } from '../data/lib/translations/checkTranslations'
import { BibleDb } from '../src/main/bibleDb'

const bible = BibleDb.open(join(process.cwd(), 'resources', 'bible.db'))
const problems = checkTranslations(join(process.cwd(), 'resources', 'translations'), bible.allVerses())
bible.close()
if (problems.length > 0) {
  for (const p of problems.slice(0, 40)) console.error(p)
  process.exit(1)
}
console.log('The translations are good.')
