import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import type { AudioSource } from '../../shared/audio'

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

/** The file as an HTTP-like response, honouring a Range header so the player can jump about. */
export async function serveAudio(path: string, range: string | null): Promise<Response> {
  let size: number
  try {
    const s = await stat(path)
    if (!s.isFile()) throw new Error('not a file')
    size = s.size
  } catch {
    return new Response('Not found', { status: 404 })
  }
  const headers: Record<string, string> = { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes' }
  const body = (start: number, end: number) => Readable.toWeb(createReadStream(path, { start, end })) as unknown as ReadableStream
  const m = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null
  if (!m || (m[1] === '' && m[2] === '')) {
    return new Response(size === 0 ? null : body(0, size - 1), { status: 200, headers: { ...headers, 'Content-Length': String(size) } })
  }
  // "bytes=-500" means the last 500 bytes.
  const start = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1])
  const end = m[1] === '' || m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1)
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } })
  }
  return new Response(body(start, end), {
    status: 206,
    headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) },
  })
}
