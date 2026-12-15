import { createServer, type Server } from 'node:http'
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { downloadFiles, removePartFiles, SPACE_MARGIN, type DownloadOptions } from '../../src/main/audio/librivoxDownload'

/** How many renames of a finished file fail as if antivirus had locked it. */
const lock = vi.hoisted(() => ({ failures: 0, calls: 0 }))
vi.mock('node:fs/promises', async importOriginal => {
  const real = await importOriginal<typeof import('node:fs/promises')>()
  return {
    ...real,
    rename: async (from: string, to: string) => {
      lock.calls++
      if (lock.failures > 0) {
        lock.failures--
        throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' })
      }
      return real.rename(from, to)
    },
  }
})

const A = Buffer.alloc(3000, 'a')
const B = Buffer.alloc(5000, 'b')
const FILES = [
  { name: 'bible_001_kjv_64kb.mp3', size: A.length },
  { name: 'bible_002_kjv_64kb.mp3', size: B.length },
]
const BODIES: Record<string, Buffer> = { [FILES[0].name]: A, [FILES[1].name]: B }

let server: Server | null = null
/** Requests seen, and how the server should answer: 'ok', 'fail' (500), 'short' (too few bytes), 'stall'. */
let seen: string[] = []
let plan: Record<string, ('ok' | 'fail' | 'short' | 'stall')[]> = {}

async function start(): Promise<string> {
  server = createServer((req, res) => {
    const name = decodeURIComponent(req.url!.slice(1))
    seen.push(name)
    const how = plan[name]?.shift() ?? 'ok'
    const body = BODIES[name]
    if (!body || how === 'fail') {
      res.writeHead(500).end()
      return
    }
    res.writeHead(200, { 'Content-Length': how === 'short' ? 10 : body.length })
    if (how === 'short') res.end(body.subarray(0, 10))
    else if (how === 'stall') res.write(body.subarray(0, 100))
    else res.end(body)
  })
  await new Promise<void>(r => server!.listen(0, '127.0.0.1', r))
  return `http://127.0.0.1:${(server!.address() as AddressInfo).port}`
}

afterEach(async () => {
  server?.closeAllConnections()
  await new Promise(r => (server ? server.close(r) : r(undefined)))
  server = null
  seen = []
  plan = {}
  lock.failures = 0
  lock.calls = 0
})

const folder = () => mkdtempSync(join(tmpdir(), 'audio-'))

async function run(extra: Partial<DownloadOptions> = {}) {
  const dir = extra.folder ?? folder()
  const progress: number[] = []
  const result = await downloadFiles({
    baseUrl: await start(),
    folder: dir,
    files: FILES,
    onProgress: p => progress.push(p.bytesDone),
    freeBytes: async () => 10 ** 12,
    retryDelaysMs: [0, 0, 0],
    progressEveryMs: 0,
    ...extra,
  })
  return { dir, result, progress }
}

describe('downloadFiles', () => {
  it('downloads every file and reports progress', async () => {
    const { dir, result, progress } = await run()
    expect(result).toEqual({ kind: 'done' })
    expect(readFileSync(join(dir, FILES[0].name))).toEqual(A)
    expect(readFileSync(join(dir, FILES[1].name))).toEqual(B)
    expect(progress.at(-1)).toBe(A.length + B.length)
    expect(readdirSync(dir).sort()).toEqual(FILES.map(f => f.name))
  })

  it('skips finished files and deletes its own leftover part files only', async () => {
    const dir = folder()
    writeFileSync(join(dir, FILES[0].name), A)
    writeFileSync(join(dir, `${FILES[1].name}.part`), 'half')
    writeFileSync(join(dir, 'other.zip.part'), 'someone else')
    const { result } = await run({ folder: dir })
    expect(result).toEqual({ kind: 'done' })
    expect(seen).toEqual([FILES[1].name])
    expect(readdirSync(dir).sort()).toEqual([...FILES.map(f => f.name), 'other.zip.part'])
  })

  it('downloads again a file of the wrong size', async () => {
    const dir = folder()
    writeFileSync(join(dir, FILES[0].name), 'short')
    await run({ folder: dir })
    expect(seen).toEqual([FILES[0].name, FILES[1].name])
    expect(readFileSync(join(dir, FILES[0].name))).toEqual(A)
  })

  it('retries a failed file, then carries on', async () => {
    plan[FILES[0].name] = ['fail', 'short']
    const { result } = await run()
    expect(result).toEqual({ kind: 'done' })
    expect(seen.filter(n => n === FILES[0].name)).toHaveLength(3)
  })

  it('gives up after three retries and keeps the files already finished', async () => {
    plan[FILES[1].name] = ['fail', 'fail', 'fail', 'fail']
    const { dir, result } = await run()
    expect(result.kind).toBe('error')
    expect((result as { message: string }).message).toContain(FILES[1].name)
    expect(seen.filter(n => n === FILES[1].name)).toHaveLength(4)
    expect(readdirSync(dir)).toEqual([FILES[0].name])
  })

  it('stops when cancelled and leaves no part file', async () => {
    plan[FILES[0].name] = ['stall']
    const abort = new AbortController()
    const dir = folder()
    const pending = run({ folder: dir, signal: abort.signal, onProgress: p => p.bytesDone > 0 && abort.abort() })
    const { result } = await pending
    expect(result).toEqual({ kind: 'canceled' })
    expect(readdirSync(dir)).toEqual([])
  })

  it('does not start without room for the missing files', async () => {
    const dir = folder()
    writeFileSync(join(dir, FILES[0].name), A)
    const { result } = await run({ folder: dir, freeBytes: async () => 1000 })
    expect(result).toEqual({ kind: 'no-space', needed: B.length + SPACE_MARGIN, free: 1000 })
    expect(seen).toEqual([])
  })

  it('treats a silent connection as a failed attempt and retries it', async () => {
    plan[FILES[0].name] = ['stall', 'stall', 'stall', 'stall']
    const { dir, result } = await run({ stallMs: 200 })
    expect(result.kind).toBe('error')
    expect(seen.filter(n => n === FILES[0].name)).toHaveLength(4)
    expect(readdirSync(dir)).toEqual([])
  })

  it('recovers when a later attempt after a stall succeeds', async () => {
    plan[FILES[0].name] = ['stall']
    const { dir, result } = await run({ stallMs: 200 })
    expect(result).toEqual({ kind: 'done' })
    expect(readdirSync(dir).sort()).toEqual(FILES.map(f => f.name))
  })

  it('returns an error instead of rejecting when the folder cannot be created', async () => {
    const file = join(folder(), 'plain')
    writeFileSync(file, 'x')
    const { result } = await run({ folder: join(file, 'sub') })
    expect(result.kind).toBe('error')
    expect((result as { message: string }).message).toContain('Could not use the folder')
  })

  it('waits out a briefly locked file instead of downloading it again', async () => {
    lock.failures = 2
    const { dir, result } = await run()
    expect(result).toEqual({ kind: 'done' })
    expect(seen).toEqual(FILES.map(f => f.name))
    expect(lock.calls).toBe(4)
    expect(readdirSync(dir).sort()).toEqual(FILES.map(f => f.name))
  })

  it('says why a request failed', async () => {
    const fetchImpl = (async () => {
      throw new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND archive.org') })
    }) as unknown as typeof fetch
    const { result } = await run({ fetchImpl, retryDelaysMs: [] })
    expect(result).toEqual({ kind: 'error', message: `Could not download ${FILES[0].name}: fetch failed (getaddrinfo ENOTFOUND archive.org)` })
  })

  it('creates the folder', async () => {
    const dir = join(folder(), 'new', 'place')
    const { result } = await run({ folder: dir })
    expect(result).toEqual({ kind: 'done' })
    expect(existsSync(join(dir, FILES[1].name))).toBe(true)
  })
})

describe('removePartFiles', () => {
  it('deletes only the part files of the listed names, and ignores a missing folder', async () => {
    const dir = folder()
    writeFileSync(join(dir, `${FILES[0].name}.part`), 'x')
    writeFileSync(join(dir, FILES[0].name), 'x')
    writeFileSync(join(dir, 'other.zip.part'), 'x')
    await removePartFiles(dir, FILES.map(f => f.name))
    expect(readdirSync(dir).sort()).toEqual([FILES[0].name, 'other.zip.part'])
    await expect(removePartFiles(join(dir, 'missing'), FILES.map(f => f.name))).resolves.toBeUndefined()
  })
})
