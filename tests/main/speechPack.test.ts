import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { DownloadOptions, DownloadResult } from '../../src/main/audio/librivoxDownload'
import { installedPack, installPack, loadSpeechPackInfo, type SpeechPackInfo } from '../../src/main/audio/speechPack'
import { makeZip } from '../helpers/makeZip'

const dir = () => mkdtempSync(join(tmpdir(), 'speech-'))
const PACK_JSON = JSON.stringify({ version: 1, command: ['python.exe', '-I', 'find-words.py'] })
const ZIP = makeZip([{ name: 'pack.json', data: PACK_JSON }, { name: 'find-words.py', data: 'print(1)', deflate: true }])
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')
const INFO: SpeechPackInfo = { version: 1, url: 'https://example.org/rel/bible-display-speech-1.zip', size: ZIP.length, sha256: sha(ZIP) }

/** A download that writes these bytes as the one file asked for. */
const serving = (bytes: Buffer) =>
  vi.fn(async (o: DownloadOptions): Promise<DownloadResult> => {
    mkdirSync(o.folder, { recursive: true })
    writeFileSync(join(o.folder, o.files[0].name), bytes)
    o.onProgress({ filesDone: 1, filesTotal: 1, bytesDone: bytes.length, bytesTotal: bytes.length })
    return { kind: 'done' }
  })
const opts = (root: string, download: ReturnType<typeof serving>) => ({
  root,
  info: INFO,
  download,
  onProgress: vi.fn(),
  signal: new AbortController().signal,
  freeBytes: async () => 10e9,
})

describe('loadSpeechPackInfo', () => {
  it('reads the address, size and checksum, and is null for the placeholder or a damaged file', () => {
    const d = dir()
    expect(loadSpeechPackInfo(d)).toBeNull()
    writeFileSync(join(d, 'speech-pack.json'), JSON.stringify({ version: 1, url: '', size: 0, sha256: '' }))
    expect(loadSpeechPackInfo(d)).toBeNull()
    writeFileSync(join(d, 'speech-pack.json'), JSON.stringify(INFO))
    expect(loadSpeechPackInfo(d)).toEqual(INFO)
    writeFileSync(join(d, 'speech-pack.json'), JSON.stringify({ ...INFO, url: 'http://example.org/x.zip' }))
    expect(loadSpeechPackInfo(d)).toBeNull()
    writeFileSync(join(d, 'speech-pack.json'), '{')
    expect(loadSpeechPackInfo(d)).toBeNull()
  })
})

describe('installPack', () => {
  it('downloads, checks and unpacks the pack, then finds it without downloading again', async () => {
    const root = dir()
    const download = serving(ZIP)
    const r = await installPack(opts(root, download))
    expect(r).toEqual({ kind: 'done', pack: { dir: join(root, '1'), command: ['python.exe', '-I', 'find-words.py'] } })
    expect(download.mock.calls[0][0]).toMatchObject({ baseUrl: 'https://example.org/rel', files: [{ name: 'bible-display-speech-1.zip', size: ZIP.length }] })
    expect(existsSync(join(root, '1', 'find-words.py'))).toBe(true)
    expect(readdirSync(root)).toEqual(['1'])
    expect(await installedPack(root)).toEqual({ dir: join(root, '1'), command: ['python.exe', '-I', 'find-words.py'] })
  })

  it('says so in plain words when the pack cannot be unpacked', async () => {
    const root = dir()
    const bad = Buffer.from('not a zip file at all')
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await installPack({ ...opts(root, serving(bad)), info: { ...INFO, size: bad.length, sha256: sha(bad) } })
    spy.mockRestore()
    expect(r).toEqual({ kind: 'error', message: 'The speech tool could not be set up. Try again.' })
  })

  it('deletes a download whose checksum is wrong and runs nothing from it', async () => {
    const root = dir()
    const bad = Buffer.from(ZIP)
    bad[bad.length - 30] ^= 0xff
    const r = await installPack(opts(root, serving(bad)))
    expect(r).toEqual({ kind: 'error', message: 'The speech tool did not download correctly. Try again.' })
    expect(readdirSync(root)).toEqual([])
    expect(await installedPack(root)).toBeNull()
  })

  it('says how much room it needs', async () => {
    const root = dir()
    const r = await installPack({ ...opts(root, serving(ZIP)), info: { ...INFO, size: 250e6 }, freeBytes: async () => 100e6 })
    expect(r.kind).toBe('error')
    expect((r as { message: string }).message).toMatch(/^The speech tool needs 1,000 MB free on drive /)
  })

  it('passes on a cancelled or failed download', async () => {
    const root = dir()
    const cancel = vi.fn(async (): Promise<DownloadResult> => ({ kind: 'canceled' }))
    expect(await installPack({ ...opts(root, serving(ZIP)), download: cancel })).toEqual({ kind: 'canceled' })
    const fail = vi.fn(async (): Promise<DownloadResult> => ({ kind: 'error', message: 'offline' }))
    expect(await installPack({ ...opts(root, serving(ZIP)), download: fail })).toEqual({ kind: 'error', message: 'offline' })
  })
})

describe('installedPack', () => {
  it('is null for a missing, damaged or other-version pack', async () => {
    const root = dir()
    expect(await installedPack(root)).toBeNull()
    mkdirSync(join(root, '1'))
    writeFileSync(join(root, '1', 'pack.json'), JSON.stringify({ version: 2, command: ['x'] }))
    expect(await installedPack(root)).toBeNull()
    writeFileSync(join(root, '1', 'pack.json'), JSON.stringify({ version: 1, command: [] }))
    expect(await installedPack(root)).toBeNull()
  })
})
