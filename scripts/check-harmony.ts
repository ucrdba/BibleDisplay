// Run before building an installer: the harmony must be whole and fit the Bible database.
import { join } from 'node:path'
import { checkHarmony } from '../data/lib/harmony/buildHarmony'
import { readVerseCounts } from '../data/lib/harmony/verseCounts'
import { HARMONY } from '../src/shared/harmony'

const problems = checkHarmony(HARMONY, readVerseCounts(join(process.cwd(), 'resources', 'bible.db')))
if (problems.length > 0) {
  for (const p of problems) console.error(p)
  process.exit(1)
}
console.log('The harmony is good.')
