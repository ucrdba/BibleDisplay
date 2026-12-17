import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { VIDEOS } from '../list'
import { SCRIPTS } from '../scripts'
import { renderVoiceover } from './voiceover'

// Bundled into out/, so the repo is one folder up.
const ROOT = resolve(__dirname, '..')
const file = join(ROOT, 'videos', 'voiceover.md')
writeFileSync(file, renderVoiceover(VIDEOS, SCRIPTS))
console.log(`Wrote ${file}`)
