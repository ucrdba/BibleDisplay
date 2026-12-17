import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { validateVideoCatalog, VIDEO_ID, type VideoEntry } from '../shared/videos'

const TYPES = { mp4: 'video/mp4', vtt: 'text/vtt' } as const

/** The bundled videos whose MP4 is present; none when the folder or its catalog.json is missing or unreadable. */
export function loadVideoCatalog(dir: string): VideoEntry[] {
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(join(dir, 'catalog.json'), 'utf8'))
  } catch {
    return []
  }
  return validateVideoCatalog(raw).filter(v => existsSync(join(dir, `${v.id}.mp4`)))
}

/** The file an app-video://local/<id>.mp4|vtt address stands for; null unless <id> is one of the listed videos. */
export function videoFilePath(url: string, dir: string, ids: Set<string>): { path: string; type: string } | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  if (u.hostname !== 'local') return null
  const m = /^\/([^/]+)\.(mp4|vtt)$/.exec(u.pathname)
  if (!m || !VIDEO_ID.test(m[1]) || !ids.has(m[1])) return null
  const kind = m[2] as keyof typeof TYPES
  return { path: join(dir, `${m[1]}.${kind}`), type: TYPES[kind] }
}
