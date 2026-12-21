import { createHash } from 'node:crypto'
import { closeSync, openSync, readSync, statSync } from 'node:fs'
import { open, stat } from 'node:fs/promises'

/** How much of each end of a recording the fingerprint reads. */
const PART = 64 * 1024

/** Where the two parts start: the beginning, and the last PART bytes (the same bytes again for a short file). */
const parts = (size: number): [number, number][] => {
  const n = Math.min(PART, size)
  return [[0, n], [Math.max(0, size - PART), n]]
}

const digest = (size: number, chunks: Buffer[]): string => {
  const h = createHash('sha1').update(String(size))
  for (const c of chunks) h.update(c)
  return h.digest('hex')
}

/**
 * A recording's fingerprint: a checksum of its size and of its first and last 64 KB. It is the same for every copy of
 * the recording, however it was copied, downloaded or bought, and different for another recording; dates play no part.
 * The verse-times file names the recording each entry was made for by its size and fingerprint.
 */
export function fingerprintSync(path: string): string {
  const { size } = statSync(path)
  const fd = openSync(path, 'r')
  try {
    return digest(size, parts(size).map(([at, n]) => {
      const b = Buffer.alloc(n)
      readSync(fd, b, 0, n, at)
      return b
    }))
  } finally {
    closeSync(fd)
  }
}

/** The same fingerprint, read without holding up the app. */
export async function fingerprint(path: string): Promise<string> {
  const { size } = await stat(path)
  const f = await open(path, 'r')
  try {
    const chunks: Buffer[] = []
    for (const [at, n] of parts(size)) {
      const b = Buffer.alloc(n)
      await f.read(b, 0, n, at)
      chunks.push(b)
    }
    return digest(size, chunks)
  } finally {
    await f.close()
  }
}
