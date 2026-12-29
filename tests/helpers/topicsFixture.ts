import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildTopics } from '../../data/lib/topics/buildTopics'
import { makeFixtureBible } from './fixtureBible'
import { makeLexiconZip } from './lexiconFixture'

const nave = (heading: string, body: string): [string, string] => [heading, `<entryFree n="${heading}">\n<def>\n${body}</def>\n</entryFree>`]

export const NAVE = makeLexiconZip([
  nave('LOVE', '<lb/>→ OF GOD <ref osisRef="John.3.16">Joh 3:16</ref>,<ref osisRef="John.3.17">17</ref>\n<list>\n<item>Shown <ref osisRef="John.3.16-John.3.18">Joh 3:16-18</ref></item>\n<item>See <ref target="Nave:SIN">SIN&amp;gt;</ref></item>\n<item>See <ref target="Nave:NOBODY">NOBODY</ref></item>\n</list>\n<lb/>→ &#8220;Wrong&#8221; <ref osisRef="John.3.99">Joh 3:99</ref>\n'),
  nave('SIN', '<lb/>1. Desert of <ref osisRef="Mark.3.3">Mr 3:3</ref>\n'),
  nave('SIN', '<lb/>→ Of the world, and much more of it <ref osisRef="John.3">Joh 3</ref>\n'),
])
export const TORREY = makeLexiconZip(
  [
    ['LOVE OF GOD, THE', '- Is great, to all\r\nthe<br />world<br /><scripRef>Joh 3:16,17; 4:1</scripRef><br /><br />- SHOWN<br />. In his Son<br /><scripRef>Joh 3:,16; Joh 3:18</scripRef><br /><br />. See <term>FAITH in him</term>'],
    ['FAITH IN HIM', '- Commanded<br /><scripRef>Mr 3:3</scripRef>'],
  ],
  { driver: 'RawLD' },
)

/** A topics file made from the two small books above. */
export function makeFixtureTopics(): string {
  const path = join(mkdtempSync(join(tmpdir(), 'topics-')), 'topics.db')
  buildTopics(makeFixtureBible(), path, { nave: NAVE, torrey: TORREY })
  return path
}
