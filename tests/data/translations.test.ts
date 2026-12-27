import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { lineUp, writeTranslation } from '../../data/lib/translations/buildTranslation'
import { checkTranslations } from '../../data/lib/translations/checkTranslations'
import type { TranslationSource } from '../../data/lib/translations/sources'
import { parseVerses } from '../../data/lib/translations/usfm'
import { BibleDb } from '../../src/main/bibleDb'
import { Translations } from '../../src/main/translations'

const texts = (usfm: string) => parseVerses(usfm).map(v => [`${v.chapter}:${v.verse}`, v.text])

describe('reading a USFM book', () => {
  it('keeps the words of the verses and nothing else', () => {
    const book = [
      '\ufeff\\id PSA', '\\h Psalms', '\\mt1 The Psalms', '\\c 3', '\\s1 A heading', '\\d A Psalm by David.',
      '\\q1', '\\v 1 \\w LORD|strong="H3068"\\w*, how \\add many\\add* are',
      '\\q2 my foes!\\f + \\fr 3:1 \\ft Or \\+wh x\\+wh*\\f* ', '\\qc ב BETH.', '\\b', '\\q1', '\\v 2 Is it so \\x - \\xt Ps 1:1\\x*? \\qs Selah.\\qs*',
      '\\c 4', '\\p', '\\v 1 The \\nd Lord\\nd*’s day.',
    ].join('\r\n')
    expect(texts(book)).toEqual([
      ['3:1', 'LORD, how many are my foes!'],
      ['3:2', 'Is it so? Selah.'],
      ['4:1', 'The Lord’s day.'],
    ])
  })

  it('gives a verse with only a footnote no text', () => {
    expect(texts('\\c 8\n\\p\n\\v 36 See.\n\\v 37 \\f + \\ft Some add a verse.\\f*\n\\v 38 He went.')).toEqual([['8:36', 'See.'], ['8:37', ''], ['8:38', 'He went.']])
  })

  it('marks the words of Jesus, over lines and in parts', () => {
    const [a, b] = parseVerses('\\c 5\n\\v 3 \\wj “Blessed are the poor,\\wj*\n\\q2 \\wj for theirs.”\\wj* He sat.\n\\v 4 He said, \\wj \\+w Come|strong="G1"\\+w*.\\wj*')
    expect(a.redLetter.map(s => a.text.slice(s.start, s.end))).toEqual(['“Blessed are the poor,', 'for theirs.”'])
    expect(b.redLetter.map(s => b.text.slice(s.start, s.end))).toEqual(['Come.'])
  })

  it('refuses a verse number it does not know, such as 3-4', () => {
    expect(() => parseVerses('\\c 1\n\\v 3-4 Two.')).toThrow('3-4')
  })
})

const SOURCE: TranslationSource = {
  id: 'tst', short: 'Test', name: 'Test Version', position: 1, copyright: 'None', terms: 'Free', folder: 'x',
  missing: ['45.1.2'], moved: [['45.1.3', '45.2.1']],
}
const KJV = [1, 2, 3].map(verse => ({ bookId: 45, chapter: 1, verse }))
const OWN = '\\c 1\n\\v 1 One.\n\\v 2 \\f + \\ft No.\\f*\n\\v 3 \\f + \\ft See 2:1.\\f*\n\\c 2\n\\v 1 Three.'
const line = (usfm: string, source = SOURCE) => lineUp(source, new Map([[45, parseVerses(usfm)]]), KJV)

describe('lining a translation up with the KJV', () => {
  it('puts moved verses beside their partners and leaves the missing ones out', () => {
    const { verses, problems } = line(OWN)
    expect(problems).toEqual([])
    expect(verses.map(v => [v.at.verse, `${v.chapter}:${v.verse}`, v.text])).toEqual([[1, '1:1', 'One.'], [3, '2:1', 'Three.']])
  })

  it('stops at anything it does not know about', () => {
    expect(line(OWN.replace('One.', '')).problems).toEqual(['Test: 45.1.1 is not there'])
    expect(line(OWN.replace('\\v 2 ', '\\v 2 Two. ')).problems).toEqual(['Test: 45.1.2 is there, but is listed as missing'])
    expect(line(`${OWN}\n\\v 2 More.`).problems).toEqual(['Test: 45.2.2 is not in the KJV'])
    expect(line(`${OWN}\n\\v 1 Again.`).problems).toEqual(['Test: 45.2.1 is there twice'])
    expect(line(OWN.replace('One.', 'One|x.')).problems[0]).toContain('markup')
  })
})

describe('the translation files', () => {
  let dir: string
  beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'translations-'))))
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
    vi.restoreAllMocks()
  })
  const write = (source: Partial<TranslationSource>, usfm = OWN) => writeTranslation({ ...SOURCE, ...source }, line(usfm).verses, join(dir, `${source.id ?? 'tst'}.db`))

  it('are listed in order and read back with their red letters and own numbers', () => {
    write({ id: 'b', short: 'B', position: 2 })
    write({ id: 'a', short: 'A', position: 1 }, OWN.replace('One.', '\\wj One\\wj*.'))
    const t = new Translations(dir)
    expect(t.list()).toEqual([
      { id: 'a', short: 'A', name: 'Test Version', copyright: 'None', terms: 'Free' },
      { id: 'b', short: 'B', name: 'Test Version', copyright: 'None', terms: 'Free' },
    ])
    expect(t.rows('a')).toEqual([[45, 1, 1, 'One.', [[0, 3]], null], [45, 1, 3, 'Three.', null, '2:1']])
    expect(() => t.rows('../bible')).toThrow('no such translation')
    expect(() => t.rows(3)).toThrow('no such translation')
  })

  it('that are damaged are left out, and the others still work', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    write({ id: 'a' })
    writeFileSync(join(dir, 'bad.db'), 'not a database')
    expect(new Translations(dir).list().map(t => t.id)).toEqual(['a'])
    expect(error).toHaveBeenCalledTimes(1)
    expect(new Translations(join(dir, 'nowhere')).list()).toEqual([])
  })

  it('give the verses that are not there, and the ones that moved', () => {
    write({ id: 'a' })
    const kjv = KJV.map(v => [v.bookId, v.chapter, v.verse, `v${v.verse}`] as [number, number, number, string])
    expect(new Translations(dir).missing(kjv)).toEqual({
      verses: [{ bookId: 45, chapter: 1, verse: 2, text: 'v2', notIn: ['a'] }],
      moved: [{ id: 'a', kjv: 'Romans 1:3', own: 'Romans 2:1' }],
    })
  })

  it('of the app are whole and clean', () => {
    const bible = BibleDb.open(join(process.cwd(), 'resources', 'bible.db'))
    const kjv = bible.allVerses()
    bible.close()
    const real = join(process.cwd(), 'resources', 'translations')
    expect(checkTranslations(real, kjv)).toEqual([])
    const { verses, moved } = new Translations(real).missing(kjv)
    expect(verses).toHaveLength(16)
    expect(verses.filter(v => v.notIn.includes('web')).map(v => `${v.bookId}.${v.chapter}.${v.verse}`)).toEqual(['42.17.36', '44.8.37', '44.15.34', '44.24.7'])
    expect(moved).toEqual([{ id: 'web', kjv: 'Romans 16:25-27', own: 'Romans 14:24-26' }])
    // The check sees a verse too few.
    expect(checkTranslations(real, kjv.slice(1)).length).toBeGreaterThan(0)
  }, 20_000)
})
