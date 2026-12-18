// Run before building an installer: the Bible database must hold the commentary.
import { join } from 'node:path'
import { checkCommentary } from '../data/lib/commentary/checkCommentary'

const problems = checkCommentary(join(process.cwd(), 'resources', 'bible.db'))
if (problems.length > 0) {
  for (const p of problems) console.error(p)
  process.exit(1)
}
console.log('The commentary is good.')
