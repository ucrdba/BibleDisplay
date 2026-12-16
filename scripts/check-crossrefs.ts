// Run before building an installer: the Bible database must hold the cross-references.
import { join } from 'node:path'
import { checkCrossRefs } from '../data/lib/crossrefs/checkCrossRefs'

const problems = checkCrossRefs(join(process.cwd(), 'resources', 'bible.db'))
if (problems.length > 0) {
  for (const p of problems) console.error(p)
  process.exit(1)
}
console.log('Cross-references are good.')
