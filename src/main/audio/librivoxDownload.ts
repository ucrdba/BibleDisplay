// Downloads a list of files into a folder, one at a time. No Electron here: the timing script uses it too.
import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm, stat, statfs } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream as WebReadableStream } from 'node:stream/web'

export interface DownloadFile {
  name: string
  size: number
}

export interface DownloadProgress {
  filesDone: number
  filesTotal: number
  bytesDone: number
  bytesTotal: number
}

export type DownloadResult =
  | { kind: 'done' }
  | { kind: 'canceled' }
  | { kind: 'error'; message: string }
  | { kind: 'no-space'; needed: number; free: number }

export interface DownloadOptions {
  /** Files are fetched from `${baseUrl}/${name}`. */
  baseUrl: string
  folder: string
  files: DownloadFile[]
  onProgress(p: DownloadProgress): void
  signal?: AbortSignal
  /** Free bytes on the folder's drive; defaults to asking the disk. */
  freeBytes?(folder: string): Promise<number>
  /** Waits before each retry of a failed file; its length is the number of retries. */
  retryDelaysMs?: number[]
  /** Least time between progress reports (finishing a file always reports). */
  progressEveryMs?: number
  /** A download that receives nothing for this long is treated as failed and retried. Defaults to 30 s. */
  stallMs?: number
  /** Node's fetch by default; the app passes Electron's net.fetch, which honours the Windows proxy and certificates. */
  fetchImpl?(url: string, init: RequestInit): Promise<Response>
  userAgent?: string
}

/** Room kept free on the drive beyond the files themselves. */
export const SPACE_MARGIN = 100 * 1024 * 1024
const PART = '.part'

async function sizeOf(path: string): Promise<number | null> {
  try {
    const s = await stat(path)
    return s.isFile() ? s.size : null
  } catch {
    return null
  }
}

/** Deletes the unfinished downloads of these files left by a cut-off run; other part files (a browser's, say) stay. */
export async function removePartFiles(folder: string, names: string[]): Promise<void> {
  await Promise.all(names.map(n => rm(join(folder, n + PART), { force: true }).catch(() => undefined)))
}

/** Antivirus may lock a newly written file for a moment; waits that out rather than downloading the file again. */
const RENAME_RETRY_DELAYS_MS = [200, 200, 200, 200, 200]
const LOCKED = new Set(['EPERM', 'EBUSY', 'EACCES'])

export async function renameWhenFree(from: string, to: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await rename(from, to)
    } catch (e) {
      if (attempt >= RENAME_RETRY_DELAYS_MS.length || !LOCKED.has((e as NodeJS.ErrnoException).code ?? '')) throw e
      await new Promise(r => setTimeout(r, RENAME_RETRY_DELAYS_MS[attempt]))
    }
  }
}

/** An error's message, with the underlying cause (fetch only says "fetch failed"). */
function errorText(e: unknown): string {
  const err = e as Error
  const cause = err.cause instanceof Error ? err.cause.message : null
  return cause ? `${err.message} (${cause})` : err.message
}

async function diskFree(folder: string): Promise<number> {
  const s = await statfs(folder)
  return s.bavail * s.bsize
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error('canceled'))
    const t = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(t)
      reject(new Error('canceled'))
    }, { once: true })
  })
}

export async function downloadFiles(o: DownloadOptions): Promise<DownloadResult> {
  const fetchImpl = o.fetchImpl ?? fetch
  const delays = o.retryDelaysMs ?? [5000, 20000, 60000]
  const every = o.progressEveryMs ?? 500
  const stallMs = o.stallMs ?? 30000
  let done: boolean[]
  let p: DownloadProgress
  try {
    await mkdir(o.folder, { recursive: true })
    await removePartFiles(o.folder, o.files.map(f => f.name))
    const sizes = await Promise.all(o.files.map(f => sizeOf(join(o.folder, f.name))))
    done = o.files.map((f, i) => sizes[i] === f.size)
    p = {
      filesDone: done.filter(Boolean).length,
      filesTotal: o.files.length,
      bytesDone: o.files.reduce((n, f, i) => n + (done[i] ? f.size : 0), 0),
      bytesTotal: o.files.reduce((n, f) => n + f.size, 0),
    }
    const missing = p.bytesTotal - p.bytesDone
    if (missing > 0) {
      const free = await (o.freeBytes ?? diskFree)(o.folder)
      if (free < missing + SPACE_MARGIN) return { kind: 'no-space', needed: missing + SPACE_MARGIN, free }
    }
  } catch (e) {
    return { kind: 'error', message: `Could not use the folder ${o.folder}: ${(e as Error).message}` }
  }

  let last = 0
  const report = (force = false) => {
    const now = Date.now()
    if (!force && now - last < every) return
    last = now
    o.onProgress({ ...p })
  }
  report(true)

  const fetchOne = async (f: DownloadFile) => {
    const part = join(o.folder, f.name + PART)
    const idle = new AbortController()
    const signal = o.signal ? AbortSignal.any([o.signal, idle.signal]) : idle.signal
    let timer: ReturnType<typeof setTimeout> | undefined
    const arm = () => {
      clearTimeout(timer)
      timer = setTimeout(() => idle.abort(new Error(`no data for ${stallMs} ms`)), stallMs)
    }
    arm()
    try {
      const res = await fetchImpl(`${o.baseUrl}/${encodeURIComponent(f.name)}`, {
        signal,
        headers: { 'User-Agent': o.userAgent ?? 'audio-download/1.0' },
      })
      if (!res.ok || !res.body) {
        await res.body?.cancel().catch(() => undefined)
        throw new Error(`HTTP ${res.status}`)
      }
      let got = 0
      const count = new Transform({
        transform(chunk: Buffer, _enc, cb) {
          arm()
          got += chunk.length
          p.bytesDone += chunk.length
          report()
          cb(null, chunk)
        },
      })
      await pipeline(Readable.fromWeb(res.body as unknown as WebReadableStream), count, createWriteStream(part), { signal })
      if (got !== f.size) throw new Error(`expected ${f.size} bytes, got ${got}`)
      await renameWhenFree(part, join(o.folder, f.name))
    } finally {
      clearTimeout(timer)
    }
  }

  for (const [i, f] of o.files.entries()) {
    if (done[i]) continue
    for (let attempt = 0; ; attempt++) {
      if (o.signal?.aborted) return { kind: 'canceled' }
      const before = p.bytesDone
      try {
        await fetchOne(f)
        break
      } catch (e) {
        p.bytesDone = before
        try {
          await rm(join(o.folder, f.name + PART), { force: true, maxRetries: 3, retryDelay: 100 })
        } catch {
          // best effort: the next run deletes leftover part files
        }
        if (o.signal?.aborted) return { kind: 'canceled' }
        if (attempt >= delays.length) return { kind: 'error', message: `Could not download ${f.name}: ${errorText(e)}` }
        try {
          await sleep(delays[attempt], o.signal)
        } catch {
          return { kind: 'canceled' }
        }
      }
    }
    p.filesDone++
    report(true)
  }
  return { kind: 'done' }
}
