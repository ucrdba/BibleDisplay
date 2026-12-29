// Run before building an installer: the topics file must be there and complete.
import { join } from 'node:path'
import { checkTopics } from '../data/lib/topics/checkTopics'

const problems = checkTopics(join(process.cwd(), 'resources', 'topics.db'))
if (problems.length > 0) {
  for (const p of problems) console.error(p)
  process.exit(1)
}
console.log('The topics are good.')
