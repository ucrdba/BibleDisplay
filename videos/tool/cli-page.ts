// Zips the finished videos with a web page that plays them, for people without Bible Display (on a Mac, say).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { zipSync, strToU8, type Zippable } from 'fflate'
import { loadVideoCatalog } from '../../src/main/videoFiles'
import { VIDEOS, videoId } from '../list'
import { PAGE_NAME, parseVtt, VIDEO_FOLDER, videoFileName, videoPage } from './webPage'

const NAME = 'Bible Display Videos'
const out = join('videos', 'out')
const videos = loadVideoCatalog(out)
const missing = VIDEOS.map(videoId).filter(id => !videos.some(v => v.id === id))
if (missing.length > 0) {
  console.error(`Not finished yet: ${missing.join(', ')}. Make them with: npm run videos`)
  process.exit(1)
}

const page = videoPage(videos.map(entry => ({ entry, cues: parseVtt(readFileSync(join(out, `${entry.id}.vtt`), 'utf8')) })))
const files: Zippable = { [`${NAME}/${PAGE_NAME}`]: strToU8(page) }
for (const v of videos) files[`${NAME}/${VIDEO_FOLDER}/${videoFileName(v)}`] = readFileSync(join(out, `${v.id}.mp4`))

mkdirSync('release', { recursive: true })
const zip = join('release', `${NAME}.zip`)
// Stored, not squeezed: video does not get smaller.
const data = zipSync(files, { level: 0 })
writeFileSync(zip, data)
console.log(`${zip}: ${videos.length} videos, ${(data.length / 1024 / 1024).toFixed(1)} MB`)
