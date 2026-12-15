// Run before building an installer: the LibriVox list and the chapter timing table must both pass their checks.
import { readFileSync } from 'node:fs'
import { checkLibrivoxList, checkTimings, type LibrivoxList, type TimingTable } from '../src/shared/audioTimings'

function read<T>(path: string, fix: string): T {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T
  } catch {
    console.error(`Cannot read ${path}. Run: ${fix}`)
    process.exit(1)
  }
}

const list = read<LibrivoxList>('resources/audio/librivox-files.json', 'npm run import-librivox-list')
const timings = read<TimingTable>('resources/audio/librivox-timings.json', 'npm run import-audio-timings')
const problems = [...checkLibrivoxList(list), ...checkTimings(timings, list)]
if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`Audio timings are good: ${Object.keys(timings.chapters).length} chapters in ${list.files.length} files.`)
