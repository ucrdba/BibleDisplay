# Bible Dictionary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Look up people, places and things in Easton's and Smith's Bible dictionaries by clicking a word, right-clicking it, or typing a name.

**Architecture:** An import script turns three public-domain SWORD modules into two tables in `resources/bible.db`. The study window loads the list of headings once (about 340 KB), so finding, suggesting and the right-click item are immediate and are pure shared code; the main process only hands over one article at a time.

**Tech Stack:** Electron 44, React 19, TypeScript 7, better-sqlite3, fflate, Vitest 5, Playwright. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-26-bible-dictionary-design.md`

The code in Tasks 1 to 3 was tried on the real modules and the whole KJV while this plan was written. Three things differ from the spec's sketch, not from what the user sees: headings are matched in the window instead of in `bibleDb.ts`; Hitchcock's meanings are a column of the articles instead of a third dictionary; and a verse reference is stored as the text the verse box takes, which keeps `bible.db` at 60 MB.

## Global Constraints

- The dictionary is for the teacher: nothing of it goes to the display, the preview, prints or exports.
- Articles are text, never HTML, and are not edited. Each is shown with its dictionary's name.
- A click on a word never unfolds the Dictionary section; the right-click item does.
- Easton's is first; the last choice is remembered. The section starts folded.
- A reference is a link only when its target is real and agrees with its text.
- The import is one transaction and leaves the verse text unchanged.
- The zips are not committed. `resources/bible.db` is, once (Task 3).
- Many files use CRLF. Keep each file's own line endings.
- Leave the user's untracked files alone. Stage files by name, never `git add -A`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Never bump the version by hand. Building an installer and pushing are not part of this plan.
- One test file: `npm test -- tests/shared/dictionary.test.ts`. Types: `npm run typecheck`.

---

### Task 1: Finding the article for a word

**Files:** Create `src/shared/dictionary.ts`; test `tests/shared/dictionary.test.ts`.

**Interfaces — Produces:** `DICTIONARIES`, `DictionaryWork`, `isDictionaryWork`, `ArticleRun`, `ArticleBlock`, `ArticleText`, `DictionaryRow`, `ArticleHead`, `dictionaryKey(s)`, `keysAt(text, offset, strongs): string[][]`, `class DictionaryIndex { find(groups, prefer); suggest(typed) }`, `SUGGEST_MAX`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { DictionaryIndex, dictionaryKey, keysAt, SUGGEST_MAX, type DictionaryRow, type DictionaryWork } from '../../src/shared/dictionary'

const rows = (work: DictionaryWork, ...headings: string[]): DictionaryRow[] => headings.map(h => [dictionaryKey(h), work, h, 0])
const index = new DictionaryIndex([
  ...rows('easton', 'Nicodemus', 'Pharisees', 'King', 'Offering', 'Cherub', 'On', 'No', 'So', 'Reuben', 'Arimathea', 'Beersheba', 'Aaron', 'Mark', 'Mary', 'Saw', 'City', 'Baptism, Christian'),
  ...rows('smith', 'Nicodemus', 'Burnt Offering', 'Mary', 'Mary Magdalene', 'Mary the Virgin', 'Abrahams Bosom'),
  ['kings', 'easton', 'Kings, the Books of', 1],
  ['christian baptism', 'easton', 'Baptism, Christian', 1],
  ['baptism', 'easton', 'Baptism, Christian', 1],
])
/** What a click on the word at "|" finds. */
const click = (marked: string, prefer: DictionaryWork = 'easton', strongs: string | null = null) => {
  const offset = marked.indexOf('|')
  const f = index.find(keysAt(marked.replace('|', ''), offset, strongs), prefer)
  return f && `${f.head.work}: ${f.head.heading}`
}

describe('looking up a word', () => {
  it.each([
    ['named |Nicodemus, a ruler', 'easton: Nicodemus'],
    ['a |Pharisee', 'easton: Pharisees'],
    ['make thee |cherubims', 'easton: Cherub'],
    ["|Aaron's sons", 'easton: Aaron'],
    ['the |king’s son', 'easton: King'],
    ['the |cities', 'easton: City'],
    ['to |Beer-sheba', 'easton: Beersheba'],
    ['the |Reubenites', 'easton: Reuben'],
    ['Joseph of |Arimathaea', 'easton: Arimathea'],
    ['a |burnt offering', 'smith: Burnt Offering'],
    ['burnt |offerings unto', 'smith: Burnt Offering'],
    ['the |burnt, offering', null],
    ['an |offering', 'easton: Offering'],
    ["into |Abraham's bosom", 'smith: Abrahams Bosom'],
    ['the |loved', null],
    ['', null],
  ])('"%s" finds %s', (text, expected) => expect(click(text)).toBe(expected))

  it('takes little words as names only when their Strong’s number says so', () => {
    expect(click('priest of |On', 'easton', 'H204')).toBe('easton: On')
    expect(click('populous |No, that', 'easton', 'H4996')).toBe('easton: No')
    for (const t of ['|on the earth', '|No man', 'the |ones', 'he |saw', '|So Abram', 'set a |mark']) expect(click(t, 'easton', 'H1')).toBeNull()
    expect(click('surname was |Mark', 'easton', 'G3138')).toBe('easton: Mark')
  })
  it('prefers the chosen dictionary, and uses the other when only it has the article', () => {
    expect(click('|Nicodemus', 'smith')).toBe('smith: Nicodemus')
    expect(click('|Pharisees', 'smith')).toBe('easton: Pharisees')
  })
  it('gives the others that fit, from the same dictionary', () => {
    expect(index.find([['mary']], 'smith')!.also.map(h => h.heading)).toEqual(['Mary Magdalene', 'Mary the Virgin'])
    expect(index.find([['mary']], 'easton')!.also).toEqual([])
    expect(index.find([['christian baptism']], 'easton')!.head.heading).toBe('Baptism, Christian')
  })
})

describe('suggesting headings', () => {
  it('lists those it starts first, then later words, once each', () => {
    expect(index.suggest('MARY').map(s => s.heading)).toEqual(['Mary', 'Mary Magdalene', 'Mary the Virgin'])
    expect(index.suggest('o').map(s => s.heading)).toEqual(['Offering', 'On', 'Burnt Offering'])
    expect(index.suggest(' - ')).toEqual([])
  })
  it('stops at a dozen', () => {
    const many = new DictionaryIndex(rows('easton', ...Array.from({ length: 30 }, (_, i) => `Ab${String.fromCharCode(97 + (i % 26))}${i}`)))
    expect(many.suggest('ab')).toHaveLength(SUGGEST_MAX)
  })
})
```

- [ ] **Step 2:** `npm test -- tests/shared/dictionary.test.ts` — expect FAIL: module not found.
- [ ] **Step 3: Write `src/shared/dictionary.ts`**

```ts
export const DICTIONARIES = [
  { id: 'easton', short: "Easton's", name: "Easton's Bible Dictionary" },
  { id: 'smith', short: "Smith's", name: "Smith's Bible Dictionary" },
] as const
export type DictionaryWork = (typeof DICTIONARIES)[number]['id']
export const isDictionaryWork = (x: unknown): x is DictionaryWork => DICTIONARIES.some(d => d.id === x)

/** Part of a paragraph: plain text, italics, Bible references (`refs` as the verse box takes them), or a link to an article (its key) of the same dictionary. */
export type ArticleRun = string | { i: string } | { refs: string; text: string } | { see: string; text: string }
/** A paragraph, or a numbered list item. */
export interface ArticleBlock {
  n?: number
  runs: ArticleRun[]
}
export interface ArticleText {
  blocks: ArticleBlock[]
  /** What the name means, from Hitchcock; null when he does not have it. */
  meaning: string | null
}

/** One way to find an article. Rank 0: its heading; 1: another form of it. */
export type DictionaryRow = [key: string, work: DictionaryWork, heading: string, rank: 0 | 1]
export interface ArticleHead {
  work: DictionaryWork
  heading: string
}

/** A heading or a word as it is compared: no capitals, accents, apostrophes or hyphens. */
export const dictionaryKey = (s: string): string =>
  s
    .replace(/æ/gi, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’‘-]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/**
 * Words that are nearly always ordinary English although an article has the same name, with the Strong's numbers for
 * which they are the name (On and No are cities in Egypt, So was a king).
 */
const LITTLE_WORDS = new Map<string, string[]>([
  ['on', ['H203', 'H204']],
  ['no', ['H4996']],
  ['so', ['H5471']],
  ['put', ['H6316']],
  // The evangelist, not a mark; and the book is never named in the text.
  ['mark', ['G3138']],
  ['numbers', []],
  // As ordinary words these are nearly always a verb: only the animal, the metal, the flower and the tool.
  ['bear', ['H1677', 'G715']],
  ['lead', ['H5777']],
  ['rose', ['H2261']],
  ['saw', ['H4050', 'H4883']],
  ...'a an and any are as at be but by came come did do for from go had has hath have he her here him his how i if in into is it its let may me might mine my nay not now of off one or our out over own said saith say see she shall some such than that the their them then there these they thing things this those thou thy till to too two unto up upon us was way we well went were what when where which who whom why will with would ye yea you your'
    .split(' ')
    .map(w => [w, []] as [string, string[]]),
])

/** The ways a word may be written in a heading, the closest first. */
function forms(word: string): string[] {
  // "king's" is "king" before "kings".
  const k = dictionaryKey(word.replace(/['’]s$/, ''))
  const out = [k, dictionaryKey(word)]
  if (k.length > 3) {
    if (k.endsWith('ies')) out.push(`${k.slice(0, -3)}y`)
    if (k.endsWith('es')) out.push(k.slice(0, -2))
    if (k.endsWith('s') && !k.endsWith('ss')) out.push(k.slice(0, -1))
    if (k.endsWith('y')) out.push(`${k.slice(0, -1)}ies`)
    out.push(`${k}s`, `${k}es`)
    // "cherubims", "seraphim".
    const plural = /^(.{4,})ims?$/.exec(k)
    if (plural) out.push(plural[1])
    // "Reubenites", "Jezreelite", "Moabitess": the tribe or place, when the people have no article.
    const people = /^(.{3,})ite(?:s|ss)?$/.exec(k)
    if (people) out.push(people[1])
    if (SPELLINGS[k]) out.push(SPELLINGS[k])
  }
  // Not "ones" as "on".
  return [...new Set(out)].filter((f, i) => f && (i === 0 || !LITTLE_WORDS.has(f)))
}

/** The KJV's spelling, where the dictionaries have only another. */
const SPELLINGS: Record<string, string> = {
  arimathaea: 'arimathea', aminadab: 'amminadab', askelon: 'ashkelon', assyrian: 'assyria', assyrians: 'assyria', benjamite: 'benjamin',
  benjamites: 'benjamin', bethlehemjudah: 'bethlehem', bethshan: 'bethshean', galilaeans: 'galilee', gomorrha: 'gomorrah', grecia: 'greece',
  israelitish: 'israel', josedech: 'jehozadak', kadeshbarnea: 'kadesh', midianitish: 'midian', noe: 'noah', palestina: 'palestine',
  persians: 'persia', pharaohnechoh: 'necho', syrian: 'syria', syrians: 'syria',
}

const WORD = /[A-Za-zÀ-ɏ]+(?:['’-][A-Za-zÀ-ɏ]+)*['’]?/g
const LONGEST = 6

/** The keys to try for the word at an offset of a verse, in groups, the best first: the longest phrases it is in, then the word. */
export function keysAt(text: string, offset: number, strongs: string | null): string[][] {
  const words = [...text.matchAll(WORD)].map(m => ({ word: m[0], start: m.index, end: m.index + m[0].length }))
  const at = words.findIndex(w => w.start <= offset && offset <= w.end)
  if (at < 0) return []
  /** Only spaces before word i: a phrase does not run over punctuation. */
  const joined = (i: number) => /^\s+$/.test(text.slice(words[i - 1].end, words[i].start))
  let first = at
  let last = at
  while (first > 0 && at - first < LONGEST - 1 && joined(first)) first--
  while (last < words.length - 1 && last - at < LONGEST - 1 && joined(last + 1)) last++
  const groups: string[][] = []
  for (let n = Math.min(LONGEST, last - first + 1); n > 1; n--) {
    for (let from = Math.max(first, at - n + 1); from <= at && from + n - 1 <= last; from++) {
      const start = words.slice(from, from + n - 1).map(w => dictionaryKey(w.word)).join(' ')
      groups.push(forms(words[from + n - 1].word).map(end => `${start} ${end}`))
    }
  }
  const word = words[at].word
  const names = LITTLE_WORDS.get(dictionaryKey(word))
  if (!names) groups.push(forms(word))
  else if (strongs && names.includes(strongs)) groups.push([dictionaryKey(word)])
  return groups
}

const ALSO_MAX = 8
export const SUGGEST_MAX = 12

/** Finds articles by heading. Built once from the rows the Bible database has. */
export class DictionaryIndex {
  private readonly byKey = new Map<string, { head: ArticleHead; rank: 0 | 1 }[]>()
  private readonly rows: DictionaryRow[]

  constructor(rows: DictionaryRow[]) {
    this.rows = [...rows].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[3] - b[3]))
    for (const [key, work, heading, rank] of this.rows) {
      const list = this.byKey.get(key)
      const entry = { head: { work, heading }, rank }
      if (list) list.push(entry)
      else this.byKey.set(key, [entry])
    }
  }

  /**
   * The article for the first group of keys that has one (a heading itself before another form of one), from `prefer` if
   * it can be; `also` are the others that fit there.
   */
  find(groups: string[][], prefer: DictionaryWork): { key: string; head: ArticleHead; also: ArticleHead[] } | null {
    for (const group of groups) {
      const key = group.find(k => this.byKey.get(k)?.some(e => e.rank === 0)) ?? group.find(k => this.byKey.has(k))
      if (key === undefined) continue
      const all = this.byKey.get(key)!
      const work = all.some(e => e.head.work === prefer) ? prefer : all[0].head.work
      const mine = all.filter(e => e.head.work === work)
      const longer = this.startingWith(`${key} `).filter(r => r[1] === work && r[3] === 0).map(([, w, heading]) => ({ work: w, heading }))
      const heads = [...mine.map(e => e.head), ...longer]
      const also = heads.filter((h, i) => heads.findIndex(x => x.heading === h.heading) === i).slice(1, ALSO_MAX + 1)
      return { key, head: heads[0], also }
    }
    return null
  }

  /** Headings for what is typed: those it starts, then those with a later word it starts. */
  suggest(typed: string): { key: string; heading: string }[] {
    const k = dictionaryKey(typed)
    if (!k) return []
    const out = new Map<string, { key: string; heading: string }>()
    const add = (rows: Iterable<DictionaryRow>) => {
      for (const [key, , heading, rank] of rows) {
        if (out.size >= SUGGEST_MAX) return
        if (rank === 0 && !out.has(key)) out.set(key, { key, heading })
      }
    }
    add(this.startingWith(k))
    if (out.size < SUGGEST_MAX) add(this.rows.filter(r => r[0].includes(` ${k}`)))
    return [...out.values()]
  }

  /** The rows whose key starts with this, in order. */
  private startingWith(start: string): DictionaryRow[] {
    let low = 0
    let high = this.rows.length
    while (low < high) {
      const mid = (low + high) >> 1
      if (this.rows[mid][0] < start) low = mid + 1
      else high = mid
    }
    const from = low
    while (low < this.rows.length && this.rows[low][0].startsWith(start)) low++
    return this.rows.slice(from, low)
  }
}
```

- [ ] **Step 4:** Run the test — expect PASS (21 tests). `npm run typecheck`.
- [ ] **Step 5:** Commit both files: `feat(dictionary): find the article for a word or phrase`.

---

### Task 2: Reading the modules and building the tables

**Files:** Create `data/lib/dictionary/swordLexicon.ts`, `articleText.ts`, `headings.ts`, `buildDictionary.ts`, `checkDictionary.ts` (all in `data/lib/dictionary/`), `tests/helpers/lexiconFixture.ts`; modify `src/main/bibleDb.ts`; test `tests/data/buildDictionary.test.ts`.

**Interfaces**
- Consumes: Task 1; `parseConf` (`data/lib/commentary/buildCommentary.ts`), `verseChecksum` (`data/lib/strongs/buildStrongs.ts`).
- Produces: `buildDictionary(dbPath, { easton, smith, hitchcock }): DictionaryReport[]`, `checkDictionary(dbPath, expect?): string[]`, `BibleDb.hasDictionary`, `BibleDb.dictionaryRows(): DictionaryRow[] | null`, `BibleDb.article(work, heading): ArticleText | null`; for tests `makeLexiconZip`, `EASTON`, `SMITH`, `HITCHCOCK`.

- [ ] **Step 1: Write the test helper** `tests/helpers/lexiconFixture.ts`

```ts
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
```

- [ ] **Step 2: Write the failing test** `tests/data/buildDictionary.test.ts`

```ts
import { describe, expect, it } from 'vitest'
import { articleBlocks } from '../../data/lib/dictionary/articleText'
import { buildDictionary } from '../../data/lib/dictionary/buildDictionary'
import { checkDictionary } from '../../data/lib/dictionary/checkDictionary'
import { otherKeys, titleCase } from '../../data/lib/dictionary/headings'
import { BibleDb } from '../../src/main/bibleDb'
import type { DictionaryWork } from '../../src/shared/dictionary'
import { makeFixtureBible } from '../helpers/fixtureBible'
import { EASTON, HITCHCOCK, makeLexiconZip, SMITH } from '../helpers/lexiconFixture'

const zips = { easton: EASTON, smith: SMITH, hitchcock: HITCHCOCK }
const read = <T>(path: string, use: (db: BibleDb) => T): T => {
  const db = BibleDb.open(path)
  try {
    return use(db)
  } finally {
    db.close()
  }
}
const article = (path: string, work: DictionaryWork, heading: string) => read(path, db => db.article(work, heading))

describe('headings', () => {
  it('writes them in ordinary capitals', () => {
    expect(['MARY THE VIRGIN', 'TIMOTHY, FIRST EPISTLE TO', 'MIGDAL-EL', 'ABRAHAM’S BOSOM'].map(titleCase)).toEqual([
      'Mary the Virgin', 'Timothy, First Epistle to', 'Migdal-El', 'Abraham’s Bosom',
    ])
  })
  it('finds them by their other forms', () => {
    expect(otherKeys('BAPTISM, CHRISTIAN')).toEqual(['baptism', 'christian baptism'])
    expect(otherKeys('ABIA, ABIAH, OR ABIJAH')).toEqual(['abia', 'abiah', 'abijah'])
    expect(otherKeys('ABSALOMS PILLAR, OR PLACE')).toEqual(['absaloms pillar'])
    expect(otherKeys('WORD, THE')).toEqual(['word'])
    expect(otherKeys('NICODEMUS')).toEqual([])
  })
})

describe('buildDictionary', () => {
  it('writes Easton: paragraphs, italics, references and links', () => {
    const path = makeFixtureBible()
    const reports = buildDictionary(path, zips)
    expect(reports.map(r => [r.work, r.articles])).toEqual([['easton', 4], ['smith', 5]])
    expect(reports[0].badReferences).toEqual(['Nicodemus: "99" is John 3:18'])
    expect(article(path, 'easton', 'Nicodemus')).toEqual({
      meaning: 'victory of the people',
      blocks: [
        { runs: ['A ', { i: 'Pharisee' }, ' (', { refs: 'Joh 3:16-17', text: 'John 3:16-17' }, ', 99).'] },
        { runs: ['See ', { see: 'pharisees', text: 'PHARISEES' }, ' and NOBODY.'] },
      ],
    })
    expect(article(path, 'easton', 'Pharisees')!.blocks).toEqual([{ runs: ['Separatists & more.'] }])
  })
  it('writes Smith: lists, his encoding, and headings that are there twice', () => {
    const path = makeFixtureBible()
    buildDictionary(path, zips)
    expect(article(path, 'smith', 'Abia, Abiah, or Abijah')).toEqual({
      meaning: 'the Lord is my father',
      blocks: [{ n: 1, runs: ['First. (', { refs: 'Joh 3:16', text: 'John 3:16' }, ')'] }, { n: 2, runs: ['Second.'] }],
    })
    expect(article(path, 'smith', 'Abel')!.blocks).toEqual([{ runs: ['A son of Adam.'] }, { runs: ['A city.'] }])
    expect(article(path, 'smith', 'Mary')!.blocks[0].runs[1]).toEqual({ see: 'mary magdalene', text: 'MARY MAGDALENE' })
    expect(article(path, 'smith', 'Pharisees')).toBeNull()
  })
  it('changes nothing when a module is damaged, not free, or has an unknown tag', () => {
    const path = makeFixtureBible()
    buildDictionary(path, zips)
    const before = read(path, db => db.dictionaryRows())
    const bad: [Partial<typeof zips>, RegExp][] = [
      [{ smith: new Uint8Array([1, 2, 3]) }, /not a zip/],
      [{ easton: makeLexiconZip([['A', '<p>x</p>']], { conf: { DistributionLicense: 'Copyrighted' } }) }, /not Public Domain/],
      [{ easton: makeLexiconZip([['A', '<table>x</table>']]) }, /Unknown tag <table>/],
      [{ easton: makeLexiconZip([['A', '<p> </p>']]) }, /A is empty/],
    ]
    for (const [change, message] of bad) expect(() => buildDictionary(path, { ...zips, ...change })).toThrow(message)
    expect(read(path, db => db.dictionaryRows())).toEqual(before)
  })
  it('knows a reference that disagrees with its target', () => {
    const index = { verseCount: () => 40 }
    const run = (text: string, osis: string) => {
      const [b] = articleBlocks(`<p><ref osisRef="Bible:${osis}">${text}</ref></p>`, { index, article: () => null })
      return typeof b.runs[0] === 'object'
    }
    for (const [t, o] of [['Gen. 25:4', 'Gen.25.4'], ['7', 'Isa.60.7'], ['Gen. 20', 'Gen.20'], ['9', 'Lev.9.1-Lev.9.24'], ['3-5', 'John.3.3-John.3.5']]) expect(run(t, o)).toBe(true)
    for (const [t, o] of [['33', 'Gen.24.13'], ['Gen. 25:4', 'Gen.25.5'], ['Mark 3:4', 'Luke.3.4'], ['61:1', 'Exod.11.1'], ['John 3:41', 'John.3.41']]) expect(run(t, o)).toBe(false)
  })
})

describe('checkDictionary', () => {
  it('passes a good database and says what is wrong with others', () => {
    const path = makeFixtureBible()
    expect(checkDictionary(path)[0]).toContain('npm run import-dictionaries')
    buildDictionary(path, zips)
    const samples = [{ work: 'smith' as const, key: 'nicodemus', heading: 'Nicodemus', contains: 'victory' }]
    expect(checkDictionary(path, { minArticles: { easton: 4, smith: 5 }, samples })).toEqual([])
    const problems = checkDictionary(path, {
      minArticles: { easton: 9, smith: 5 },
      samples: [{ ...samples[0], contains: 'nothing like it' }, { ...samples[0], key: 'pharisees' }],
    })
    expect(problems).toEqual([
      'Only 4 easton articles; expected at least 9.',
      'smith’s Nicodemus should mention "nothing like it".',
      '"pharisees" should find smith’s Nicodemus; it finds easton’s Pharisees.',
    ])
  })
})
```

- [ ] **Step 3:** Run it — expect FAIL: modules not found.
- [ ] **Step 4: Write the code**

`data/lib/dictionary/swordLexicon.ts`:

```ts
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
```

`data/lib/dictionary/articleText.ts`:

```ts
import type { ArticleBlock, ArticleRun } from '../../../src/shared/dictionary'
import { parseReferences } from '../../../src/shared/parser'
import { toReferenceText, type Passage } from '../../../src/shared/pickerSelection'
import { resolveBook } from '../../../src/shared/resolve'
import type { BibleIndex } from '../../../src/shared/types'
import { DictionaryBuildError } from './swordLexicon'

export interface ArticleOptions {
  index: BibleIndex
  /** The key of the article a "See" names in the same dictionary, or null when there is none. */
  article(name: string): string | null
  /** Called for each reference left as plain text. */
  onBadReference?(text: string, target: string): void
}

const DROPPED = new Set(['title'])
const PARAGRAPH = new Set(['entryFree', 'p', 'ol', 'li'])
const ITALIC = new Set(['i', 'foreign', 'hi'])
const LINK = new Set(['ref', 'scripRef', 'term'])
const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" }

const attribute = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1] ?? null

/** "Bible:John.3.1-John.3.21" as "John 3:1-3:21", which the app's own parser reads. */
function osisToText(osis: string): string {
  const parts = osis.replace(/^Bible:/, '').split('-').map(p => p.split('.'))
  const [book, chapter, verse] = parts[0]
  const from = verse ? `${chapter}:${verse}` : chapter
  if (parts.length === 1) return `${book} ${from}`
  const [endBook, endChapter, endVerse] = parts[1]
  return endBook === book ? `${book} ${from}-${endVerse ? `${endChapter}:${endVerse}` : endChapter}` : ''
}

/** Whether what a reference says ("Gen. 25:4", "7") agrees with where it points: some in the sources do not. */
function agrees(text: string, target: Passage): boolean {
  const m = /^((?:[1-3]\s*)?[A-Za-z][A-Za-z. ]*)?\s*(\d.*)$/.exec(text.trim())
  if (!m) return false
  if (m[1]) {
    const book = resolveBook(m[1])
    if (book.kind === 'book' && book.book.id !== target.bookId) return false
  }
  const [a, b] = (m[2].match(/\d+/g) ?? []).map(Number)
  if (/^\d+\s*[:.]\s*\d/.test(m[2])) return a === target.startChapter && b === target.startVerse
  // One number is a verse, or a chapter when the target is all of one.
  return a === target.startVerse || (a === target.startChapter && target.startVerse === 1 && (target.whole || target.endVerse > 1))
}

/** The verses a reference opens, as the verse box takes them; null when it should be plain text. */
function references(tag: string, text: string, index: BibleIndex): { refs: string | null; target: string } {
  const osis = attribute(tag, 'osisRef')
  const target = osis ? osisToText(osis) : (attribute(tag, 'passage') ?? '').replace(/^jud /, 'judges ')
  const { groups, errors } = parseReferences(target, index)
  const good = target !== '' && errors.length === 0 && groups.length > 0 && agrees(text, groups[0])
  return { refs: good ? toReferenceText(groups) : null, target }
}

/** An article's TEI (Easton, Hitchcock) or ThML (Smith) as paragraphs. An unknown tag stops the import. */
export function articleBlocks(source: string, { index, article, onBadReference }: ArticleOptions): ArticleBlock[] {
  const blocks: ArticleBlock[] = []
  let runs: ArticleRun[] = []
  let item: number | undefined
  let count = 0
  let dropped = 0
  let italic = 0
  let link: { tag: string; text: string } | null = null

  const finish = () => {
    // Spaces are single, and none are left at either end.
    const out: ArticleRun[] = []
    for (const r of runs) {
      const last = out.at(-1)
      if (typeof r === 'string' && typeof last === 'string') out[out.length - 1] = (last + r).replace(/\s+/g, ' ')
      else out.push(r)
    }
    if (typeof out[0] === 'string') out[0] = out[0].trimStart()
    const end = out.length - 1
    const tail = out[end]
    if (typeof tail === 'string') out[end] = tail.trimEnd()
    const kept = out.filter(r => r !== '')
    if (kept.length > 0) blocks.push(item === undefined ? { runs: kept } : { n: item, runs: kept })
    runs = []
  }
  const addText = (raw: string) => {
    const text = raw.replace(/&\w+;/g, e => ENTITIES[e] ?? e).replace(/\s+/g, ' ')
    if (link) link.text += text
    else if (text) runs.push(italic > 0 && text.trim() ? { i: text } : text)
  }
  const endLink = () => {
    if (!link) return
    const { tag, text } = link
    link = null
    const target = attribute(tag, 'target')
    if (target || tag.startsWith('<term')) {
      const key = article(target ? target.replace(/^\w+:/, '') : text)
      runs.push(key ? { see: key, text } : text)
      return
    }
    const { refs, target: to } = references(tag, text, index)
    if (refs) runs.push({ refs, text })
    else {
      onBadReference?.(text, to)
      runs.push(text)
    }
  }

  for (const [token, slash, name] of source.matchAll(/<(\/?)([A-Za-z]+)[^>]*>|[^<]+/g)) {
    if (!name) {
      if (dropped === 0) addText(token)
      continue
    }
    const open = !slash
    const alone = token.endsWith('/>')
    if (DROPPED.has(name)) dropped += alone ? 0 : open ? 1 : -1
    else if (ITALIC.has(name)) italic += alone ? 0 : open ? 1 : -1
    else if (LINK.has(name)) {
      if (alone) continue
      endLink()
      if (open) link = { tag: token, text: '' }
    } else if (PARAGRAPH.has(name)) {
      finish()
      if (name === 'ol') count = 0
      if (name === 'li') item = open ? ++count : undefined
    } else if (name !== 'def') throw new DictionaryBuildError(`Unknown tag ${token}`)
    else if (!open) addText('; ')
  }
  endLink()
  finish()
  return blocks
}

/** The words of an article, without links or italics. */
export const plainText = (blocks: ArticleBlock[]): string =>
  blocks.map(b => b.runs.map(r => (typeof r === 'string' ? r : 'i' in r ? r.i : r.text)).join('')).join('\n')
```

`data/lib/dictionary/headings.ts`:

```ts
import { dictionaryKey } from '../../../src/shared/dictionary'

const SMALL = new Set(['a', 'an', 'and', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to', 'with'])

/** "MARY THE VIRGIN" as "Mary the Virgin". */
export function titleCase(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[\p{L}\p{N}'’]+/gu, (w, at: number) => (at > 0 && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
}

/** The other keys that find a heading: "BAPTISM, CHRISTIAN" by "christian baptism" and "baptism"; "ABIA, OR ABIJAH" by each name. */
export function otherKeys(heading: string): string[] {
  const own = dictionaryKey(heading)
  const bare = heading.replace(/\([^)]*\)/g, ' ')
  const out: string[] = [dictionaryKey(bare)]
  const without = (s: string) => dictionaryKey(s).replace(/^(?:the|a|an) /, '')
  if (/\bor\b/i.test(bare)) {
    const names = bare.split(/,|;|\bor\b/i).map(without).filter(Boolean)
    // "ABSALOM'S PILLAR, OR PLACE": a lone word after a longer name belongs to it and is no name itself.
    names.forEach((n, i) => (i === 0 || n.includes(' ') || !names[0].includes(' ')) && out.push(n))
  } else if (bare.includes(',')) {
    const [first, ...rest] = bare.split(',')
    out.push(without(first), without(`${rest.join(' ')} ${first}`))
  } else out.push(without(bare))
  return [...new Set(out)].filter(k => k && k !== own && !/ (?:of|the|and|to|in)$/.test(k))
}
```

`data/lib/dictionary/buildDictionary.ts`:

```ts
import Database from 'better-sqlite3'
import { createIndex } from '../../../src/shared/bibleIndex'
import { dictionaryKey, type DictionaryRow, type DictionaryWork } from '../../../src/shared/dictionary'
import type { VerseCounts } from '../../../src/shared/types'
import { verseChecksum } from '../strongs/buildStrongs'
import { articleBlocks, plainText } from './articleText'
import { otherKeys, titleCase } from './headings'
import { DictionaryBuildError, readLexicon, type LexiconEntry } from './swordLexicon'

export interface DictionarySources {
  /** CrossWire's zips of the modules (packages/rawzip). */
  easton: Uint8Array
  smith: Uint8Array
  hitchcock: Uint8Array
}

export interface DictionaryReport {
  work: DictionaryWork
  articles: number
  /** References whose text and target disagree, or that are not in the Bible: left as plain text. */
  badReferences: string[]
}

const SCHEMA = `
DROP TABLE IF EXISTS dictionary;
DROP TABLE IF EXISTS dictionary_keys;
CREATE TABLE dictionary (
  work TEXT NOT NULL, heading TEXT NOT NULL,
  body TEXT NOT NULL,
  meaning TEXT
);
CREATE UNIQUE INDEX dictionary_heading ON dictionary (work, heading);
CREATE TABLE dictionary_keys (key TEXT NOT NULL, work TEXT NOT NULL, heading TEXT NOT NULL, rank INTEGER NOT NULL);
`

/** Entries by key. A few headings are there twice: the same text once, different texts one after the other. */
function byKey(entries: LexiconEntry[]): Map<string, { heading: string; texts: string[] }> {
  const out = new Map<string, { heading: string; texts: string[] }>()
  for (const e of entries) {
    const key = dictionaryKey(e.key)
    if (!key) throw new DictionaryBuildError(`An article has no heading: ${e.text.slice(0, 40)}`)
    const had = out.get(key)
    if (!had) out.set(key, { heading: e.key, texts: [e.text] })
    else if (!had.texts.includes(e.text)) had.texts.push(e.text)
  }
  return out
}

/** Replaces the dictionary tables in the Bible database. Anything wrong stops it with nothing changed. */
export function buildDictionary(dbPath: string, zips: DictionarySources): DictionaryReport[] {
  const db = new Database(dbPath)
  try {
    const before = verseChecksum(db)
    const counts: VerseCounts = {}
    for (const [b, c, n] of db.prepare('SELECT book_id, chapter, max(verse) FROM verses GROUP BY book_id, chapter').raw().all() as number[][]) {
      ;(counts[b] ??= [])[c - 1] = n
    }
    const index = createIndex(counts)
    const plain = (texts: string[]) => texts.map(t => plainText(articleBlocks(t, { index, article: () => null })).replace(/[;\s]+$/, '')).join('; ')

    const meanings = new Map([...byKey(readLexicon(zips.hitchcock))].map(([key, e]) => [key, plain(e.texts)]))
    const articles: [work: DictionaryWork, heading: string, body: string, meaning: string | null][] = []
    const rows: DictionaryRow[] = []
    const reports: DictionaryReport[] = []

    for (const work of ['easton', 'smith'] as const) {
      const entries = byKey(readLexicon(zips[work]))
      /** Every key that finds an article, and that article's own key. */
      const found = new Map([...entries.keys()].map(k => [k, k]))
      for (const [key, e] of entries) for (const k of otherKeys(e.heading)) if (!found.has(k)) found.set(k, key)
      const badReferences: string[] = []
      for (const [key, e] of entries) {
        const heading = titleCase(e.heading)
        const others = otherKeys(e.heading)
        const blocks = e.texts.flatMap(t =>
          articleBlocks(t, {
            index,
            article: name => found.get(dictionaryKey(name)) ?? null,
            onBadReference: (text, target) => badReferences.push(`${heading}: "${text}" is ${target}`),
          }),
        )
        if (blocks.length === 0) throw new DictionaryBuildError(`${work}'s article ${heading} is empty`)
        // "Abia, or Abijah" has the meaning of either name; "Abel, Stone of" not that of Abel.
        const names = /\bor\b/i.test(e.heading) ? [key, ...others] : [key]
        const meaning = names.map(n => meanings.get(n)).find(Boolean) ?? null
        articles.push([work, heading, JSON.stringify(blocks), meaning])
        rows.push([key, work, heading, 0], ...others.map((k): DictionaryRow => [k, work, heading, 1]))
      }
      reports.push({ work, articles: entries.size, badReferences })
    }

    db.transaction(() => {
      db.exec(SCHEMA)
      const article = db.prepare('INSERT INTO dictionary VALUES (?, ?, ?, ?)')
      for (const a of articles) article.run(...a)
      const key = db.prepare('INSERT INTO dictionary_keys VALUES (?, ?, ?, ?)')
      for (const r of rows) key.run(...r)
    })()
    db.exec('VACUUM')
    const after = verseChecksum(db)
    if (after.sha256 !== before.sha256 || after.count !== before.count) throw new DictionaryBuildError('The verse text changed during the import')
    return reports
  } finally {
    db.close()
  }
}
```

`data/lib/dictionary/checkDictionary.ts`:

```ts
import { BibleDb } from '../../../src/main/bibleDb'
import { DictionaryIndex, type DictionaryWork } from '../../../src/shared/dictionary'
import { plainText } from './articleText'

export interface DictionaryExpectations {
  minArticles: Record<DictionaryWork, number>
  /** Looking up `key` in `work` must give `heading`, whose text (or meaning) mentions `contains`. */
  samples: { work: DictionaryWork; key: string; heading: string; contains: string }[]
}

export const DICTIONARY_EXPECTATIONS: DictionaryExpectations = {
  minArticles: { easton: 3_900, smith: 4_500 },
  samples: [
    { work: 'easton', key: 'nicodemus', heading: 'Nicodemus', contains: 'Sanhedrin' },
    { work: 'smith', key: 'nicodemus', heading: 'Nicodemus', contains: 'Joseph of Arimathaea' },
    { work: 'smith', key: 'nicodemus', heading: 'Nicodemus', contains: 'victory of the people' },
    { work: 'easton', key: 'ephah', heading: 'Ephah', contains: 'a grain measure' },
    { work: 'smith', key: 'mary magdalene', heading: 'Mary Magdalene', contains: 'Magdala' },
    { work: 'easton', key: 'christian baptism', heading: 'Baptism, Christian', contains: 'ordinance' },
  ],
}

/** What is wrong with the Bible database's dictionaries; empty when nothing is. */
export function checkDictionary(dbPath: string, expect: DictionaryExpectations = DICTIONARY_EXPECTATIONS): string[] {
  const db = BibleDb.open(dbPath)
  try {
    const rows = db.dictionaryRows()
    if (!rows) return ['There is no dictionary in the Bible database. Run: npm run import-dictionaries']
    const problems: string[] = []
    for (const work of ['easton', 'smith'] as const) {
      const n = rows.filter(r => r[1] === work && r[3] === 0).length
      if (n < expect.minArticles[work]) problems.push(`Only ${n} ${work} articles; expected at least ${expect.minArticles[work]}.`)
    }
    const index = new DictionaryIndex(rows)
    for (const s of expect.samples) {
      const head = index.find([[s.key]], s.work)?.head
      const article = head && head.work === s.work ? db.article(head.work, head.heading) : null
      if (!article || head?.heading !== s.heading) problems.push(`"${s.key}" should find ${s.work}’s ${s.heading}; it finds ${head ? `${head.work}’s ${head.heading}` : 'nothing'}.`)
      else if (!`${article.meaning}\n${plainText(article.blocks)}`.includes(s.contains)) problems.push(`${s.work}’s ${s.heading} should mention "${s.contains}".`)
    }
    return problems
  } finally {
    db.close()
  }
}
```

`src/main/bibleDb.ts`: import `ArticleText, DictionaryRow, DictionaryWork` (types) from `../shared/dictionary`; add `readonly hasDictionary: boolean` as the constructor's last parameter; in `open`, replace the `return new BibleDb(…)` line with

```ts
      const dictionary = db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name IN ('dictionary', 'dictionary_keys')").get() as { n: number }
      return new BibleDb(db, tables.n === 2, crossRefs.n === 1, commentary.n === 1, dictionary.n === 2)
```

and before `close()`:

```ts
  /** Every heading of the dictionaries and the other keys that find it; null when this database has no dictionary. */
  dictionaryRows(): DictionaryRow[] | null {
    if (!this.hasDictionary) return null
    return this.db.prepare('SELECT key, work, heading, rank FROM dictionary_keys').raw().all() as DictionaryRow[]
  }

  /** One article; null when there is none with that heading. */
  article(work: DictionaryWork, heading: string): ArticleText | null {
    if (!this.hasDictionary) return null
    const row = this.db.prepare('SELECT body, meaning FROM dictionary WHERE work = ? AND heading = ?').get(work, heading) as
      | { body: string; meaning: string | null }
      | undefined
    return row ? { blocks: JSON.parse(row.body) as ArticleText['blocks'], meaning: row.meaning } : null
  }
```

- [ ] **Step 5:** Run the test and `tests/main/bibleDb` — expect PASS. `npm run typecheck`.
- [ ] **Step 6:** Commit the eight files: `feat(dictionary): read the SWORD dictionaries into the Bible database`.

---

### Task 3: The real data

**Files:** Create `data/import-dictionaries.ts`, `scripts/check-dictionaries.ts`, `DICTIONARY-SOURCES.txt`; modify `package.json` (scripts, `extraResources`), `resources/bible.db` (by the import).

- [ ] **Step 1: Write the scripts**

`data/import-dictionaries.ts`:

```ts
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildDictionary } from './lib/dictionary/buildDictionary'

const SOURCE = join(process.cwd(), 'data', 'source', 'dictionaries')
const DB = join(process.cwd(), 'resources', 'bible.db')
const DOWNLOADS = 'https://www.crosswire.org/ftpmirror/pub/sword/packages/rawzip/'
const MODULES = ['Easton.zip', 'Smith.zip', 'Hitchcock.zip'] as const

for (const path of [DB, ...MODULES.map(m => join(SOURCE, m))]) {
  if (!existsSync(path)) {
    console.error(`Not found: ${path}`)
    if (path !== DB) console.error(`Download ${MODULES.map(m => DOWNLOADS + m).join(', ')} into data/source/dictionaries/`)
    process.exit(1)
  }
}

try {
  const [easton, smith, hitchcock] = MODULES.map(m => readFileSync(join(SOURCE, m)))
  for (const r of buildDictionary(DB, { easton, smith, hitchcock })) {
    console.log(`${r.work}: ${r.articles} articles; ${r.badReferences.length} references left as plain text.`)
  }
  console.log(`Wrote the dictionaries to ${DB}`)
} catch (e) {
  console.error((e as Error).message)
  process.exit(1)
}
```

`scripts/check-dictionaries.ts`:

```ts
// Run before building an installer: the Bible database must hold the dictionaries.
import { join } from 'node:path'
import { checkDictionary } from '../data/lib/dictionary/checkDictionary'

const problems = checkDictionary(join(process.cwd(), 'resources', 'bible.db'))
if (problems.length > 0) {
  for (const p of problems) console.error(p)
  process.exit(1)
}
console.log('The dictionaries are good.')
```

`package.json` scripts, beside their commentary counterparts; in `dist`, add `npm run check-dictionaries && ` after `npm run check-commentary && `:

```json
    "import-dictionaries": "esbuild data/import-dictionaries.ts --bundle --platform=node --format=cjs --external:better-sqlite3 --outfile=out/import-dictionaries.cjs && cross-env ELECTRON_RUN_AS_NODE=1 electron out/import-dictionaries.cjs",
    "check-dictionaries": "esbuild scripts/check-dictionaries.ts --bundle --platform=node --format=cjs --external:better-sqlite3 --outfile=out/check-dictionaries.cjs && cross-env ELECTRON_RUN_AS_NODE=1 electron out/check-dictionaries.cjs",
```

and in `extraResources`, after the COMMENTARY-SOURCES entry:

```json
      {
        "from": "DICTIONARY-SOURCES.txt",
        "to": "DICTIONARY-SOURCES.txt"
      },
```

`DICTIONARY-SOURCES.txt`:

```text
Bible dictionaries in Bible Display

Easton's Bible Dictionary (M. G. Easton).
Smith's Bible Dictionary (William Smith).
Hitchcock's Bible Names (Roswell D. Hitchcock), for what names mean.

All are in the public domain. The text comes from the CrossWire Bible Society's SWORD modules
Easton (version 2.0.1), Smith (version 1.3) and Hitchcock (version 2.0), all marked "DistributionLicense=Public Domain":
  https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=Easton
  https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=Smith
  https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=Hitchcock

The articles are not changed, except that a verse reference whose text and target disagree in the source is not a link.
```

- [ ] **Step 2:** `npm run check-dictionaries` — expect it to FAIL with "There is no dictionary in the Bible database."
- [ ] **Step 3:** Put the three zips in `data/source/dictionaries/`, copy `resources/bible.db` to the scratchpad as a spare, and run `npm run import-dictionaries`. Expect: `easton: 3960 articles; 219 references left as plain text.` and `smith: 4561 articles; 153 references left as plain text.`
- [ ] **Step 4:** `npm run check-dictionaries`, `npm run check-commentary`, `npm run check-crossrefs` and `npm test -- tests/data/realBible.test.ts` — all pass. `resources/bible.db` is about 60 MB; stop if it is over 65 MB.
- [ ] **Step 5:** Commit these files and `resources/bible.db`: `feat(dictionary): Easton's, Smith's and Hitchcock's in the Bible database`. Commit the database only this once: every version of it stays in the repository's history.

---

### Task 4: The window's side

**Files:** Create `src/renderer/src/control/useDictionary.ts`; modify `src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts`, `src/main/ipc.ts`, `src/shared/studyPrefs.ts`, `tests/helpers/fakeControlApi.ts`; test `tests/renderer/useDictionary.test.tsx`, `tests/shared/studyPrefs.test.ts`.

**Interfaces**
- Consumes: Tasks 1 and 2.
- Produces: `ControlApi.getDictionaryRows(): Promise<DictionaryRow[] | null>`, `ControlApi.getArticle(work, heading): Promise<ArticleText | null>`, `StudyPrefs.dictionary: DictionaryWork`, and

```ts
export interface DictionaryView {
  status: 'loading' | 'missing' | 'error' | 'empty' | 'ready'
  head: ArticleHead | null
  also: ArticleHead[]
  asked: DictionaryWork
  article: ArticleText | null
  canGoBack: boolean
  find(groups: string[][]): string | null
  lookUp(groups: string[][]): void
  openKey(key: string): void
  follow(key: string): void
  back(): void
  choose(work: DictionaryWork): void
  retry(): void
  suggest(typed: string): { key: string; heading: string }[]
}
```

- [ ] **Step 1: Write the failing tests**

In `tests/shared/studyPrefs.test.ts` add:

```ts
describe('the dictionary', () => {
  it('is Easton’s until another is chosen', () => {
    expect(normalizeStudyPrefs({}).dictionary).toBe('easton')
    expect(normalizeStudyPrefs({ dictionary: 'smith' }).dictionary).toBe('smith')
    expect(normalizeStudyPrefs({ dictionary: 'webster' }).dictionary).toBe('easton')
  })
})
```

`tests/renderer/useDictionary.test.tsx`:

```tsx
// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BACK_MAX, useDictionary, type DictionaryView } from '../../src/renderer/src/control/useDictionary'
import type { ArticleText, DictionaryRow, DictionaryWork } from '../../src/shared/dictionary'
import type { ControlApi } from '../../src/shared/api'
import { fakeControlApi } from '../helpers/fakeControlApi'
import { renderHook, settle } from '../helpers/renderHook'

const ROWS: DictionaryRow[] = [
  ['ephah', 'easton', 'Ephah', 0],
  ['mary', 'easton', 'Mary', 0],
  ['mary', 'smith', 'Mary', 0],
  ['mary magdalene', 'smith', 'Mary Magdalene', 0],
]
const textOf = (work: string, heading: string): ArticleText => ({ blocks: [{ runs: [`${work} on ${heading}`] }], meaning: null })
let hook: { current: DictionaryView; unmount(): void }
async function open(overrides: Partial<ControlApi> = {}) {
  const api = fakeControlApi({ getDictionaryRows: async () => ROWS, getArticle: vi.fn(async (w: DictionaryWork, h: string) => textOf(w, h)), ...overrides })
  hook = renderHook(() => {
    const [work, setWork] = useState<DictionaryWork>('easton')
    return useDictionary(work, setWork)
  })
  await settle()
  return api
}
afterEach(() => hook.unmount())
const shown = () => (hook.current.article?.blocks[0].runs[0] ?? null) as string | null
const look = (...group: string[]) => settle(() => hook.current.lookUp([group]))

describe('useDictionary', () => {
  it('shows an article, and keeps it when the next word has none', async () => {
    await open()
    expect(hook.current.status).toBe('empty')
    await look('ephah')
    expect([hook.current.status, shown()]).toEqual(['ready', 'easton on Ephah'])
    await look('loved')
    expect(shown()).toBe('easton on Ephah')
    expect(hook.current.canGoBack).toBe(false)
    expect([hook.current.find([['loved']]), hook.current.find([['mary']])]).toEqual([null, 'Mary'])
  })
  it('switches dictionary on the same article, and falls back without changing the choice', async () => {
    await open()
    await look('mary')
    await settle(() => hook.current.choose('smith'))
    expect(shown()).toBe('smith on Mary')
    expect(hook.current.also.map(h => h.heading)).toEqual(['Mary Magdalene'])
    await look('ephah')
    expect([shown(), hook.current.asked]).toEqual(['easton on Ephah', 'smith'])
    await look('mary')
    expect(shown()).toBe('smith on Mary')
  })
  it('follows a link in the same dictionary, and goes back', async () => {
    await open()
    await look('ephah')
    await look('mary')
    await settle(() => hook.current.follow('ephah'))
    await settle(() => hook.current.back())
    expect(shown()).toBe('easton on Mary')
    await settle(() => hook.current.back())
    expect(shown()).toBe('easton on Ephah')
    expect(hook.current.canGoBack).toBe(false)
  })
  it('does not count the same article twice, and forgets the oldest steps', async () => {
    await open()
    await look('ephah')
    await look('ephah')
    expect(hook.current.canGoBack).toBe(false)
    for (let i = 0; i < BACK_MAX + 5; i++) await look(i % 2 ? 'ephah' : 'mary')
    let steps = 0
    while (hook.current.canGoBack) {
      await settle(() => hook.current.back())
      steps++
    }
    expect(steps).toBe(BACK_MAX)
  })
  it('ignores a slow answer for an earlier word', async () => {
    let slow = (_: ArticleText) => {}
    await open({ getArticle: (w, h) => (h === 'Ephah' ? new Promise(r => (slow = r)) : Promise.resolve(textOf(w, h))) })
    await look('ephah')
    expect(hook.current.article).toBeNull()
    await look('mary')
    await settle(() => slow(textOf('easton', 'Ephah')))
    expect(shown()).toBe('easton on Mary')
  })
  it('says when there is no dictionary, and retries after an error', async () => {
    await open({ getDictionaryRows: async () => null })
    expect(hook.current.status).toBe('missing')
    expect(hook.current.find([['mary']])).toBeNull()
    hook.unmount()
    let works = false
    await open({ getArticle: async (w, h) => (works ? textOf(w, h) : Promise.reject(new Error('no'))) })
    await look('mary')
    expect(hook.current.status).toBe('error')
    works = true
    await settle(() => hook.current.retry())
    await settle()
    expect(shown()).toBe('easton on Mary')
  })
})
```

- [ ] **Step 2:** Run both — expect FAIL.
- [ ] **Step 3: Write the code**

`ipc.ts`, after `getCommentary`: `getDictionaryRows: 'dictionary:rows',` and `getArticle: 'dictionary:article',`.

`api.ts`, after `getCommentary` (import the types from `./dictionary`):

```ts
  /** The dictionaries' headings and the keys that find them; null when this copy has no dictionary. */
  getDictionaryRows(): Promise<DictionaryRow[] | null>
  /** One article; null when there is none with that heading. */
  getArticle(work: DictionaryWork, heading: string): Promise<ArticleText | null>
```

Preload: `getDictionaryRows: () => ipcRenderer.invoke(IPC.getDictionaryRows),` and `getArticle: (work, heading) => ipcRenderer.invoke(IPC.getArticle, work, heading),`.

`main/ipc.ts`, after the `getCommentary` handler (import `isDictionaryWork`):

```ts
  ipcMain.handle(IPC.getDictionaryRows, () => ctx.bible.dictionaryRows())
  ipcMain.handle(IPC.getArticle, (_e, work: unknown, heading: unknown) =>
    isDictionaryWork(work) && typeof heading === 'string' ? ctx.bible.article(work, heading) : null,
  )
```

`studyPrefs.ts`: import `isDictionaryWork, type DictionaryWork` from `./dictionary`; in `StudyPrefs` `/** The dictionary the Dictionary section shows first. */ dictionary: DictionaryWork`; in the defaults `dictionary: 'easton',`; in `normalizeStudyPrefs` `dictionary: isDictionaryWork(r.dictionary) ? r.dictionary : 'easton',`.

`fakeControlApi.ts` (importing the types): `getDictionaryRows: vi.fn(async (): Promise<DictionaryRow[] | null> => []),` and `getArticle: vi.fn(async (): Promise<ArticleText | null> => null),`.

`useDictionary.ts` (with the `DictionaryView` interface above):

```ts
import { useEffect, useMemo, useState } from 'react'
import { DictionaryIndex, type ArticleHead, type ArticleText, type DictionaryWork } from '../../../shared/dictionary'

/** How many articles Back can return through. */
export const BACK_MAX = 20

interface Step {
  groups: string[][]
  /** The dictionary a link was in, which it stays in; null: the chosen one. */
  work: DictionaryWork | null
}

/** The Dictionary section's article, and the steps that led to it. */
export function useDictionary(chosen: DictionaryWork, onChosen: (work: DictionaryWork) => void): DictionaryView {
  const [loaded, setLoaded] = useState<DictionaryIndex | 'loading' | 'missing' | 'error'>('loading')
  const [steps, setSteps] = useState<Step[]>([])
  const [answer, setAnswer] = useState<{ id: string; article: ArticleText | null }>({ id: '', article: null })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    window.bible.control.getDictionaryRows().then(
      rows => live && setLoaded(rows ? new DictionaryIndex(rows) : 'missing'),
      () => live && setLoaded('error'),
    )
    return () => {
      live = false
    }
  }, [attempt])

  const index = typeof loaded === 'string' ? null : loaded
  const step = steps.at(-1)
  const asked = step?.work ?? chosen
  const found = useMemo(() => (index && step ? index.find(step.groups, asked) : null), [index, step, asked])
  const head = found?.head ?? null
  const id = head ? `${head.work}/${head.heading}` : ''

  useEffect(() => {
    if (!head) return
    let live = true
    setAnswer({ id: '', article: null })
    window.bible.control.getArticle(head.work, head.heading).then(
      article => live && setAnswer({ id, article }),
      () => live && setAnswer({ id, article: null }),
    )
    return () => {
      live = false
    }
    // The heading is read through the id, so a new object for the same article does not ask again.
  }, [id, attempt])

  const push = (next: Step) => {
    const to = index?.find(next.groups, next.work ?? chosen)?.head
    // A word with no article leaves the last one; the same article again is no step.
    if (!to || (to.work === head?.work && to.heading === head.heading)) return
    setSteps(s => [...s, next].slice(-(BACK_MAX + 1)))
  }

  const answered = answer.id === id
  let status: DictionaryView['status'] = 'ready'
  if (typeof loaded === 'string') status = loaded
  else if (!head) status = 'empty'
  else if (answered && !answer.article) status = 'error'

  return {
    status,
    head,
    also: found?.also ?? NONE,
    asked,
    article: answered ? answer.article : null,
    canGoBack: steps.length > 1,
    find: groups => index?.find(groups, chosen)?.head.heading ?? null,
    lookUp: groups => push({ groups, work: null }),
    openKey: key => push({ groups: [[key]], work: null }),
    follow: key => push({ groups: [[key]], work: head?.work ?? null }),
    back: () => setSteps(s => (s.length > 1 ? s.slice(0, -1) : s)),
    choose: work => {
      onChosen(work)
      setSteps(s => (step ? [...s.slice(0, -1), { ...step, work: null }] : s))
    },
    retry: () => setAttempt(n => n + 1),
    suggest: typed => index?.suggest(typed) ?? [],
  }
}

const NONE: ArticleHead[] = []
```

- [ ] **Step 4:** Run both tests — expect PASS. `npm run typecheck`.
- [ ] **Step 5:** Commit: `feat(dictionary): the article shown, its links and Back`.

---

### Task 5: The section's content

**Files:** Create `src/renderer/src/control/DictionaryPanel.tsx`, `src/renderer/src/control/dictionary.css`; test `tests/renderer/DictionaryPanel.test.tsx`.

**Interfaces — Produces:** `DictionaryPanel({ dictionary: DictionaryView, onOpen(refs: string): void })`; `refs` is verse box text.

- [ ] **Step 1: Write the failing test**

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DictionaryPanel } from '../../src/renderer/src/control/DictionaryPanel'
import type { DictionaryView } from '../../src/renderer/src/control/useDictionary'

let root: Root
let host: HTMLElement
const onOpen = vi.fn()
const calls = { find: vi.fn(), lookUp: vi.fn(), openKey: vi.fn(), follow: vi.fn(), back: vi.fn(), choose: vi.fn(), retry: vi.fn() }
const SUGGESTED = [{ key: 'mary', heading: 'Mary' }, { key: 'mary magdalene', heading: 'Mary Magdalene' }]
const READY: DictionaryView = {
  status: 'ready', head: { work: 'easton', heading: 'Nicodemus' }, also: [], asked: 'easton', canGoBack: false,
  article: {
    meaning: 'victory of the people',
    blocks: [{ runs: ['A ', { i: 'Pharisee' }, ' <b>(', { refs: 'Joh 3:1-21', text: 'John 3:1-21' }, '). See ', { see: 'pharisees', text: 'PHARISEES' }, '.'] }, { n: 2, runs: ['Second.'] }],
  },
  suggest: t => (t ? SUGGESTED : []), ...calls,
}
function render(view: Partial<DictionaryView> = {}) {
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  act(() => root.render(<DictionaryPanel dictionary={{ ...READY, ...view }} onOpen={onOpen} />))
}
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.clearAllMocks()
})
const text = () => host.textContent ?? ''
const named = (label: string) => [...host.querySelectorAll<HTMLElement>('button, [role="button"], [role="option"]')].find(b => b.textContent === label)!
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true })))
const box = () => host.querySelector('input')!
const typeIn = (value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(box(), value)
    box().dispatchEvent(new Event('input', { bubbles: true }))
  })
const key = (k: string) => {
  const seen = vi.fn()
  window.addEventListener('keydown', seen)
  act(() => void box().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })))
  window.removeEventListener('keydown', seen)
  return seen.mock.calls.length > 0
}

describe('DictionaryPanel', () => {
  it('shows the article as text, with its meaning, links and credit', () => {
    render()
    expect(host.querySelector('h4')!.textContent).toBe('Nicodemus')
    expect(text()).toContain('Meaning (Hitchcock): victory of the people')
    expect(text()).toContain('A Pharisee <b>(John 3:1-21). See PHARISEES.')
    expect(host.querySelector('em')!.textContent).toBe('Pharisee')
    expect(text()).toContain('2. Second.')
    expect(text()).toContain("Easton's Bible Dictionary · public domain")
    click(named('John 3:1-21'))
    expect(onOpen).toHaveBeenCalledWith('Joh 3:1-21')
    click(named('PHARISEES'))
    expect(calls.follow).toHaveBeenCalledWith('pharisees')
    expect(named('‹ Back')).toBeUndefined()
  })
  it('says when the article is from the other dictionary, and names the others that fit', () => {
    render({ asked: 'smith', canGoBack: true, also: [{ work: 'easton', heading: 'Mary Magdalene' }] })
    expect(text()).toContain("Not in Smith's; this is from Easton's.")
    expect(named("Smith's").getAttribute('aria-pressed')).toBe('true')
    click(named("Easton's"))
    expect(calls.choose).toHaveBeenCalledWith('easton')
    click(named('Mary Magdalene'))
    expect(calls.follow).toHaveBeenCalledWith('mary magdalene')
    click(named('‹ Back'))
    expect(calls.back).toHaveBeenCalled()
  })
  it('suggests names; the keys and a click choose one, and no key leaves the box', () => {
    render()
    typeIn('mar')
    expect([...host.querySelectorAll('[role="option"]')].map(o => o.textContent)).toEqual(['Mary', 'Mary Magdalene'])
    expect([key('ArrowDown'), key('ArrowDown'), key('Enter')]).toEqual([false, false, false])
    expect(calls.openKey).toHaveBeenLastCalledWith('mary magdalene')
    expect([box().value, host.querySelector('[role="option"]')]).toEqual(['', null])
    typeIn('mar')
    key('Enter')
    expect(calls.openKey).toHaveBeenLastCalledWith('mary')
    typeIn('mar')
    click(named('Mary Magdalene'))
    expect(calls.openKey).toHaveBeenLastCalledWith('mary magdalene')
    typeIn('mar')
    expect(key('Escape')).toBe(false)
    expect(host.querySelector('[role="option"]')).toBeNull()
  })
  it('explains itself before a look-up, without a dictionary, and after an error', () => {
    render({ status: 'empty', head: null, article: null })
    expect(text()).toContain('Click a word in the text, or type a name.')
    act(() => root.unmount())
    render({ status: 'missing', head: null, article: null })
    expect(text()).toContain("The dictionary isn't available in this copy.")
    expect(host.querySelector('input')).toBeNull()
    act(() => root.unmount())
    render({ status: 'error', article: null })
    expect(text()).toContain("Couldn't load the article.")
    click(named('Retry'))
    expect(calls.retry).toHaveBeenCalled()
  })
})
```

- [ ] **Step 2:** Run it — expect FAIL.
- [ ] **Step 3: Write the code**

`DictionaryPanel.tsx`:

```tsx
import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { DICTIONARIES, dictionaryKey, type ArticleRun } from '../../../shared/dictionary'
import type { DictionaryView } from './useDictionary'
import { VerseLink } from './VerseLink'
import './dictionary.css'

interface Props {
  dictionary: DictionaryView
  /** Opens verses, given as the verse box takes them. */
  onOpen(refs: string): void
}

const info = (work: string) => DICTIONARIES.find(d => d.id === work)!

/** The box to type a name in, with the headings that match. */
function NameBox({ dictionary }: { dictionary: DictionaryView }) {
  const [typed, setTyped] = useState('')
  const [active, setActive] = useState(0)
  const matches = dictionary.suggest(typed)
  const set = (text: string) => {
    setTyped(text)
    setActive(0)
  }
  const open = (key: string) => {
    set('')
    dictionary.openKey(key)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (step === undefined && e.key !== 'Enter' && e.key !== 'Escape') return
    if (e.ctrlKey) return
    e.preventDefault()
    e.stopPropagation()
    if (step !== undefined) setActive(a => Math.min(matches.length - 1, Math.max(0, typed && matches.length ? a + step : 0)))
    else if (e.key === 'Escape') set('')
    else if (matches[active]) open(matches[active].key)
  }
  return (
    <div className="dictionary__find">
      <input
        type="text"
        role="combobox"
        aria-label="Look up a name or word"
        aria-expanded={matches.length > 0}
        aria-controls="dictionary-matches"
        placeholder="Look up a name or word"
        value={typed}
        onChange={e => set(e.target.value)}
        onKeyDown={onKeyDown}
      />
      {typed.trim() !== '' &&
        (matches.length > 0 ? (
          <ul id="dictionary-matches" className="dictionary__matches" role="listbox" aria-label="Matching articles">
            {matches.map((m, i) => (
              <li key={m.key} role="option" aria-selected={i === active} onMouseDown={e => e.preventDefault()} onClick={() => open(m.key)}>
                {m.heading}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No article with that name.</p>
        ))}
    </div>
  )
}

/** The study window's Bible dictionary. Articles are text, never HTML. */
export function DictionaryPanel({ dictionary, onOpen }: Props) {
  const { status, head, also, asked, article } = dictionary
  if (status === 'missing') return <p className="muted">The dictionary isn&apos;t available in this copy.</p>

  const run = (r: ArticleRun, i: number): ReactNode => {
    if (typeof r === 'string') return r
    if ('i' in r) return <em key={i}>{r.i}</em>
    return (
      <VerseLink key={i} className="dictionary__link" onOpen={() => ('refs' in r ? onOpen(r.refs) : dictionary.follow(r.see))}>
        {r.text}
      </VerseLink>
    )
  }

  let body: ReactNode
  if (status === 'error') {
    body = (
      <p className="dictionary__error" role="alert">
        Couldn&apos;t load the article.{' '}
        <button type="button" className="link-btn" onClick={dictionary.retry}>
          Retry
        </button>
      </p>
    )
  } else if (status === 'empty') body = <p className="muted">Click a word in the text, or type a name.</p>
  else if (!head || !article) body = <p className="muted">Loading…</p>
  else {
    body = (
      <>
        {article.meaning && <p className="dictionary__meaning">Meaning (Hitchcock): {article.meaning}</p>}
        {also.length > 0 && (
          <p className="dictionary__also">
            Also:{' '}
            {also.map((h, i) => (
              <span key={h.heading}>
                {i > 0 && ', '}
                <VerseLink className="dictionary__link" onOpen={() => dictionary.follow(dictionaryKey(h.heading))}>
                  {h.heading}
                </VerseLink>
              </span>
            ))}
          </p>
        )}
        {article.blocks.map((b, i) => (
          <p key={i} className={b.n === undefined ? undefined : 'dictionary__item'}>
            {b.n !== undefined && `${b.n}. `}
            {b.runs.map(run)}
          </p>
        ))}
      </>
    )
  }

  return (
    <div className="dictionary" data-copy-all>
      <NameBox dictionary={dictionary} />
      <div className="dictionary__bar">
        <div className="btn-group" role="group" aria-label="Dictionary to show">
          {DICTIONARIES.map(d => (
            <button
              key={d.id}
              type="button"
              className={asked === d.id ? 'btn btn--primary' : 'btn'}
              aria-pressed={asked === d.id}
              title={d.name}
              onClick={() => dictionary.choose(d.id)}
            >
              {d.short}
            </button>
          ))}
        </div>
        {dictionary.canGoBack && (
          <button type="button" className="btn" onClick={dictionary.back}>
            ‹ Back
          </button>
        )}
      </div>
      {head && <h4 className="dictionary__title">{head.heading}</h4>}
      {head && head.work !== asked && (
        <p className="dictionary__other muted">
          Not in {info(asked).short}; this is from {info(head.work).short}.
        </p>
      )}
      <div className="dictionary__article" key={head ? `${head.work}/${head.heading}` : ''}>
        {body}
      </div>
      {head && <p className="dictionary__credit muted">{info(head.work).name} · public domain</p>}
    </div>
  )
}
```

`dictionary.css`:

```css
.dictionary {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  gap: 6px;
}
.dictionary__find {
  position: relative;
}
.dictionary__find input {
  box-sizing: border-box;
  width: 100%;
}
.dictionary__find p {
  margin: 4px 0 0;
}
.dictionary__matches {
  position: absolute;
  z-index: 2;
  top: 100%;
  right: 0;
  left: 0;
  max-height: 220px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  border: 1px solid var(--border);
  background: var(--panel);
  list-style: none;
}
.dictionary__matches li {
  padding: 4px 8px;
  cursor: pointer;
}
.dictionary__matches li:hover,
.dictionary__matches li[aria-selected='true'] {
  background: var(--hover);
}
.dictionary__bar {
  display: flex;
  gap: 6px;
}
.dictionary__title {
  margin: 4px 0 0;
  font-size: 15px;
}
.dictionary__other,
.dictionary__credit {
  margin: 0;
  font-size: 12px;
}
.dictionary__article {
  flex: 1;
  min-height: 90px;
  overflow-y: auto;
  user-select: text;
}
.dictionary__article p {
  margin: 0 0 8px;
  line-height: 1.45;
}
.dictionary__item {
  padding-left: 1em;
}
.dictionary__link {
  display: inline;
  color: var(--accent);
  text-decoration: underline;
  cursor: pointer;
}
.dictionary__error {
  color: var(--error);
}
/* Controls are left out when the section is copied. */
.dictionary__find,
.dictionary__bar {
  user-select: none;
}
```

- [ ] **Step 4:** Run the test — expect PASS. `npm run typecheck`.
- [ ] **Step 5:** Commit: `feat(dictionary): the Dictionary section`.

---

### Task 6: Clicks, the right-click item and the study window

**Files:** Modify `src/shared/panels.ts`, `src/shared/popouts.ts`, `src/main/userDb.ts`, `src/renderer/src/control/ReadingPane.tsx`, `PreviewMenu.tsx`, `ControlScreen.tsx`, `tests/shared/popouts.test.ts`, `tests/main/userDb.test.ts`; test `tests/renderer/PreviewMenu.test.tsx`, create `tests/renderer/DictionaryStudy.test.tsx`.

**Interfaces — Produces:** on `ReadingPane`: `dictionaryWord?(p: VersePoint): string | null`, `onDictionary?(p: VersePoint): void`; on `PreviewMenu`: `lookUp?: { heading: string; onLookUp(): void } | null`.

- [ ] **Step 1: Write the failing tests**

`popouts.test.ts`: add `'dictionary'` after `'commentary'` in the expected list. `userDb.test.ts`: the sections folded the first time are `['lists', 'notes', 'dictionary']`; name the test "folds only the Lists, Notes and Dictionary sections the first time".

`PreviewMenu.test.tsx`:

```tsx
describe('Look up', () => {
  it('names the article, and is there only when there is one', () => {
    const out = renderToStaticMarkup(<PreviewMenu {...props(false)} lookUp={{ heading: 'Nicodemus', onLookUp: noop }} />)
    expect(out).toMatch(/<button(?![^>]*disabled)[^>]*>Look up “Nicodemus”</)
    expect(renderToStaticMarkup(<PreviewMenu {...props(true)} />)).not.toContain('Look up')
  })
})
```

`tests/renderer/DictionaryStudy.test.tsx`. In the fake Bible every verse is "God so loved", and `clickWord` clicks "God":

```tsx
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import type { DictionaryRow } from '../../src/shared/dictionary'
import { settle } from '../helpers/renderHook'
import { all, button, click, clickWord, closeStudyWindow, find, openStudyWindow, passages, show } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
afterEach(closeStudyWindow)

const GOD: DictionaryRow[] = [['god', 'easton', 'God', 0]]
const open = (rows: DictionaryRow[] | null = GOD, more: Partial<ControlApi> = {}) =>
  openStudyWindow({
    getDictionaryRows: async () => rows,
    getArticle: async () => ({ meaning: null, blocks: [{ runs: ['SECRET article, ', { refs: 'Rom 5:8', text: 'Rom. 5:8' }] }] }),
    ...more,
  })
const section = () => find('section[aria-label="Dictionary"]')!
const isOpen = () => section().querySelector('.section__body') !== null
const unfold = () => click(section().querySelector<HTMLElement>('.section__head button'))
const menuItem = () => all('[role="menuitem"]').find(b => b.textContent?.startsWith('Look up'))
const rightClick = async () => {
  await clickWord('43.3.16')
  await settle(() =>
    find('.reading [data-verse-key="43.3.16"]')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 })),
  )
}

describe('the dictionary in the study window', () => {
  it('a click shows Strong’s as before and has the article ready, without unfolding the section', async () => {
    await open()
    await show('jn 3:16')
    await clickWord('43.3.16')
    expect(find('section[aria-label="Strong\'s"]')!.textContent).toContain('G2316')
    expect(isOpen()).toBe(false)
    await unfold()
    expect(section().textContent).toContain('SECRET article')
  })
  it('the right-click item opens the section on the article', async () => {
    await open()
    await show('jn 3:16')
    await rightClick()
    expect(menuItem()!.textContent).toBe('Look up “God”')
    await click(menuItem())
    expect(isOpen()).toBe(true)
    expect(section().textContent).toContain('SECRET article')
  })
  it('has no item for a word without an article, or without a dictionary', async () => {
    for (const rows of [[['ephah', 'easton', 'Ephah', 0]] as DictionaryRow[], null]) {
      await open(rows)
      await show('jn 3:16')
      await rightClick()
      expect(menuItem()).toBeUndefined()
      closeStudyWindow()
    }
  })
  it('a reference opens as a cross-reference does, and the article stays', async () => {
    await open()
    await show('jn 3:16')
    await rightClick()
    await click(menuItem())
    await click(all('.dictionary__link').find(l => l.textContent === 'Rom. 5:8'))
    expect(passages()).toEqual(['Romans 5:8'])
    expect(section().textContent).toContain('SECRET article')
  })
  it('remembers the dictionary, and never gives the display an article', async () => {
    const api = await open()
    await show('jn 3:16')
    await rightClick()
    await click(menuItem())
    await click(button("Smith's"))
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ dictionary: 'smith' }))
    await click(button('Present ▶'))
    await settle()
    expect(api.present).toHaveBeenCalled()
    expect(JSON.stringify(api.present.mock.calls)).not.toContain('SECRET')
  })
})
```

- [ ] **Step 2:** Run the four files — expect FAIL.
- [ ] **Step 3: Write the code**

`panels.ts`: `'dictionary'` after `'commentary'` in `PANEL_NAMES` and at the end of `FOLDED_AT_FIRST`; its comment becomes `/** Folded the first time the app runs (Notes and Dictionary: the Study column is full already, and asking for one opens it). */`.
`popouts.ts`: `'dictionary'` after `'commentary'`; title `Dictionary`; size `{ width: 460, height: 640 }`.
`userDb.ts`: `dictionary: 'dictionarySectionCollapsed',`.

`PreviewMenu.tsx`: add to `Props` and the parameters

```ts
  /** The dictionary article on the right-clicked word; null when it has none. */
  lookUp?: { heading: string; onLookUp(): void } | null
```

and, before the `{onAddNote && (` block:

```tsx
      {lookUp && item(`Look up “${lookUp.heading}”`, lookUp.onLookUp, { enabled: true })}
      {lookUp && !onAddNote && <div className="context-menu__sep" role="separator" />}
```

`ReadingPane.tsx`: `MENU_HEIGHT` becomes `340`; add the two props:

```ts
  /** The heading of the dictionary's article on a word, or null. */
  dictionaryWord?(p: VersePoint): string | null
  /** Look the word up in the dictionary. */
  onDictionary?(p: VersePoint): void
```

The menu state gets `point: VersePoint | null`; in `handleContextMenu`'s `setMenu`, `point: wordUnder(e.clientX, e.clientY)?.p ?? null,`. Before the `return`:

```ts
  const heading = menu?.point ? (props.dictionaryWord?.(menu.point) ?? null) : null
```

and on `PreviewMenu`: `lookUp={heading && menu.point ? { heading, onLookUp: () => props.onDictionary?.(menu.point!) } : null}`.

`ControlScreen.tsx`: import `DictionaryPanel`, `useDictionary`, `keysAt`, `strongsAt` (beside `lookupTarget`) and `POPOUT_TITLES` (beside `PopoutPanel`). After `const notes = useNotes()`:

```ts
  const dictionary = useDictionary(prefs.dictionary, work => updatePrefs({ dictionary: work }))
```

Make the notes' "bring into view" serve both sections. Replace the `notesAsked` state and effect with:

```ts
  // A section that is asked for may be far down its column: bring it into view.
  const [asked, setAsked] = useState<{ panel: PopoutPanel } | null>(null)
  useEffect(() => {
    if (asked) document.querySelector(`section[aria-label="${POPOUT_TITLES[asked.panel]}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }, [asked])
```

and the end of `showNotes` (from `if (popouts.out.notes)`) with `reveal('notes')`, adding above it:

```ts
  /** Opens a Study section wherever it is: unfolded and in view, or its own window in front. */
  const reveal = (panel: PopoutPanel) => {
    if (popouts.out[panel]) {
      popouts.show(panel)
      return
    }
    fold('study', false)
    fold(panel, false)
    setAsked({ panel })
  }
  /** The dictionary keys for a word in the text. */
  const keysOf = (p: VersePoint) => {
    const verse = [reading.group, ...selection.groups].flatMap(g => g?.verses ?? []).find(v => v.bookId === p.bookId && v.chapter === p.chapter && v.verse === p.verse)
    return verse ? keysAt(verse.text, p.offset, strongsAt(verse.strongs ?? [], p.offset)?.id ?? null) : []
  }
```

As the first line of `lookupWord`: `dictionary.lookUp(keysOf(p))`. Rename `openFromNote` to `openPassages` (it now serves both). In `sectionBody`, after `commentary`:

```tsx
    dictionary: (
      <DictionaryPanel dictionary={dictionary} onOpen={refs => index && openPassages(parseReferences(refs, index).groups)} />
    ),
```

`SECTION_CLASS` gets `dictionary: 'section--commentary'` (the same scrolling body). On `ReadingPane`:

```tsx
            dictionaryWord={p => dictionary.find(keysOf(p))}
            onDictionary={p => {
              dictionary.lookUp(keysOf(p))
              reveal('dictionary')
            }}
```

After the Commentary section:

```tsx
            <Section
              title="Dictionary"
              className="section--commentary"
              folded={folded.dictionary}
              onFold={f => fold('dictionary', f)}
              popout={popout('dictionary')}
            >
              {sectionBody.dictionary}
            </Section>
```

- [ ] **Step 4:** `npm test` beside `npm run typecheck` — expect all PASS. A test that lists sections or folded panels needs `dictionary` added; any other failure is a real one.
- [ ] **Step 5:** Commit: `feat(dictionary): look words up from the text, in the Study column or its own window`.

---

### Task 7: The real app

**Files:** Create `e2e/dictionary.spec.ts`.

- [ ] **Step 1: Write the test**

```ts
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/* The Bible dictionary, driving the real app built by `npm run e2e`, with the real articles. */

const ROOT = resolve(__dirname, '..')
let app: ElectronApplication
let page: Page
let work: string
const section = () => page.locator('section[aria-label="Dictionary"]')
const go = async (reference: string) => {
  await page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill(reference)
  await page.keyboard.press('Enter')
}
/** The middle of a word in the reading pane. */
const place = (key: string, word: string) =>
  page.locator(`.reading [data-verse-key="${key}"]`).evaluate((el, word) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const at = n.textContent!.indexOf(word)
      if (at < 0) continue
      const r = document.createRange()
      r.setStart(n, at)
      r.setEnd(n, at + word.length)
      const b = r.getBoundingClientRect()
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
    }
    throw new Error(`No "${word}"`)
  }, word)
const press = async (key: string, word: string, button: 'left' | 'right' = 'left') => {
  await expect(page.locator(`.reading [data-verse-key="${key}"]`)).toBeInViewport()
  const { x, y } = await place(key, word)
  await page.mouse.click(x, y, { button })
}

test.describe.configure({ mode: 'serial', timeout: 20_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('right-click opens the folded section on the article, in view', async () => {
  await go('jn 3:1')
  await press('43.3.1', 'Nicodemus', 'right')
  await page.getByRole('menuitem', { name: 'Look up “Nicodemus”' }).click()
  await expect(section().locator('h4')).toHaveText('Nicodemus')
  await expect(section()).toContainText('Meaning (Hitchcock): victory of the people')
  await expect(section().getByText('a member of the Sanhedrin')).toBeInViewport()
  await page.screenshot({ path: test.info().outputPath('article.png') })
})

test('a click follows along, and a word without an article changes nothing', async () => {
  await press('43.3.1', 'Pharisees')
  await expect(section().locator('h4')).toHaveText('Pharisees')
  await press('43.3.1', 'named')
  await expect(page.locator('section[aria-label="Strong\'s"]')).toContainText('"named"')
  await expect(section().locator('h4')).toHaveText('Pharisees')
  await section().getByRole('button', { name: '‹ Back' }).click()
  await expect(section().locator('h4')).toHaveText('Nicodemus')
})

test('Smith’s, the box, and the city of On', async () => {
  await section().getByRole('button', { name: "Smith's" }).click()
  await expect(section()).toContainText('a teacher of Israel')
  await section().getByRole('combobox').fill('mary')
  await section().getByRole('option', { name: 'Mary', exact: true }).click()
  await expect(section()).toContainText('Mary Magdalene')
  await go('gen 41:45')
  await press('1.41.45', 'On.', 'right')
  await expect(page.getByRole('menuitem', { name: 'Look up “On”' })).toBeVisible()
  await page.keyboard.press('Escape')
})

test('its own window, a reference, copying, and no trace on the display', async () => {
  const opened = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Pop out Dictionary' }).click()
  const win = await opened
  await win.getByRole('combobox').fill('ephah')
  await win.keyboard.press('Enter')
  await expect(win.locator('h4')).toHaveText('Ephah')
  await win.getByRole('button', { name: "Easton's" }).click()
  await expect(win.getByText('a grain measure')).toBeVisible()
  await win.screenshot({ path: test.info().outputPath('own-window.png') })
  const copied = await win.locator('.dictionary').evaluate(el => {
    getSelection()!.selectAllChildren(el)
    return getSelection()!.toString()
  })
  expect(copied).toContain('a grain measure')
  expect(copied).not.toContain('Back')
  await win.locator('.dictionary__link', { hasText: 'Gen. 25:4' }).first().click()
  await expect(page.locator('h2.reading-pane__title')).toHaveText('Genesis 25')
  const shown = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Present ▶' }).click()
  const display = await shown
  await expect(display.locator('body')).toContainText('Midian')
  await expect(display.locator('body')).not.toContainText('grain measure')
  await expect(display.locator('body')).not.toContainText('Hitchcock')
})
```

- [ ] **Step 2:** `npx electron-vite build && npx playwright test e2e/dictionary.spec.ts --reporter=line` — expect 4 passed. The features exist by now, so a failure is a bug to track down (superpowers:systematic-debugging).
- [ ] **Step 3: Prove a test can fail.** Take `reveal('dictionary')` out of `ControlScreen`, rebuild: the first test must FAIL. Put it back and rebuild.
- [ ] **Step 4:** Look at both screenshots: the article is readable, the links and buttons do not overlap, nothing is cut off.
- [ ] **Step 5:** Commit: `test(dictionary): the dictionary in the real app`.

---

### Task 8: Every name in the KJV, help, and the full checks

**Files:** Create `tests/data/dictionaryNames.test.ts`; modify `src/renderer/src/control/HelpPanel.tsx`, `tests/renderer/HelpPanel.test.tsx`, `README.md`, `src/shared/releaseNotes.ts`.

- [ ] **Step 1: Write the whole-Bible test**

```ts
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { BibleDb } from '../../src/main/bibleDb'
import { DictionaryIndex, keysAt } from '../../src/shared/dictionary'
import { strongsAt } from '../../src/shared/strongs'

/** Looks up names all through the real KJV, so a change to the matching cannot quietly lose them. */
it('finds an article for nearly every use of a name', () => {
  const db = BibleDb.open(join(__dirname, '../../resources/bible.db'))
  try {
    const index = new DictionaryIndex(db.dictionaryRows()!)
    const find = (bookId: number, chapter: number, verse: number, word: string) => {
      const [v] = db.getVerses({ bookId, startChapter: chapter, startVerse: verse, endChapter: chapter, endVerse: verse })
      const at = v.text.indexOf(word)
      expect(at, `${word} in ${v.text}`).toBeGreaterThanOrEqual(0)
      return index.find(keysAt(v.text, at, strongsAt(v.strongs ?? [], at)?.id ?? null), 'easton')?.head.heading ?? null
    }
    expect(find(43, 3, 1, 'Nicodemus')).toBe('Nicodemus')
    expect(find(1, 41, 45, 'On.')).toBe('On')
    expect(find(34, 3, 8, 'No,')).toBe('No')
    expect(find(43, 3, 13, 'no man')).not.toBe('No')
    expect(find(44, 12, 12, 'Mark')).toBe('Mark')
    expect(find(40, 27, 57, 'Arimath')).toMatch(/^Arimathea/)

    let names = 0
    let found = 0
    for (let bookId = 1; bookId <= 66; bookId++) {
      for (const v of db.getVerses({ bookId, startChapter: 1, startVerse: 1, endChapter: 999, endVerse: 999 })) {
        // A capital straight after a small letter's word is a name, or the start of what someone says.
        for (const m of v.text.matchAll(/(?<=[a-z] )[A-Z][a-z]{5,}/g)) {
          names++
          if (index.find(keysAt(v.text, m.index, null), 'easton')) found++
        }
      }
    }
    expect(names).toBeGreaterThan(5_000)
    expect(found / names).toBeGreaterThan(0.95)
  } finally {
    db.close()
  }
})
```

Run it: `npm test -- tests/data/dictionaryNames.test.ts`. If the last share is a little under 0.95, print the names that are missing, most used first, and go through them: add a KJV spelling to `SPELLINGS` where an article exists under another. Do not lower the number without having looked.

- [ ] **Step 2: Write the failing help test** in `HelpPanel.test.tsx`:

```tsx
  it('explains the Bible dictionary', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Bible dictionary', 'Look up', 'Hitchcock', 'DICTIONARY-SOURCES.txt']) expect(out).toContain(text)
  })
```

- [ ] **Step 3: Write the help**, before `<h3>Maps</h3>`:

```tsx
        <h3>Bible dictionary</h3>
        <p>
          The <strong>Dictionary</strong> section says who a person was, where a place was, or what a thing such as an ephah is.
          Click a word in the text: if there is an article on it, it is shown there. Or right-click the word and choose{' '}
          <strong>Look up</strong>, which opens the section too, or type a name in its box.
        </p>
        <ul>
          <li>
            Choose <strong>Easton&apos;s</strong> or <strong>Smith&apos;s</strong>. If only the other has the article, you see that one,
            and it says so. Above it is what a name means, from Hitchcock.
          </li>
          <li>
            Verses in an article open the way <strong>Settings</strong> says a cross-reference does. Links to other articles open
            here, and <strong>Back</strong> returns.
          </li>
          <li>Several people can have one name: the article covers them all, or <strong>Also</strong> lists the others.</li>
          <li>
            These are books from the 1800s. Some history is out of date, and each has its author&apos;s views, for example on
            baptism. The name of the dictionary is always under the article.
          </li>
          <li>The dictionary is for you; it never goes to the display.</li>
        </ul>
        <p className="muted">Easton, Smith and Hitchcock are in the public domain; see DICTIONARY-SOURCES.txt beside the program.</p>
```

Add Dictionary to the lists of sections in the pop-out and copying paragraphs.

- [ ] **Step 4: README**, after the Commentary item, and add Dictionary to the lists of sections:

```markdown
- **Dictionary**: Easton's and Smith's Bible dictionaries, both public domain (see `DICTIONARY-SOURCES.txt`), with Hitchcock's name meanings. Click a word in the text, right-click it → **Look up**, or type a name. To rebuild it, put CrossWire's `Easton.zip`, `Smith.zip` and `Hitchcock.zip` in `data/source/dictionaries/` and run `npm run import-dictionaries`.
```

- [ ] **Step 5: Release notes**, at the top of `RELEASE_NOTES` (`date` is the day the installer is built):

```ts
  {
    version: '0.1.34',
    date: '2026-12-26',
    changes: [
      "Bible dictionary: click a word, or right-click it and choose Look up, to read about it in Easton's or Smith's Bible Dictionary, with what a name means.",
      'You can also type a name in the Dictionary section. It works without the internet.',
    ],
  },
```

- [ ] **Step 6: Full checks.** Side by side: `npm run typecheck`, `npm test`, `npx electron-vite build`. Then, each with its own `--output` folder and `--reporter=line`: side by side `lessons`, `verse-audio`, and `dictionary notes copy-paste commentary empty-screen find-verse-times videos`; afterwards `popouts` alone. Everything passes. If a `lessons` step fails on a mouse or scroll action, run `lessons` alone before suspecting the change.
- [ ] **Step 7:** Commit: `docs(dictionary): help, README, release notes and the whole-Bible check`.
- [ ] **Step 8:** Start the app for the user on a test profile and let them try it before any installer is built or anything is pushed.
