// Run before building an installer: the version about to be built must have release notes (Help shows them).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { checkReleaseNotes, nextPatch } from '../src/shared/releaseNotes'

const { version } = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { version: string }
const problems = checkReleaseNotes(nextPatch(version))
if (problems.length > 0) {
  for (const p of problems) console.error(p)
  process.exit(1)
}
console.log(`Release notes for ${nextPatch(version)} are ready.`)
