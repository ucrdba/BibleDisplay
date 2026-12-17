import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { Readable } from 'node:stream'

/** The file as an HTTP-like response of the given type, honouring a Range header so players can jump about. */
export async function serveFile(path: string, range: string | null, type: string, extra: Record<string, string> = {}): Promise<Response> {
  let size: number
  try {
    const s = await stat(path)
    if (!s.isFile()) throw new Error('not a file')
    size = s.size
  } catch {
    return new Response('Not found', { status: 404 })
  }
  const headers: Record<string, string> = { 'Content-Type': type, 'Accept-Ranges': 'bytes', ...extra }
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
