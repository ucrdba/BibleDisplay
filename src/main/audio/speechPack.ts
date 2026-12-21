// The speech pack: embedded Python, faster-whisper, the base.en model and find-words.py, downloaded once into user data.
import { createHash } from 'node:crypto'
import { createReadStream, readFileSync } from 'node:fs'
import { mkdir, readFile, rm, statfs } from 'node:fs/promises'
import { join, parse } from 'node:path'
import { renameWhenFree, type DownloadOptions, type DownloadResult } from './librivoxDownload'
import { unzip } from './unzip'

export const SPEECH_PACK_VERSION = 1

/** Where this copy downloads the pack from: resources/audio/speech-pack.json, written when the pack is published. */
export interface SpeechPackInfo {
  version: number
  url: string
  size: number
  sha256: string
}

/** A pack on disk: its folder, and the command (pack.json) that runs find-words, relative to the folder. */
export interface InstalledPack {
  dir: string
  command: string[]
}

export type InstallResult = { kind: 'done'; pack: InstalledPack } | { kind: 'canceled' } | { kind: 'error'; message: string }

/** The pack this copy downloads; null when none is set up (the placeholder) or the file is damaged. */
export function loadSpeechPackInfo(audioDir: string): SpeechPackInfo | null {
  try {
    const i = JSON.parse(readFileSync(join(audioDir, 'speech-pack.json'), 'utf8')) as Partial<SpeechPackInfo>
    if (i.version !== SPEECH_PACK_VERSION) return null
    if (typeof i.url !== 'string' || !i.url.startsWith('https://')) return null
    if (!Number.isInteger(i.size) || (i.size as number) <= 0) return null
    if (typeof i.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(i.sha256)) return null
    return { version: i.version, url: i.url, size: i.size as number, sha256: i.sha256 }
  } catch {
    return null
  }
}

/** The finished pack under `root`, or null. Only a pack.json of this version marks a pack as finished. */
export async function installedPack(root: string): Promise<InstalledPack | null> {
  const dir = join(root, String(SPEECH_PACK_VERSION))
  try {
    const p = JSON.parse(await readFile(join(dir, 'pack.json'), 'utf8')) as { version?: unknown; command?: unknown }
    if (p.version !== SPEECH_PACK_VERSION || !Array.isArray(p.command) || p.command.length === 0) return null
    if (!p.command.every(c => typeof c === 'string' && c !== '')) return null
    return { dir, command: p.command as string[] }
  } catch {
    return null
  }
}

export interface InstallOptions {
  root: string
  info: SpeechPackInfo
  download(o: DownloadOptions): Promise<DownloadResult>
  onProgress(bytesDone: number, bytesTotal: number): void
  signal: AbortSignal
  /** Free bytes on the drive; defaults to asking the disk. */
  freeBytes?(path: string): Promise<number>
}

const sha256Of = (path: string) =>
  new Promise<string>((resolve, reject) => {
    const h = createHash('sha256')
    createReadStream(path)
      .on('data', d => h.update(d))
      .on('end', () => resolve(h.digest('hex')))
      .on('error', reject)
  })

const diskFree = async (path: string) => {
  const s = await statfs(path)
  return s.bavail * s.bsize
}

/** Downloads the pack, checks its SHA-256, and unpacks it into root/<version>. Nothing that fails the check is kept. */
export async function installPack(o: InstallOptions): Promise<InstallResult> {
  await mkdir(o.root, { recursive: true })
  // The zip, then everything unpacked from it (about two and a half times as much), with room to spare.
  const needed = o.info.size * 4
  if ((await (o.freeBytes ?? diskFree)(o.root)) < needed) {
    const mb = Math.ceil(needed / 1e6).toLocaleString('en-US')
    return { kind: 'error', message: `The speech tool needs ${mb} MB free on drive ${parse(o.root).root.replace(/\\$/, '')}.` }
  }
  const slash = o.info.url.lastIndexOf('/')
  const name = o.info.url.slice(slash + 1)
  const downloads = join(o.root, 'download')
  const unpacking = join(o.root, `${o.info.version}.unpacking`)
  const target = join(o.root, String(o.info.version))
  try {
    const r = await o.download({
      baseUrl: o.info.url.slice(0, slash),
      folder: downloads,
      files: [{ name, size: o.info.size }],
      onProgress: p => o.onProgress(p.bytesDone, p.bytesTotal),
      signal: o.signal,
      freeBytes: async () => Number.MAX_SAFE_INTEGER,
    })
    if (r.kind === 'canceled') return { kind: 'canceled' }
    if (r.kind === 'error') return r
    if (r.kind === 'no-space') return { kind: 'error', message: 'There is not enough free space for the speech tool.' }
    if ((await sha256Of(join(downloads, name))) !== o.info.sha256) {
      return { kind: 'error', message: 'The speech tool did not download correctly. Try again.' }
    }
    await rm(unpacking, { recursive: true, force: true })
    await unzip(join(downloads, name), unpacking)
    await rm(target, { recursive: true, force: true })
    await renameWhenFree(unpacking, target)
    const pack = await installedPack(o.root)
    return pack ? { kind: 'done', pack } : { kind: 'error', message: 'The speech tool is damaged. Try again.' }
  } catch (e) {
    console.error('The speech tool could not be set up:', e)
    return { kind: 'error', message: 'The speech tool could not be set up. Try again.' }
  } finally {
    await rm(downloads, { recursive: true, force: true })
    await rm(unpacking, { recursive: true, force: true })
  }
}
