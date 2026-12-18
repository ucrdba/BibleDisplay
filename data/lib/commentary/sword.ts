import { inflateSync } from 'node:zlib'

/** One verse slot of a SWORD commentary: where its note sits in the uncompressed blocks, and the note. */
export interface SwordEntry {
  block: number
  offset: number
  size: number
  text: string
}

export interface ZComFiles {
  /** *.bzs: 12 bytes per compressed block. */
  bzs: Uint8Array
  /** *.bzv: one record per verse slot (10 bytes in zCom, 12 in zCom4). */
  bzv: Uint8Array
  /** *.bzz: the zlib-compressed blocks. */
  bzz: Uint8Array
}

/** A verse slot in KJV versification: a book's introduction (chapter 0), a chapter's introduction (verse 0) or a verse. */
export interface Slot {
  book: number
  chapter: number
  verse: number
}

export class SwordError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SwordError'
  }
}

const buffer = (u: Uint8Array) => Buffer.from(u.buffer, u.byteOffset, u.byteLength)

/** Every verse slot of one testament of a zCom or zCom4 module whose blocks are zlib-compressed. */
export function readZCom(files: ZComFiles, driver: 'zCom' | 'zCom4'): SwordEntry[] {
  const bzs = buffer(files.bzs)
  const bzv = buffer(files.bzv)
  const bzz = buffer(files.bzz)
  const recordSize = driver === 'zCom4' ? 12 : 10
  if (bzs.length % 12 !== 0 || bzv.length % recordSize !== 0) throw new SwordError(`The ${driver} index files have the wrong size`)
  const blocks: Buffer[] = []
  for (let i = 0; i < bzs.length; i += 12) {
    const offset = bzs.readUInt32LE(i)
    const size = bzs.readUInt32LE(i + 4)
    if (offset + size > bzz.length) throw new SwordError(`Block ${i / 12} runs past the end of the data file`)
    blocks.push(inflateSync(bzz.subarray(offset, offset + size)))
  }
  const entries: SwordEntry[] = []
  for (let i = 0; i < bzv.length; i += recordSize) {
    const block = bzv.readUInt32LE(i)
    const offset = bzv.readUInt32LE(i + 4)
    const size = recordSize === 12 ? bzv.readUInt32LE(i + 8) : bzv.readUInt16LE(i + 8)
    if (size === 0) {
      entries.push({ block, offset, size, text: '' })
      continue
    }
    const data = blocks[block]
    if (!data || offset + size > data.length) throw new SwordError(`Verse slot ${i / recordSize} points outside its block`)
    entries.push({ block, offset, size, text: data.subarray(offset, offset + size).toString('utf8') })
  }
  return entries
}

/**
 * The verse slots of one testament in SWORD's order: two heading slots (null), then for each book its introduction, and
 * for each chapter its introduction and its verses. `counts[book]` lists each chapter's number of verses.
 */
export function testamentSlots(testament: 'ot' | 'nt', counts: Record<number, number[]>): (Slot | null)[] {
  const [first, last] = testament === 'ot' ? [1, 39] : [40, 66]
  const slots: (Slot | null)[] = [null, null]
  for (let book = first; book <= last; book++) {
    slots.push({ book, chapter: 0, verse: 0 })
    ;(counts[book] ?? []).forEach((verses, i) => {
      slots.push({ book, chapter: i + 1, verse: 0 })
      for (let verse = 1; verse <= verses; verse++) slots.push({ book, chapter: i + 1, verse })
    })
  }
  return slots
}
