import { join } from 'node:path'
import type { AudioSource } from '../../shared/audio'
import { serveFile } from '../serveFile'

/** The file a bible-audio://<source>/<name> address stands for; null unless it is a plain .mp3 inside that folder. */
export function audioFilePath(url: string, folders: Record<AudioSource, string | null>): string | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  const source = u.hostname
  if (source !== 'own' && source !== 'librivox') return null
  const folder = folders[source]
  const raw = u.pathname.replace(/^\//, '')
  if (!folder || raw === '' || raw.includes('/')) return null
  let name: string
  try {
    name = decodeURIComponent(raw)
  } catch {
    return null
  }
  if (/[\\/:*?"<>|]/.test(name) || name.includes('..') || !/\.mp3$/i.test(name)) return null
  return join(folder, name)
}

/** The recording as an HTTP-like response, honouring a Range header so the player can jump about. */
export const serveAudio = (path: string, range: string | null) => serveFile(path, range, 'audio/mpeg')
