// Extracts a zip of stored and deflated files (what Python's zipfile writes). No zip64, no encryption.
import { mkdir, open, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { inflateRaw } from 'node:zlib'

const inflate = promisify(inflateRaw)

/** The entry's path inside `dest`, or an error for a name that would land outside it. */
function safePath(dest: string, name: string): string {
  const parts = name.replace(/\\/g, '/').split('/')
  if (name.startsWith('/') || name.startsWith('\\') || name.includes(':') || parts.includes('..')) {
    throw new Error(`The zip has an unsafe file name: ${name}`)
  }
  return join(dest, ...parts.filter(p => p !== ''))
}

/** Writes every file of the zip under `dest`; returns how many files it wrote. */
export async function unzip(zipPath: string, dest: string): Promise<number> {
  const f = await open(zipPath, 'r')
  try {
    const { size } = await f.stat()
    const tailLength = Math.min(size, 22 + 65535)
    const tail = Buffer.alloc(tailLength)
    await f.read(tail, 0, tailLength, size - tailLength)
    let end = -1
    for (let i = tailLength - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === 0x06054b50) {
        end = i
        break
      }
    }
    if (end < 0) throw new Error('The file is not a zip.')
    const count = tail.readUInt16LE(end + 10)
    const cdSize = tail.readUInt32LE(end + 12)
    const cdOffset = tail.readUInt32LE(end + 16)
    if (count === 0xffff || cdOffset === 0xffffffff) throw new Error('The zip is too large (zip64 is not supported).')
    const cd = Buffer.alloc(cdSize)
    await f.read(cd, 0, cdSize, cdOffset)
    await mkdir(dest, { recursive: true })
    let written = 0
    let p = 0
    for (let k = 0; k < count; k++) {
      if (cd.readUInt32LE(p) !== 0x02014b50) throw new Error('The zip is damaged.')
      const flags = cd.readUInt16LE(p + 8)
      const method = cd.readUInt16LE(p + 10)
      const compSize = cd.readUInt32LE(p + 20)
      const fullSize = cd.readUInt32LE(p + 24)
      const nameLength = cd.readUInt16LE(p + 28)
      const extraLength = cd.readUInt16LE(p + 30)
      const commentLength = cd.readUInt16LE(p + 32)
      const localOffset = cd.readUInt32LE(p + 42)
      const name = cd.toString('utf8', p + 46, p + 46 + nameLength)
      p += 46 + nameLength + extraLength + commentLength
      if (flags & 1) throw new Error('The zip is encrypted.')
      const target = safePath(dest, name)
      if (name.endsWith('/') || name.endsWith('\\')) {
        await mkdir(target, { recursive: true })
        continue
      }
      const local = Buffer.alloc(30)
      await f.read(local, 0, 30, localOffset)
      if (local.readUInt32LE(0) !== 0x04034b50) throw new Error('The zip is damaged.')
      const dataAt = localOffset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28)
      const body = Buffer.alloc(compSize)
      await f.read(body, 0, compSize, dataAt)
      let data: Buffer
      if (method === 0) data = body
      else if (method === 8) data = await inflate(body)
      else throw new Error(`The zip uses a packing method this cannot read (${method}).`)
      if (data.length !== fullSize) throw new Error('The zip is damaged.')
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, data)
      written++
    }
    return written
  } finally {
    await f.close()
  }
}
