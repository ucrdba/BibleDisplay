// Run before building an installer: warns (does not stop) when the instruction videos are incomplete.
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { VIDEOS, videoId } from '../videos/list'
import { missingVideos } from '../videos/tool/checkVideos'

const dir = join('videos', 'out')
// electron-builder needs the folder to exist even in a build without videos.
mkdirSync(dir, { recursive: true })
const catalog = join(dir, 'catalog.json')
const missing = missingVideos(existsSync(catalog) ? readFileSync(catalog, 'utf8') : null, readdirSync(dir), VIDEOS.map(videoId))
if (missing.length > 0) {
  console.warn(`WARNING: this installer will not have all the instruction videos. Missing: ${missing.join(', ')}`)
  console.warn('Make them with: npm run videos')
} else console.log(`All ${VIDEOS.length} instruction videos are present.`)
