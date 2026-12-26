import { strFromU8, unzipSync } from 'fflate'
import { inflateSync } from 'node:zlib'
import { parseConf } from '../commentary/buildCommentary'

export class DictionaryBuildError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DictionaryBuildError'
  }
}

export interface LexiconEntry {
  /** As the module writes it, usually in capitals. */
  key: string
  text: string
}

/** SWORD modules that do not name an encoding are in Windows' Western one. */
type Encoding = 'utf-8' | 'windows-1252'
const decode = (b: Uint8Array, encoding: Encoding) => new TextDecoder(encoding, { fatal: true }).decode(b).replace(/\0+$/, '')

const buffer = (u: Uint8Array) => Buffer.from(u.buffer, u.byteOffset, u.byteLength)
/** A record is "KEY\r\n" or "KEY\n", then the rest. */
function splitRecord(record: Buffer, encoding: Encoding): { key: string; rest: Buffer } {
  const end = record.indexOf(10)
  if (end < 0) throw new DictionaryBuildError('A dictionary record has no heading')
  return { key: decode(record.subarray(0, end), encoding).trim(), rest: record.subarray(end + 1) }
}
function slice(data: Buffer, offset: number, size: number, what: string): Buffer {
  if (offset + size > data.length) throw new DictionaryBuildError(`${what} runs past the end of its file`)
  return data.subarray(offset, offset + size)
}

/** zLD: *.idx points into *.dat, whose records point to an entry of a zlib block in *.zdt (found through *.zdx). */
function readZld(idx: Buffer, dat: Buffer, zdx: Buffer, zdt: Buffer, encoding: Encoding): LexiconEntry[] {
  const blocks = new Map<number, Buffer>()
  const block = (n: number) => {
    let b = blocks.get(n)
    if (!b) {
      const at = slice(zdx, n * 8, 8, 'A block number')
      b = inflateSync(slice(zdt, at.readUInt32LE(0), at.readUInt32LE(4), `Block ${n}`))
      blocks.set(n, b)
    }
    return b
  }
  const out: LexiconEntry[] = []
  for (let i = 0; i < idx.length; i += 8) {
    const { key, rest } = splitRecord(slice(dat, idx.readUInt32LE(i), idx.readUInt32LE(i + 4), `Record ${i / 8}`), encoding)
    if (rest.length < 8) throw new DictionaryBuildError(`${key} has no text`)
    const b = block(rest.readUInt32LE(0))
    const entry = slice(b, 4 + rest.readUInt32LE(4) * 8, 8, key)
    out.push({ key, text: decode(slice(b, entry.readUInt32LE(0), entry.readUInt32LE(4), key), encoding) })
  }
  return out
}

/** RawLD: *.idx (offset, 16-bit size) points into *.dat, whose records hold the text itself. */
function readRawLd(idx: Buffer, dat: Buffer, encoding: Encoding): LexiconEntry[] {
  const out: LexiconEntry[] = []
  for (let i = 0; i < idx.length; i += 6) {
    const { key, rest } = splitRecord(slice(dat, idx.readUInt32LE(i), idx.readUInt16LE(i + 4), `Record ${i / 6}`), encoding)
    out.push({ key, text: decode(rest, encoding) })
  }
  return out
}

/** Every entry of a SWORD dictionary module, from CrossWire's zip of it. */
export function readLexicon(zip: Uint8Array): LexiconEntry[] {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(zip)
  } catch (e) {
    throw new DictionaryBuildError(`The module is not a zip file (${(e as Error).message})`)
  }
  const confName = Object.keys(files).find(n => /^mods\.d\/[^/]+\.conf$/i.test(n))
  if (!confName) throw new DictionaryBuildError('The zip has no mods.d/*.conf: is it a SWORD module?')
  const conf = parseConf(strFromU8(files[confName]))
  if (conf.DistributionLicense !== 'Public Domain') throw new DictionaryBuildError(`The module's license is ${conf.DistributionLicense}, not Public Domain`)
  const path = (conf.DataPath ?? '').replace(/^\.\//, '')
  const file = (ext: string) => {
    const f = files[`${path}.${ext}`]
    if (!f) throw new DictionaryBuildError(`The zip has no ${path}.${ext}`)
    return buffer(f)
  }
  const encoding: Encoding = conf.Encoding?.toUpperCase() === 'UTF-8' ? 'utf-8' : 'windows-1252'
  if (conf.ModDrv === 'RawLD') return readRawLd(file('idx'), file('dat'), encoding)
  if (conf.ModDrv === 'zLD' && conf.CompressType?.toUpperCase() === 'ZIP') return readZld(file('idx'), file('dat'), file('zdx'), file('zdt'), encoding)
  throw new DictionaryBuildError(`ModDrv ${conf.ModDrv} (${conf.CompressType}) is not supported`)
}
