// Run before building an installer: the Bible database must hold the dictionaries.
import { join } from 'node:path'
import { checkDictionary } from '../data/lib/dictionary/checkDictionary'

const problems = checkDictionary(join(process.cwd(), 'resources', 'bible.db'))
if (problems.length > 0) {
  for (const p of problems) console.error(p)
  process.exit(1)
}
console.log('The dictionaries are good.')
