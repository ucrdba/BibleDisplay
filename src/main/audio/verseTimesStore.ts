// The verse-times file a run of "Find verse times" adds to: the one in the recordings folder, or, when that folder
// cannot be written to, one in the settings folder for that recordings folder.
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { entryFits, OWN_VERSE_FILE, parseOwnVerseTimes, type OwnVerseEntry } from '../../shared/verseStarts'

/** The settings-folder file for a recordings folder that cannot be written to. */
export function fallbackVerseFile(userData: string, folder: string): string {
  const id = createHash('sha1').update(resolve(folder).toLowerCase()).digest('hex').slice(0, 16)
  return join(userData, 'verse-times', `${id}.json`)
}

async function readEntries(path: string): Promise<Record<string, OwnVerseEntry>> {
  try {
    return parseOwnVerseTimes(await readFile(path, 'utf8'))?.files ?? {}
  } catch {
    return {}
  }
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms))

/** Writes through a .tmp file; a brief lock (antivirus, indexer, cloud sync) is waited out. */
async function writeEntries(path: string, files: Record<string, OwnVerseEntry>): Promise<void> {
  const tmp = `${path}.tmp`
  await writeFile(tmp, JSON.stringify({ version: 2, files }))
  for (let attempt = 1; ; attempt++) {
    try {
      await rename(tmp, path)
      return
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code
      if (attempt >= 5 || (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES')) {
        await rm(tmp, { force: true })
        throw e
      }
      await wait(500)
    }
  }
}

export class VerseTimesStore {
  private readonly added: Record<string, OwnVerseEntry> = {}
  private fallback = false

  private constructor(
    private readonly folderFile: string,
    private readonly fallbackFile: string,
    private readonly known: Record<string, OwnVerseEntry>[],
  ) {}

  static async open(folder: string, fallbackFile: string): Promise<VerseTimesStore> {
    const folderFile = join(folder, OWN_VERSE_FILE)
    return new VerseTimesStore(folderFile, fallbackFile, [await readEntries(folderFile), await readEntries(fallbackFile)])
  }

  /** The recording already has verse times, in either file or from this run. */
  fits(name: string, size: number, fingerprint: string): boolean {
    return [this.added, ...this.known].some(files => entryFits(files[name], size, fingerprint))
  }

  add(name: string, entry: OwnVerseEntry): void {
    this.added[name] = entry
  }

  get usedFallback(): boolean {
    return this.fallback
  }

  /** Saves what this run added, keeping every entry already in the file it writes. */
  async save(): Promise<void> {
    if (!this.fallback) {
      try {
        await writeEntries(this.folderFile, { ...(await readEntries(this.folderFile)), ...this.added })
        return
      } catch {
        this.fallback = true
      }
    }
    await mkdir(dirname(this.fallbackFile), { recursive: true })
    await writeEntries(this.fallbackFile, { ...(await readEntries(this.fallbackFile)), ...this.added })
  }
}
