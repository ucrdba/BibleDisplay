import { strToU8, zipSync } from 'fflate'
import { deflateSync } from 'node:zlib'
import { testamentSlots } from '../../data/lib/commentary/sword'

/** A verse slot's content: a note's OSIS text, the same entry as the slot before ('link'), or nothing (null). */
export type FixtureEntry = string | 'link' | null

/** One testament's zCom files, every note in one zlib block. */
export function makeZCom(entries: FixtureEntry[], driver: 'zCom' | 'zCom4' = 'zCom') {
  const chunks: Buffer[] = []
  const records: [offset: number, size: number][] = []
  let offset = 0
  for (const e of entries) {
    if (e === 'link') records.push(records.at(-1) ?? [0, 0])
    else if (e === null) records.push([0, 0])
    else {
      const b = Buffer.from(e, 'utf8')
      chunks.push(b)
      records.push([offset, b.length])
      offset += b.length
    }
  }
  const bzz = deflateSync(Buffer.concat(chunks))
  const bzs = Buffer.alloc(12)
  bzs.writeUInt32LE(0, 0)
  bzs.writeUInt32LE(bzz.length, 4)
  bzs.writeUInt32LE(offset, 8)
  const size = driver === 'zCom4' ? 12 : 10
  const bzv = Buffer.alloc(records.length * size)
  records.forEach(([o, s], i) => {
    bzv.writeUInt32LE(0, i * size)
    bzv.writeUInt32LE(o, i * size + 4)
    if (size === 12) bzv.writeUInt32LE(s, i * size + 8)
    else bzv.writeUInt16LE(s, i * size + 8)
  })
  return { bzs, bzv, bzz }
}

/** The fixture Bible's chapters (tests/helpers/fixtureBible.ts): John 3:16-18 and 4:1, Mark 3:3. */
export const FIXTURE_COUNTS: Record<number, number[]> = { 41: [0, 0, 3], 43: [0, 0, 18, 1] }

/** A module zip like CrossWire's. `notes` is keyed "book.chapter.verse" (verse 0: introduction; chapter 0: the book's). */
export function makeModuleZip(o: {
  name: string
  driver?: 'zCom' | 'zCom4'
  counts?: Record<number, number[]>
  notes: Record<string, FixtureEntry>
  conf?: Record<string, string>
}): Uint8Array {
  const driver = o.driver ?? 'zCom'
  const dir = `modules/comments/zcom/${o.name}/`
  const conf = { ModDrv: driver, SourceType: 'OSIS', CompressType: 'ZIP', Versification: 'KJV', DataPath: `./${dir}`, ...o.conf }
  const files: Record<string, Uint8Array> = {
    [`mods.d/${o.name}.conf`]: strToU8(`[${o.name.toUpperCase()}]\n${Object.entries(conf).map(([k, v]) => `${k}=${v}`).join('\n')}\n`),
  }
  for (const t of ['ot', 'nt'] as const) {
    const entries = testamentSlots(t, o.counts ?? FIXTURE_COUNTS).map(s => (s ? (o.notes[`${s.book}.${s.chapter}.${s.verse}`] ?? null) : null))
    const z = makeZCom(entries, driver)
    files[`${dir}${t}.bzs`] = z.bzs
    files[`${dir}${t}.bzv`] = z.bzv
    files[`${dir}${t}.bzz`] = z.bzz
  }
  return zipSync(files)
}
