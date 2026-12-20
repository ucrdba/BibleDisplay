import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { VideoEntry } from '../../src/shared/videos'
import { findVideo, VIDEOS, videoId } from '../list'
import { SCRIPTS } from '../scripts'
import { ROOT } from './app'
import { buildVideo } from './build'
import { requireTools } from './ffmpeg'

const SIZE_WARNING = 400 * 1024 * 1024

/** Adds or replaces entries in videos/out/catalog.json, keeping the others that are still in the video list. */
function updateCatalog(out: string, entries: VideoEntry[]): void {
  const file = join(out, 'catalog.json')
  const old = existsSync(file) ? ((JSON.parse(readFileSync(file, 'utf8')) as { videos: VideoEntry[] }).videos ?? []) : []
  const current = new Set(VIDEOS.map(videoId))
  const byId = new Map([...old.filter(e => current.has(e.id)), ...entries].map(e => [e.id, e]))
  const videos = [...byId.values()].sort((a, b) => a.number - b.number)
  writeFileSync(file, `${JSON.stringify({ videos }, null, 2)}\n`)
}

function main(): void {
  requireTools()
  const out = join(ROOT, 'videos', 'out')
  const args = process.argv.slice(2)
  const list = args.length > 0
    ? args.map(a => findVideo(a) ?? a)
    : VIDEOS.filter(v => existsSync(join(ROOT, 'videos', 'recordings', videoId(v), 'log.json')))
  const built: VideoEntry[] = []
  let failed = 0
  for (const item of list) {
    if (typeof item === 'string' || !SCRIPTS[videoId(item)]) {
      console.error(`${typeof item === 'string' ? item : videoId(item)}: no such video or no script.`)
      failed++
      continue
    }
    try {
      console.log(`Building ${videoId(item)}…`)
      const r = buildVideo(item, SCRIPTS[videoId(item)])
      built.push(r.entry)
      console.log(`  ${r.entry.seconds} s, ${(r.bytes / 1024 / 1024).toFixed(1)} MB`)
      if (r.overruns.length > 0) console.warn(`  Actions run longer than the narration in: ${r.overruns.join(', ')}`)
    } catch (e) {
      console.error(`  ${e instanceof Error ? e.message : e}`)
      failed++
    }
  }
  mkdirSync(out, { recursive: true })
  if (built.length > 0) updateCatalog(out, built)
  const total = VIDEOS.map(v => join(out, `${videoId(v)}.mp4`)).filter(existsSync).reduce((n, f) => n + statSync(f).size, 0)
  console.log(`All finished videos together: ${(total / 1024 / 1024).toFixed(1)} MB`)
  if (total > SIZE_WARNING) console.warn('WARNING: over 400 MB; the installer will be large.')
  if (failed > 0) process.exit(1)
}

try {
  main()
} catch (e) {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
}
