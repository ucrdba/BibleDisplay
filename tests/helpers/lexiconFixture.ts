import { strToU8, zipSync } from 'fflate'
import { deflateSync } from 'node:zlib'

const u32 = (...n: number[]) => {
  const b = Buffer.alloc(n.length * 4)
  n.forEach((x, i) => b.writeUInt32LE(x, i * 4))
  return b
}

/** A SWORD dictionary module like CrossWire's, holding these entries in order. */
export function makeLexiconZip(
  entries: [key: string, text: string][],
  { driver = 'zLD', conf = {} }: { driver?: 'zLD' | 'RawLD'; conf?: Record<string, string> } = {},
): Uint8Array {
  const path = 'modules/lexdict/test/dict'
  const lines = { ModDrv: driver, DataPath: `./${path}`, DistributionLicense: 'Public Domain', ...(driver === 'zLD' ? { CompressType: 'ZIP', Encoding: 'UTF-8' } : {}), ...conf }
  const files: Record<string, Uint8Array> = { 'mods.d/test.conf': strToU8(`[Test]\n${Object.entries(lines).map(([k, v]) => `${k}=${v}`).join('\n')}\n`) }
  const idx: Buffer[] = []
  const dat: Buffer[] = []
  let at = 0
  const record = (b: Buffer) => {
    if (driver === 'zLD') idx.push(u32(at, b.length))
    else {
      const size = Buffer.alloc(2)
      size.writeUInt16LE(b.length)
      idx.push(u32(at), size)
    }
    dat.push(b)
    at += b.length
  }
  if (driver === 'RawLD') entries.forEach(([k, t]) => record(Buffer.from(`${k}\r\n${t}`, 'latin1')))
  else {
    const texts = entries.map(([, t]) => Buffer.from(`${t}\0`))
    let from = 4 + texts.length * 8
    const table = texts.map(t => {
      const e = u32(from, t.length)
      from += t.length
      return e
    })
    const zdt = deflateSync(Buffer.concat([u32(texts.length), ...table, ...texts]))
    files[`${path}.zdt`] = zdt
    files[`${path}.zdx`] = u32(0, zdt.length)
    entries.forEach(([k], i) => record(Buffer.concat([Buffer.from(`${k}\r\n`), u32(0, i)])))
  }
  files[`${path}.idx`] = Buffer.concat(idx)
  files[`${path}.dat`] = Buffer.concat(dat)
  return zipSync(files)
}

export const EASTON = makeLexiconZip([
  ['BAPTISM, CHRISTIAN', '<entryFree n="Baptism, Christian"><title>Baptism, Christian</title><p>An ordinance.</p></entryFree>'],
  ['MARK', '<entryFree n="Mark"><title>Mark</title><p>The evangelist.</p></entryFree>'],
  ['NICODEMUS', '<entryFree n="Nicodemus"><title>Nicodemus</title><p>A <foreign rend="italic">Pharisee</foreign> (<ref osisRef="Bible:John.3.16-John.3.17">John 3:16-17</ref>, <ref osisRef="Bible:John.3.18">99</ref>).</p><p>See <ref target="Easton:PHARISEES">PHARISEES</ref> and <ref target="Easton:NOBODY">NOBODY</ref>.</p></entryFree>'],
  ['PHARISEES', '<entryFree n="Pharisees"><title>Pharisees</title><p>Separatists &amp; more.</p></entryFree>'],
])
export const SMITH = makeLexiconZip(
  [
    ['ABEL', 'A son of Adam.'],
    ['ABEL', 'A city.'],
    ['ABIA, ABIAH, OR ABIJAH', '<ol> <li>First. (<scripRef passage="joh 3:16">John\xa03:16</scripRef>)</li> <li>Second.</li> </ol>'],
    ['MARY', 'Several women. See <term>MARY MAGDALENE</term>.'],
    ['MARY MAGDALENE', 'Of <i>Magdala</i>.'],
    ['NICODEMUS', 'A ruler of the Jews.'],
  ],
  { driver: 'RawLD' },
)
export const HITCHCOCK = makeLexiconZip([['ABIJAH', '<entryFree n="Abijah"><def>the Lord is my father</def></entryFree>'], ['NICODEMUS', '<entryFree n="Nicodemus"><def>victory of the people</def></entryFree>']])
