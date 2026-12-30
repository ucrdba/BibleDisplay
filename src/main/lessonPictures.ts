import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isPictureName } from '../shared/slides'

export const PICTURE_MAX_BYTES = 100 * 1024 * 1024

const starts = (b: Uint8Array, bytes: number[]) => bytes.every((x, i) => b[i] === x)
/** png or jpg by what is in it, whatever it is called; null for anything else. */
export function pictureKind(b: Uint8Array): 'png' | 'jpg' | null {
  if (starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png'
  return starts(b, [0xff, 0xd8, 0xff]) ? 'jpg' : null
}

/** The name the store gives a picture, or null when it is not one it keeps. */
export function pictureName(b: Uint8Array): string | null {
  const kind = b.byteLength <= PICTURE_MAX_BYTES ? pictureKind(b) : null
  return kind && `${createHash('sha256').update(b).digest('hex')}.${kind}`
}

/** The pictures of the open lesson, each a file named by its contents. */
export class LessonPictures {
  constructor(private readonly dir: string) {}

  /** The file of a stored picture; null for any other name, or when it is not there. */
  path(name: unknown): string | null {
    if (!isPictureName(name)) return null
    const file = join(this.dir, name)
    return existsSync(file) ? file : null
  }

  read(name: string): Uint8Array | null {
    const file = this.path(name)
    return file ? readFileSync(file) : null
  }

  /** Keeps a picture and returns its name; null when it is not a PNG or JPEG, or is too large. */
  add(bytes: Uint8Array): string | null {
    const name = pictureName(bytes)
    if (!name || this.path(name)) return name
    mkdirSync(this.dir, { recursive: true })
    const file = join(this.dir, name)
    writeFileSync(`${file}.part`, bytes)
    renameSync(`${file}.part`, file)
    return name
  }

  /** Removes stored pictures that are not in use. Nothing but the store's own files is touched. */
  clean(used: Iterable<string>): void {
    const keep = new Set(used)
    if (!existsSync(this.dir)) return
    for (const f of readdirSync(this.dir)) {
      const own = isPictureName(f.replace(/\.part$/, ''))
      if (own && !keep.has(f)) rmSync(join(this.dir, f), { force: true })
    }
  }
}

/** The name in a lesson-picture://store/<name> address, or null. */
export function pictureFromUrl(url: string): string | null {
  const m = /^lesson-picture:\/\/store\/([^/?#]+)$/.exec(url)
  return m && isPictureName(m[1]) ? m[1] : null
}
