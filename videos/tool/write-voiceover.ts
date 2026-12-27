import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { sceneId, videoId, VIDEOS } from '../list'
import { SCRIPTS } from '../scripts'
import { findSceneAudio } from './audio'
import { renderVoiceover, type Recorded } from './voiceover'

// Bundled into out/, so the repo is one folder up.
const ROOT = resolve(__dirname, '..')
const page = join(ROOT, 'videos', 'voiceover.html')
const recordedFile = join(ROOT, 'videos', 'recorded.json')
const audioDir = join(ROOT, 'videos', 'audio')

if (process.argv.includes('--recorded')) {
  // Everything has been read as written: every scene with a sound file now has the script's words.
  const names = existsSync(audioDir) ? readdirSync(audioDir) : []
  const now: Recorded = {}
  for (const v of VIDEOS) {
    SCRIPTS[videoId(v)]?.scenes.forEach((s, i) => {
      if (findSceneAudio(names, sceneId(v, i))) now[sceneId(v, i)] = s.narration
    })
  }
  writeFileSync(recordedFile, `${JSON.stringify(now, null, 1)}\n`)
  console.log(`Wrote ${recordedFile}`)
}
writeFileSync(page, renderVoiceover(VIDEOS, SCRIPTS, JSON.parse(readFileSync(recordedFile, 'utf8')) as Recorded))
console.log(`Wrote ${page}`)
