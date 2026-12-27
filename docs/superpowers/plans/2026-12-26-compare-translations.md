# Compare Translations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The ASV, the World English Bible and the Berean Standard Bible can stand beside the King James Version, each verse level with its partners, for the teacher and the class, with a list of every verse they do not have.

**Architecture:** Each translation is a small database of its own in `resources/translations`, kept under the KJV's verse numbers. The window loads a ticked one whole, so everything after that is worked out at once and nothing can arrive late. `usePresenting`, still the only code that tells the display what to show, puts the translations beside whatever is sent: chosen verses, lesson steps and the chapter being read alike.

**Tech Stack:** Electron 44, React 19, TypeScript 7, better-sqlite3, Vitest 5, Playwright. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-26-compare-translations-design.md`

All the code below was built and run in a copy of the project while this plan was written: types clean, every unit test and every real app test passing, and its pictures looked at in light, dark, a narrow window, and on the display with two and four columns.

## Global Constraints

- The words of a translation are never changed. A verse that is not in one is never filled in: it says "Not in this translation".
- The KJV is always the first column. Search, Strong's, highlights, notes, audio, printing, exports, handouts and memory verses stay with it.
- Nothing reaches the class that they should not see: not with "The class sees them too" unticked, not with Follow off until it is sent.
- With nothing ticked, the app is as it was. `resources/bible.db` is not touched.
- `src/main/translations.ts` does not know which translations come with the app, so that one added later is the same to it.
- Many files use CRLF. Keep each file's own line endings. The patches below are shown with LF.
- Leave the user's untracked files alone. Stage files by name, never `git add -A`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Decided while building it in the copy

- A translation is loaded whole when it is first ticked (about 5 MB), not passage by passage. This is simpler, and the class can never see half of it.
- In the page, one column comes after another, and the grid puts the verses level. Dragging over words in a column therefore stays in that column.
- `KeepPlace` is a class component, because only a class can look at the page just before it changes. It keeps the verse at the top where it was, in the study window and on the display.
- The Hebrew letters over the parts of Psalm 119 in the ASV are headings, and are left out. The ASV's "[Selah" has no closing bracket in the source, and stays so.
- The three files are 15 MB together and are kept in git, as `resources/bible.db` is.

---

### Task 1: The rules

**Files:** Create `src/shared/compare.ts`; modify `src/shared/types.ts`, `src/shared/presenting.ts`, `src/shared/studyPrefs.ts`; tests `tests/shared/compare.test.ts`, `tests/shared/studyPrefs.test.ts`.

**Interfaces — Produces:** `OtherVerse { text; redLetter; own? }`, `OtherText { id; short; verses }`, `DisplayState.others?`, `Shown.others?`; `TranslationInfo`, `TranslationRow`, `ComparePrefs { ids; classSees }`, `normalizeCompare(raw)`, `LoadedTranslation`, `toTranslation(info, rows)`, `besides(translations, groups): OtherText[]`, `MissingVerses { verses; moved }`, `findMissing`, `findMoved`, `missingLabel`, `namesOf`, `missingAsText`; `StudyPrefs.compare: ComparePrefs`.

- [ ] **Step 1: Write the failing tests.** `tests/shared/compare.test.ts`

```ts
import { describe, expect, it } from 'vitest'
import { besides, findMissing, findMoved, missingAsText, namesOf, normalizeCompare, toTranslation, type TranslationInfo } from '../../src/shared/compare'
import { NOTHING_SHOWN, textKey, toDisplayState, wouldChange, type Shown } from '../../src/shared/presenting'
import { normalizeStudyPrefs } from '../../src/shared/studyPrefs'
import type { DisplayGroup } from '../../src/shared/types'

const info = (id: string, short: string): TranslationInfo => ({ id, short, name: short, copyright: '', terms: '' })
const INFOS = [info('asv', 'ASV'), info('web', 'World English'), info('bsb', 'Berean')]
const group = (...verses: [number, number, number][]): DisplayGroup => ({
  label: 'x',
  verses: verses.map(([bookId, chapter, verse]) => ({ bookId, chapter, verse, text: 'k', redLetter: [], highlights: [] })),
})

describe('the saved choices', () => {
  it('are none ticked, and the class sees them, until changed', () => {
    expect(normalizeStudyPrefs({}).compare).toEqual({ ids: [], classSees: true })
  })
  it('survive anything saved wrongly', () => {
    expect(normalizeCompare({ ids: ['bsb', 3, '', 'bsb', null, 'asv'], classSees: 'no' })).toEqual({ ids: ['bsb', 'asv'], classSees: true })
    expect(normalizeCompare({ ids: 'bsb', classSees: false })).toEqual({ ids: [], classSees: false })
    expect(normalizeCompare(7)).toEqual({ ids: [], classSees: true })
  })
})

describe('the verses beside these', () => {
  const web = toTranslation(INFOS[1], [
    [45, 14, 23, 'a', null, null],
    [45, 16, 25, 'b', [[0, 1]], '14:24'],
    [40, 1, 1, 'c', null, null],
  ])
  it('are found under the KJV numbers, over several passages, without those that are not there', () => {
    expect(besides([web], [group([45, 16, 24], [45, 16, 25]), group([40, 1, 1])])).toEqual([
      { id: 'web', short: 'World English', verses: { '45.16.25': { text: 'b', redLetter: [{ start: 0, end: 1 }], own: '14:24' }, '40.1.1': { text: 'c', redLetter: [] } } },
    ])
  })
  it('leave out a translation that could not be read', () => {
    expect(besides([{ id: 'asv', short: 'ASV', verses: null }, web], [group([40, 1, 1])]).map(o => o.id)).toEqual(['web'])
  })
})

describe('the list of missing verses', () => {
  const kjv: [number, number, number, string][] = [[40, 17, 20, 'a'], [40, 17, 21, 'b'], [44, 8, 37, 'c']]
  const list = findMissing(kjv, [{ id: 'asv', keys: new Set(['40.17.20']) }, { id: 'web', keys: new Set(['40.17.20', '40.17.21']) }])
  it('is in Bible order and says which translations', () => {
    expect(list.map(v => [v.verse, v.notIn])).toEqual([[21, ['asv']], [37, ['asv', 'web']]])
  })
  it('is copied as text', () => {
    expect(missingAsText(list, INFOS)).toBe(
      'Verses of the King James Version that are not in another translation\n\nMatthew 17:21 (not in ASV)\nb\n\nActs 8:37 (not in ASV and World English)\nc',
    )
    expect(namesOf(['bsb', 'asv', 'web'], INFOS)).toBe('ASV, World English and Berean')
  })
  it('joins moved verses into passages only while both numbers run on', () => {
    const at = (chapter: number, verse: number, c: number, v: number) => ({ at: { bookId: 45, chapter, verse }, own: { chapter: c, verse: v } })
    expect(findMoved('x', [at(16, 25, 14, 24), at(16, 26, 14, 25), at(16, 27, 15, 1)])).toEqual([
      { id: 'x', kjv: 'Romans 16:25-26', own: 'Romans 14:24-25' },
      { id: 'x', kjv: 'Romans 16:27', own: 'Romans 15:1' },
    ])
  })
})

describe('what is on the display', () => {
  const verses: Shown = { ...NOTHING_SHOWN, passages: [{ label: 'x', bookId: 1, startChapter: 1, startVerse: 1, endChapter: 1, endVerse: 1, whole: false, inputStart: 0, inputEnd: 0 }], groups: [group([1, 1, 1])] }
  const compared: Shown = { ...verses, others: [{ id: 'asv', short: 'ASV', verses: {} }] }
  it('changes with the translations, but is the same passage', () => {
    expect(wouldChange(verses, compared)).toBe(true)
    expect(wouldChange(compared, { ...compared, others: [{ ...compared.others![0], id: 'web' }] })).toBe(true)
    expect(textKey(verses)).toBe(textKey(compared))
  })
  it('has them only when there are some', () => {
    expect(toDisplayState(compared, false).others).toHaveLength(1)
    expect('others' in toDisplayState(verses, false)).toBe(false)
  })
})
```

In `tests/shared/studyPrefs.test.ts`

```diff
--- a/tests/shared/studyPrefs.test.ts
+++ b/tests/shared/studyPrefs.test.ts
@@ -22,4 +22,5 @@
       classEnds: '10:45',
       teacherNoteSize: 40,
+      compare: { ids: ['bsb'], classSees: false },
     }
     expect(normalizeStudyPrefs(prefs)).toEqual(prefs)
```

- [ ] **Step 2:** Run both. Expected: they fail, the module and the setting are not there.
- [ ] **Step 3: The rules**, in `src/shared/compare.ts`

```ts
import { spanLabel } from './parser'
import type { VerseRef } from './pickerSelection'
import type { VerseRow } from './search'
import type { DisplayGroup, OtherText, OtherVerse } from './types'

/** A translation that can go beside the KJV. */
export interface TranslationInfo {
  id: string
  /** On the Compare button and over its column. */
  short: string
  name: string
  copyright: string
  terms: string
}

/** Book, chapter and verse in the KJV, the text, the words of Jesus as [start, end], and its own number where that differs. */
export type TranslationRow = [bookId: number, chapter: number, verse: number, text: string, red: [number, number][] | null, own: string | null]

export interface ComparePrefs {
  /** The ticked translations. */
  ids: string[]
  /** The class sees them too. */
  classSees: boolean
}

export function normalizeCompare(raw: unknown): ComparePrefs {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const ids = Array.isArray(r.ids) ? r.ids.filter((id): id is string => typeof id === 'string' && id !== '') : []
  return { ids: [...new Set(ids)], classSees: r.classSees !== false }
}

const keyOf = (v: VerseRef) => `${v.bookId}.${v.chapter}.${v.verse}`

/** A whole translation, by the KJV's verse numbers. */
export interface LoadedTranslation {
  id: string
  short: string
  /** Null when its file could not be read. */
  verses: ReadonlyMap<string, OtherVerse> | null
}

export function toTranslation({ id, short }: TranslationInfo, rows: TranslationRow[]): LoadedTranslation {
  const verses = new Map<string, OtherVerse>()
  for (const [bookId, chapter, verse, text, red, own] of rows) {
    verses.set(keyOf({ bookId, chapter, verse }), {
      text,
      redLetter: (red ?? []).map(([start, end]) => ({ start, end })),
      ...(own !== null && { own }),
    })
  }
  return { id, short, verses }
}

/** The verses that go beside these. Translations that could not be read are left out. */
export function besides(translations: LoadedTranslation[], groups: DisplayGroup[]): OtherText[] {
  return translations.flatMap(({ id, short, verses }) => {
    if (!verses) return []
    const out: Record<string, OtherVerse> = {}
    for (const g of groups) {
      for (const v of g.verses) {
        const other = verses.get(keyOf(v))
        if (other) out[keyOf(v)] = other
      }
    }
    return [{ id, short, verses: out }]
  })
}

export interface MissingVerse extends VerseRef {
  /** The KJV's words. */
  text: string
  /** The translations that do not have it, by id. */
  notIn: string[]
}

export interface MissingVerses {
  verses: MissingVerse[]
  /** Passages numbered differently: "Romans 16:25-27", and where the translation has them. */
  moved: { id: string; kjv: string; own: string }[]
}

/** The verses of the KJV that are not in a translation, in Bible order. */
export function findMissing(kjv: VerseRow[], translations: { id: string; keys: ReadonlySet<string> }[]): MissingVerse[] {
  const out: MissingVerse[] = []
  for (const [bookId, chapter, verse, text] of kjv) {
    const key = keyOf({ bookId, chapter, verse })
    const notIn = translations.filter(t => !t.keys.has(key)).map(t => t.id)
    if (notIn.length > 0) out.push({ bookId, chapter, verse, text, notIn })
  }
  return out
}

/** Runs of verses with another number, as passages. */
export function findMoved(id: string, rows: { at: VerseRef; own: { chapter: number; verse: number } }[]): MissingVerses['moved'] {
  const runs: (typeof rows)[] = []
  for (const row of rows) {
    const last = runs.at(-1)?.at(-1)
    const next =
      last &&
      last.at.bookId === row.at.bookId &&
      last.at.chapter === row.at.chapter &&
      last.at.verse + 1 === row.at.verse &&
      last.own.chapter === row.own.chapter &&
      last.own.verse + 1 === row.own.verse
    if (next) runs.at(-1)!.push(row)
    else runs.push([row])
  }
  const label = (bookId: number, a: { chapter: number; verse: number }, b: { chapter: number; verse: number }) =>
    spanLabel({ bookId, startChapter: a.chapter, startVerse: a.verse, endChapter: b.chapter, endVerse: b.verse })
  return runs.map(run => ({
    id,
    kjv: label(run[0].at.bookId, run[0].at, run.at(-1)!.at),
    own: label(run[0].at.bookId, run[0].own, run.at(-1)!.own),
  }))
}

export const missingLabel = (v: VerseRef) =>
  spanLabel({ bookId: v.bookId, startChapter: v.chapter, startVerse: v.verse, endChapter: v.chapter, endVerse: v.verse })

/** "ASV and Berean", in the order of the menu. */
export function namesOf(ids: string[], infos: TranslationInfo[]): string {
  const names = infos.filter(i => ids.includes(i.id)).map(i => i.short)
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

/** The list as text, for Copy list. */
export const missingAsText = (verses: MissingVerse[], infos: TranslationInfo[]) =>
  ['Verses of the King James Version that are not in another translation', ...verses.map(v => `${missingLabel(v)} (not in ${namesOf(v.notIn, infos)})\n${v.text}`)].join('\n\n')
```

What the display is told, and the saved choices:

```diff
--- a/src/shared/types.ts
+++ b/src/shared/types.ts
@@ -112,4 +112,21 @@
 }
 
+/** A verse of another translation. */
+export interface OtherVerse {
+  text: string
+  redLetter: Span[]
+  /** Its own number, "14:24", where that is not the KJV's. */
+  own?: string
+}
+
+/** Another translation's verses, to go beside the KJV's. Those it does not have are left out. */
+export interface OtherText {
+  id: string
+  /** Over its column. */
+  short: string
+  /** By the KJV's number, "43.3.16". */
+  verses: Record<string, OtherVerse>
+}
+
 export type ScrollCommand =
   | { kind: 'lineUp' | 'lineDown' | 'pageUp' | 'pageDown' | 'home' | 'end' }
@@ -130,4 +147,6 @@
   /** An event from the harmony of the Gospels: the groups side by side; left out at other times. */
   columns?: DisplayColumns
+  /** Other translations beside the verses; left out when there are none. */
+  others?: OtherText[]
 }
 
```

```diff
--- a/src/shared/presenting.ts
+++ b/src/shared/presenting.ts
@@ -1,4 +1,4 @@
 import type { DisplayMap } from './maps'
-import type { DisplayColumns, DisplayGroup, DisplayState, DisplayStrongs, RefGroup } from './types'
+import type { DisplayColumns, DisplayGroup, DisplayState, DisplayStrongs, OtherText, RefGroup } from './types'
 
 /** A snapshot of what was last sent to the display, or what would be sent now. */
@@ -13,4 +13,6 @@
   /** An event from the harmony: the groups side by side. */
   columns?: DisplayColumns
+  /** Other translations beside the verses. usePresenting puts them in. */
+  others?: OtherText[]
 }
 
@@ -21,5 +23,5 @@
 
 // Highlights are left out: they reach the display by themselves.
-const keyOf = ({ passages, strongs, map, columns }: Shown) =>
+const keyOf = ({ passages, strongs, map, columns, others }: Shown) =>
   JSON.stringify([
     passages.map(p => [p.label, p.bookId, p.startChapter, p.startVerse, p.endChapter, p.endVerse]),
@@ -28,4 +30,5 @@
     map ? [map.id, round(map.view.cx), round(map.view.cy), round(map.view.w), round(map.view.h)] : null,
     columns ? [columns.title, columns.accounts.map(a => a.label)] : null,
+    others ? others.map(o => o.id) : null,
   ])
 
@@ -33,8 +36,8 @@
 export const wouldChange = (shown: Shown, next: Shown) => keyOf(shown) !== keyOf(next)
 
-/** What tells one passage or map on the display from another, whatever Strong's entry is with it. */
-export const textKey = (shown: Shown) => keyOf({ ...shown, strongs: null })
+/** What tells one passage or map on the display from another, whatever Strong's entry or translations are with it. */
+export const textKey = (shown: Shown) => keyOf({ ...shown, strongs: null, others: undefined })
 
-export const toDisplayState = ({ groups, strongs, map, hidden, columns }: Shown, blank: boolean, reading: string | null = null): DisplayState => ({
+export const toDisplayState = ({ groups, strongs, map, hidden, columns, others }: Shown, blank: boolean, reading: string | null = null): DisplayState => ({
   groups,
   strongs,
@@ -44,4 +47,5 @@
   ...(hidden && { hidden }),
   ...(columns && { columns }),
+  ...(others && { others }),
 })
 
```

```diff
--- a/src/shared/studyPrefs.ts
+++ b/src/shared/studyPrefs.ts
@@ -5,4 +5,5 @@
 import { normalizeStudyOrder, type StudySection } from './studyOrder'
 import { isClassEnd } from './classClock'
+import { normalizeCompare, type ComparePrefs } from './compare'
 import { entryById } from './harmony'
 import type { MapView } from './maps'
@@ -73,4 +74,6 @@
   /** The size of the note in the teacher view. */
   teacherNoteSize: number
+  /** The translations beside the KJV. */
+  compare: ComparePrefs
 }
 
@@ -103,4 +106,5 @@
   classEnds: null,
   teacherNoteSize: 28,
+  compare: normalizeCompare(null),
 }
 
@@ -156,4 +160,5 @@
     teacherNoteSize:
       typeof r.teacherNoteSize === 'number' && Number.isFinite(r.teacherNoteSize) ? clampNote(r.teacherNoteSize) : D.teacherNoteSize,
+    compare: normalizeCompare(r.compare),
   }
 }
```

- [ ] **Step 4:** Run both and `npm run typecheck`. Everything passes.
- [ ] **Step 5:** Commit: `feat(compare translations): the rules`.

### Task 2: The texts

**Files:** Create `data/lib/translations/{usfm,sources,buildTranslation,kjvVerses,checkTranslations}.ts`, `data/import-translations.ts`, `scripts/check-translations.ts`, `src/main/translations.ts`, `TRANSLATIONS-SOURCES.txt`, `resources/translations/{asv,web,bsb}.db` (made by the import); modify `package.json`; test `tests/data/translations.test.ts`.

**Interfaces — Consumes:** `TranslationInfo`, `TranslationRow`, `MissingVerses`, `findMissing`, `findMoved`. **Produces:** `class Translations { constructor(dir); list(): TranslationInfo[]; rows(id: unknown): TranslationRow[]; missing(kjv: VerseRow[]): MissingVerses }`; `npm run import-translations`, `npm run check-translations` (also in `dist`).

- [ ] **Step 1: The sources.** Unzip `eng-asv_usfm.zip`, `engwebp_usfm.zip` and `engbsb_usfm.zip` from `https://ebible.org/Scriptures/` into folders of those names in `data/source/translations/` (ignored by git). Use the files this plan was made with, downloaded 2026-12-26.
- [ ] **Step 2: Write the failing tests.** `tests/data/translations.test.ts`

```ts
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
```

- [ ] **Step 3:** Run it. Expected: it fails, the modules are not there.
- [ ] **Step 4: Reading USFM**, `data/lib/translations/usfm.ts`

```ts
import type { Span } from '../../../src/shared/types'

export interface UsfmVerse {
  chapter: number
  verse: number
  text: string
  /** The words of Jesus. */
  redLetter: Span[]
}

/** Lines that are not Bible text: headings, titles (also of Psalms), the Hebrew letters of Psalm 119, speakers and what describes the book. */
const NOT_TEXT = /^\\(?:id|ide|usfm|sts|rem|h\d?|toca?\d|mt[er]?\d?|imt\d?|is\d?|ip[ir]?|im|iot|io\d?|ie|ms\d?|mr|s\d?|sr|r|d|sp|sd\d?|cl|cp|cd|qa|qc|restore)(?=\s|$)/
/** With the space before one that has punctuation after it. */
const NOTES = /\s+\\(f|fe|x|fig)\s[\s\S]*?\\\1\*(?=[,.;:!?])|\\(f|fe|x|fig)\s[\s\S]*?\\\2\*/g
/** \w word|strong="H1"\w*: only the word. */
const ATTRIBUTES = /\|[^\\|]*(?=\\\+?w\*)/g
const MARKER = /\\(\+?)([a-z]+\d*)(\*?) ?/g
/** Markers for a few letters inside a line. The others start a new line or paragraph. */
const INLINE = new Set(['w', 'wj', 'nd', 'add', 'qs', 'tl', 'it', 'bd', 'bdit', 'em', 'sc', 'no', 'bk', 'k', 'pn', 'qt', 'sls', 'sig', 'ord', 'sup'])

/** The words of a verse without markup, and which of them are marked as Jesus'. */
function plain(raw: string): Pick<UsfmVerse, 'text' | 'redLetter'> {
  const source = raw.replace(NOTES, '').replace(ATTRIBUTES, '')
  let text = ''
  let redFrom: number | null = null
  const redLetter: Span[] = []
  const add = (s: string) => {
    for (const ch of s) {
      if (!/\s/.test(ch)) text += ch
      else if (text !== '' && !text.endsWith(' ')) text += ' '
    }
  }
  const endRed = () => {
    if (redFrom === null) return
    let start = redFrom
    while (text[start] === ' ') start++
    const end = text.trimEnd().length
    if (end > start) redLetter.push({ start, end })
    redFrom = null
  }
  let at = 0
  for (const m of source.matchAll(MARKER)) {
    add(source.slice(at, m.index))
    at = m.index + m[0].length
    const [, , name, close] = m
    // The space after a closing marker is part of the text.
    if (close) add(m[0].endsWith(' ') ? ' ' : '')
    else if (!INLINE.has(name)) add(' ')
    if (name === 'wj') {
      if (close) endRed()
      else redFrom ??= text.length
    }
  }
  add(source.slice(at))
  endRed()
  return { text: text.trimEnd(), redLetter }
}

/** The verses of one USFM book. A verse with only a footnote has no text. */
export function parseVerses(usfm: string): UsfmVerse[] {
  const out: { chapter: number; verse: number; raw: string }[] = []
  let chapter = 0
  let inVerse = false
  for (const line of usfm.replace(/^\ufeff/, '').split(/\r?\n/)) {
    if (NOT_TEXT.test(line)) continue
    for (const piece of line.split(/(?=\\[cv]\s+\d)/)) {
      const c = /^\\c\s+(\d+)/.exec(piece)
      const v = /^\\v\s+(\d+)(\S*)\s?([\s\S]*)$/.exec(piece)
      if (c) {
        chapter = Number(c[1])
        inVerse = false
      } else if (v) {
        if (v[2] !== '') throw new Error(`Chapter ${chapter} has a verse numbered ${v[1]}${v[2]}`)
        out.push({ chapter, verse: Number(v[1]), raw: v[3] })
        inVerse = true
      } else if (inVerse) out[out.length - 1].raw += `\n${piece}`
    }
  }
  return out.map(({ raw, ...at }) => ({ ...at, ...plain(raw) }))
}
```

The three translations and their known differences, `data/lib/translations/sources.ts`

```ts
import type { VerseRef } from '../../../src/shared/pickerSelection'

export interface TranslationSource {
  id: string
  /** As it is called on the button and over its column. */
  short: string
  name: string
  /** Its place in the menu. */
  position: number
  copyright: string
  terms: string
  /** The folder of its USFM files in data/source/translations. */
  folder: string
  /** The verses of the KJV it does not have. */
  missing: string[]
  /** Verses it numbers differently: the KJV's number, then its own. */
  moved: [string, string][]
}

const NOT_IN_CRITICAL = [
  '40.17.21', '40.18.11', '40.23.14', '41.7.16', '41.9.44', '41.9.46', '41.11.26', '41.15.28',
  '42.17.36', '42.23.17', '43.5.4', '44.8.37', '44.15.34', '44.24.7', '44.28.29', '45.16.24',
]

/** The built-in translations, as downloaded from eBible.org on 2026-12-26. */
export const SOURCES: TranslationSource[] = [
  {
    id: 'asv',
    short: 'ASV',
    name: 'American Standard Version (1901)',
    position: 1,
    copyright: 'Public domain',
    terms: 'The American Standard Version of the Holy Bible is in the public domain. From eBible.org.',
    folder: 'eng-asv_usfm',
    missing: NOT_IN_CRITICAL,
    moved: [],
  },
  {
    id: 'web',
    short: 'World English',
    name: 'World English Bible Updated',
    position: 2,
    copyright: 'Public domain',
    terms: 'The World English Bible is in the public domain. "World English Bible" is a trademark of eBible.org. The text is unchanged.',
    folder: 'engwebp_usfm',
    missing: ['42.17.36', '44.8.37', '44.15.34', '44.24.7'],
    moved: [
      ['45.16.25', '45.14.24'],
      ['45.16.26', '45.14.25'],
      ['45.16.27', '45.14.26'],
    ],
  },
  {
    id: 'bsb',
    short: 'Berean',
    name: 'Berean Standard Bible',
    position: 3,
    copyright: 'Public domain',
    terms: 'The Berean Standard Bible is in the public domain. From eBible.org.',
    folder: 'engbsb_usfm',
    missing: NOT_IN_CRITICAL,
    moved: [],
  },
]

export const keyOf = (v: VerseRef) => `${v.bookId}.${v.chapter}.${v.verse}`
```

Lining up and writing, `data/lib/translations/buildTranslation.ts`

```ts
import Database from 'better-sqlite3'
import type { VerseRef } from '../../../src/shared/pickerSelection'
import type { UsfmVerse } from './usfm'
import { keyOf, type TranslationSource } from './sources'

export interface TranslationVerse extends UsfmVerse {
  /** Where the KJV has this verse. */
  at: VerseRef
}

export interface Lined {
  verses: TranslationVerse[]
  problems: string[]
}

/** Puts a translation's verses under the KJV's numbers. Anything but the known differences is a problem. */
export function lineUp(source: TranslationSource, books: Map<number, UsfmVerse[]>, kjv: VerseRef[]): Lined {
  const problems: string[] = []
  const own = new Map<string, UsfmVerse>()
  for (const [bookId, verses] of books) {
    for (const v of verses) {
      const key = keyOf({ bookId, ...v })
      if (own.has(key)) problems.push(`${source.short}: ${key} is there twice`)
      own.set(key, v)
      if (/[\\|]/.test(v.text)) problems.push(`${source.short}: ${key} has markup left in it: ${v.text}`)
    }
  }
  const moved = new Map(source.moved)
  const missing = new Set(source.missing)
  const used = new Set<string>()
  const verses: TranslationVerse[] = []
  for (const at of kjv) {
    const key = keyOf(at)
    const from = moved.get(key) ?? key
    const v = own.get(from)
    // The place it was moved from may be there with only a footnote.
    used.add(from).add(key)
    if (!v || v.text === '') {
      if (!missing.has(key)) problems.push(`${source.short}: ${key} is not there`)
      continue
    }
    if (missing.has(key)) problems.push(`${source.short}: ${key} is there, but is listed as missing`)
    verses.push({ ...v, at })
  }
  for (const key of own.keys()) if (!used.has(key)) problems.push(`${source.short}: ${key} is not in the KJV`)
  return { verses, problems }
}

/** Writes one translation to a file of its own. */
export function writeTranslation(source: TranslationSource, verses: TranslationVerse[], path: string): void {
  const db = new Database(path)
  try {
    db.exec(`
      CREATE TABLE about (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
      CREATE TABLE verses (
        book_id INTEGER NOT NULL, chapter INTEGER NOT NULL, verse INTEGER NOT NULL,
        text TEXT NOT NULL,
        red TEXT,
        own_chapter INTEGER, own_verse INTEGER,
        PRIMARY KEY (book_id, chapter, verse)
      ) WITHOUT ROWID;
    `)
    db.transaction(() => {
      const about = db.prepare('INSERT INTO about VALUES (?, ?)')
      const { id, short, name, position, copyright, terms } = source
      for (const [key, value] of Object.entries({ format: 1, id, short, name, position, copyright, terms })) about.run(key, String(value))
      const add = db.prepare('INSERT INTO verses VALUES (?, ?, ?, ?, ?, ?, ?)')
      for (const v of verses) {
        const same = v.chapter === v.at.chapter && v.verse === v.at.verse
        const red = v.redLetter.length > 0 ? JSON.stringify(v.redLetter.map(s => [s.start, s.end])) : null
        add.run(v.at.bookId, v.at.chapter, v.at.verse, v.text, red, same ? null : v.chapter, same ? null : v.verse)
      }
    })()
  } finally {
    db.close()
  }
}
```

`data/lib/translations/kjvVerses.ts`

```ts
import Database from 'better-sqlite3'
import type { VerseRef } from '../../../src/shared/pickerSelection'

/** Every verse of the KJV, in Bible order. */
export function kjvVerses(path: string): VerseRef[] {
  const db = new Database(path, { readonly: true, fileMustExist: true })
  try {
    return db.prepare('SELECT book_id AS bookId, chapter, verse FROM verses ORDER BY book_id, chapter, verse').all() as VerseRef[]
  } finally {
    db.close()
  }
}
```

The import, `data/import-translations.ts`

```ts
// Builds resources/translations/*.db from the USFM files in data/source/translations (see TRANSLATIONS-SOURCES.txt).
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { usfmBookId } from './lib/strongs/usfm'
import { lineUp, writeTranslation } from './lib/translations/buildTranslation'
import { kjvVerses } from './lib/translations/kjvVerses'
import { SOURCES } from './lib/translations/sources'
import { parseVerses, type UsfmVerse } from './lib/translations/usfm'

const FROM = join(process.cwd(), 'data', 'source', 'translations')
const TO = join(process.cwd(), 'resources', 'translations')
const fail = (lines: string[]) => {
  for (const l of lines.slice(0, 40)) console.error(l)
  process.exit(1)
}

const kjv = kjvVerses(join(process.cwd(), 'resources', 'bible.db'))
mkdirSync(TO, { recursive: true })
for (const source of SOURCES) {
  const dir = join(FROM, source.folder)
  if (!existsSync(dir)) fail([`Not found: ${dir}`])
  const books = new Map<number, UsfmVerse[]>()
  for (const file of readdirSync(dir).filter(f => f.endsWith('.usfm'))) {
    const book = usfmBookId(file)
    if (book !== null) books.set(book, parseVerses(readFileSync(join(dir, file), 'utf8')))
  }
  if (books.size !== 66) fail([`Expected 66 books in ${dir}, found ${books.size}`])
  const { verses, problems } = lineUp(source, books, kjv)
  if (problems.length > 0) fail(problems)
  const path = join(TO, `${source.id}.db`)
  // Written beside it first, so a failure leaves the old file as it was.
  rmSync(`${path}.new`, { force: true })
  writeTranslation(source, verses, `${path}.new`)
  renameSync(`${path}.new`, path)
  console.log(`${source.name}: ${verses.length} verses, ${verses.filter(v => v.redLetter.length > 0).length} with words of Jesus`)
}
```

- [ ] **Step 5: Reading the files in the app**, `src/main/translations.ts`

```ts
import Database from 'better-sqlite3'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { findMissing, findMoved, type MissingVerses, type TranslationInfo, type TranslationRow } from '../shared/compare'
import type { VerseRow } from '../shared/search'

/** The kind of file this version of the app can read. */
const FORMAT = '1'

interface Found extends TranslationInfo {
  path: string
  position: number
}

interface Row {
  b: number
  c: number
  v: number
  text: string
  red: string | null
  oc: number | null
  ov: number | null
}

function read<T>(path: string, use: (db: Database.Database) => T): T {
  const db = new Database(path, { readonly: true, fileMustExist: true })
  try {
    return use(db)
  } finally {
    db.close()
  }
}

const describe = (path: string): Found =>
  read(path, db => {
    const about = new Map(db.prepare('SELECT key, value FROM about').raw().all() as [string, string][])
    const get = (key: string) => {
      const value = about.get(key)
      if (!value) throw new Error(`it has no ${key}`)
      return value
    }
    if (get('format') !== FORMAT) throw new Error('it was made for another version')
    return { path, id: get('id'), short: get('short'), name: get('name'), copyright: get('copyright'), terms: get('terms'), position: Number(get('position')) }
  })

const verseRows = (path: string) =>
  read(path, db => db.prepare('SELECT book_id AS b, chapter AS c, verse AS v, text, red, own_chapter AS oc, own_verse AS ov FROM verses ORDER BY 1, 2, 3').all() as Row[])

/** The translations in a folder, each in a file of its own. It does not know which come with the app. */
export class Translations {
  private readonly found: Found[] = []
  private missingNow: MissingVerses | null = null

  constructor(dir: string) {
    let files: string[] = []
    try {
      files = readdirSync(dir).filter(f => f.endsWith('.db')).sort()
    } catch (e) {
      console.error('The translations could not be found:', (e as Error).message)
    }
    for (const file of files) {
      try {
        const next = describe(join(dir, file))
        if (!this.found.some(f => f.id === next.id)) this.found.push(next)
      } catch (e) {
        console.error(`The translation ${file} could not be read:`, (e as Error).message)
      }
    }
    this.found.sort((a, b) => a.position - b.position || a.short.localeCompare(b.short))
  }

  list(): TranslationInfo[] {
    return this.found.map(({ id, short, name, copyright, terms }) => ({ id, short, name, copyright, terms }))
  }

  rows(id: unknown): TranslationRow[] {
    const one = this.found.find(f => f.id === id)
    if (!one) throw new Error('There is no such translation')
    return verseRows(one.path).map(r => [r.b, r.c, r.v, r.text, r.red === null ? null : (JSON.parse(r.red) as [number, number][]), r.oc === null ? null : `${r.oc}:${r.ov}`])
  }

  /** Worked out once, when first asked for. */
  missing(kjv: VerseRow[]): MissingVerses {
    if (this.missingNow) return this.missingNow
    const all = this.found.map(f => ({ id: f.id, rows: verseRows(f.path) }))
    this.missingNow = {
      verses: findMissing(kjv, all.map(t => ({ id: t.id, keys: new Set(t.rows.map(r => `${r.b}.${r.c}.${r.v}`)) }))),
      moved: all.flatMap(t =>
        findMoved(
          t.id,
          t.rows.filter(r => r.oc !== null).map(r => ({ at: { bookId: r.b, chapter: r.c, verse: r.v }, own: { chapter: r.oc!, verse: r.ov! } })),
        ),
      ),
    }
    return this.missingNow
  }
}
```

- [ ] **Step 6: The check**, `data/lib/translations/checkTranslations.ts`

```ts
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { VerseRow } from '../../../src/shared/search'
import { Translations } from '../../../src/main/translations'
import { keyOf, SOURCES } from './sources'

/** What is wrong with the built translations, compared with the KJV and the differences known; [] when they are good. */
export function checkTranslations(dir: string, kjv: VerseRow[]): string[] {
  const problems: string[] = []
  for (const s of SOURCES) if (!existsSync(join(dir, `${s.id}.db`))) problems.push(`${s.id}.db is not there: run npm run import-translations`)
  if (problems.length > 0) return problems
  const translations = new Translations(dir)
  const ids = translations.list().map(t => t.id)
  if (ids.join() !== SOURCES.map(s => s.id).join()) problems.push(`The translations are ${ids.join(', ')}`)
  const all = kjv.map(([bookId, chapter, verse]) => keyOf({ bookId, chapter, verse }))
  for (const s of SOURCES.filter(x => ids.includes(x.id))) {
    const rows = translations.rows(s.id)
    const keys = new Set(rows.map(([bookId, chapter, verse]) => keyOf({ bookId, chapter, verse })))
    const missing = all.filter(k => !keys.has(k))
    if (missing.join() !== s.missing.join()) problems.push(`${s.short}: not there: ${missing.slice(0, 20).join(', ')}`)
    if (rows.length !== all.length - s.missing.length) problems.push(`${s.short}: ${rows.length} verses`)
    const moved = rows.filter(r => r[5] !== null).map(r => `${r[0]}.${r[1]}.${r[2]}>${r[0]}.${r[5]!.replace(':', '.')}`)
    if (moved.join() !== s.moved.map(m => m.join('>')).join()) problems.push(`${s.short}: numbered differently: ${moved.join(', ')}`)
    for (const [b, c, v, text, red] of rows) {
      const bad = text === '' || text !== text.trim() || /[\\|]| {2}| [.,;:!?]/.test(text) || (red ?? []).some(([a, z]) => a >= z || z > text.length)
      if (bad) problems.push(`${s.short}: ${b}.${c}.${v} is not clean: ${text}`)
    }
  }
  return problems
}
```

`scripts/check-translations.ts`

```ts
// Run before building an installer: the translations must be there, whole, and in step with the KJV.
import { join } from 'node:path'
import { checkTranslations } from '../data/lib/translations/checkTranslations'
import { BibleDb } from '../src/main/bibleDb'

const bible = BibleDb.open(join(process.cwd(), 'resources', 'bible.db'))
const problems = checkTranslations(join(process.cwd(), 'resources', 'translations'), bible.allVerses())
bible.close()
if (problems.length > 0) {
  for (const p of problems.slice(0, 40)) console.error(p)
  process.exit(1)
}
console.log('The translations are good.')
```

The scripts, and what goes with the installer:

```diff
--- a/package.json
+++ b/package.json
@@ -42,7 +42,9 @@
     "import-harmony": "esbuild data/import-harmony.ts --bundle --platform=node --format=cjs --external:better-sqlite3 --outfile=out/import-harmony.cjs && cross-env ELECTRON_RUN_AS_NODE=1 electron out/import-harmony.cjs",
     "check-harmony": "esbuild scripts/check-harmony.ts --bundle --platform=node --format=cjs --external:better-sqlite3 --outfile=out/check-harmony.cjs && cross-env ELECTRON_RUN_AS_NODE=1 electron out/check-harmony.cjs",
+    "import-translations": "esbuild data/import-translations.ts --bundle --platform=node --format=cjs --external:better-sqlite3 --outfile=out/import-translations.cjs && cross-env ELECTRON_RUN_AS_NODE=1 electron out/import-translations.cjs",
+    "check-translations": "esbuild scripts/check-translations.ts --bundle --platform=node --format=cjs --external:better-sqlite3 --outfile=out/check-translations.cjs && cross-env ELECTRON_RUN_AS_NODE=1 electron out/check-translations.cjs",
     "icons": "node scripts/make-icons.mjs",
     "postinstall": "electron-rebuild -f -w better-sqlite3",
-    "dist": "npm run check-release-notes && node scripts/check-maps.mjs && npm run check-audio && npm run check-crossrefs && npm run check-commentary && npm run check-dictionaries && npm run check-harmony && npm run check-videos && npm version patch --no-git-tag-version && npm run build && electron-builder --win"
+    "dist": "npm run check-release-notes && node scripts/check-maps.mjs && npm run check-audio && npm run check-crossrefs && npm run check-commentary && npm run check-dictionaries && npm run check-harmony && npm run check-translations && npm run check-videos && npm version patch --no-git-tag-version && npm run build && electron-builder --win"
   },
   "dependencies": {
@@ -152,4 +154,15 @@
       },
       {
+        "from": "TRANSLATIONS-SOURCES.txt",
+        "to": "TRANSLATIONS-SOURCES.txt"
+      },
+      {
+        "from": "resources/translations",
+        "to": "translations",
+        "filter": [
+          "*.db"
+        ]
+      },
+      {
         "from": "resources/maps",
         "to": "maps",
```

`TRANSLATIONS-SOURCES.txt`

```text
Other translations in Bible Display

These go beside the King James Version. All three come from eBible.org, downloaded on 2026-12-26, whose page for each says
that it is in the public domain:

  American Standard Version (1901)
    https://ebible.org/details.php?id=eng-asv

  World English Bible Updated
    https://ebible.org/details.php?id=engwebp
    "World English Bible" is a trademark of eBible.org.

  Berean Standard Bible
    https://ebible.org/details.php?id=engbsb

The words of the verses are unchanged. Footnotes, headings, cross-references, titles of Psalms and the Hebrew letters of
Psalm 119 are left out. Romans 16:25-27, which the World English Bible has as 14:24-26, is shown beside the King James
Version's 16:25-27 with its own numbers.
```

- [ ] **Step 7:** `npm run import-translations`. Expected: ASV 31086 verses, World English 31098 with 2059 having words of Jesus, Berean 31086. Then `npm run check-translations`: "The translations are good."
- [ ] **Step 8:** Run the test and `npm run typecheck`. Everything passes.
- [ ] **Step 9:** Commit, with the three `.db` files: `feat(compare translations): the ASV, World English and Berean texts`.

### Task 3: The study window and the display

**Files:** Create `useTranslations.ts`, `KeepPlace.tsx`, `ReadingVerse.tsx`, `CompareView.tsx`, `CompareMenu.tsx`, `MissingVersesDialog.tsx` and `compare.css` in `src/renderer/src/control/`, and `src/renderer/src/verse/CompareRows.tsx`; modify the bridge (`src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts`, `src/main/ipc.ts`, `src/main/index.ts`), `ReadingView.tsx`, `ReadingPane.tsx`, `ControlScreen.tsx`, `usePresenting.ts`, `PreviewPanel.tsx`, `TeacherView.tsx`, `followVerse.ts`, `VerseView.tsx`, `DisplayLayout.tsx`, `verse.css`, `DisplayScreen.tsx`; tests `tests/renderer/CompareStudy.test.tsx`, `tests/renderer/DisplayLayout.test.tsx`, `tests/helpers/fakeControlApi.ts`.

**Interfaces — Consumes:** everything Task 1 and 2 produce. **Produces:** `getTranslations()`, `getTranslation(id)`, `getMissingVerses()` on the control api; `useTranslations(prefs): { infos; open; forClass(shown) }`; `usePresenting(chosen, followState, forClass?)`; `DisplayLayout` and `PreviewPanel` prop `others?: OtherText[]`; `ReadingPane` props `translations?`, `compare?`.

- [ ] **Step 1: Write the failing tests.** `tests/renderer/CompareStudy.test.tsx`

```tsx
// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import type { ComparePrefs, TranslationInfo, TranslationRow } from '../../src/shared/compare'
import { DEFAULT_STUDY_PREFS, type StudyPrefs } from '../../src/shared/studyPrefs'
import { NOTHING_SHOWN, type Shown } from '../../src/shared/presenting'
import type { DisplayState } from '../../src/shared/types'
import { usePresenting } from '../../src/renderer/src/control/usePresenting'
import { fakeControlApi, fakeGroups } from '../helpers/fakeControlApi'
import { renderHook, settle } from '../helpers/renderHook'
import { all, button, click, clickWord, closeStudyWindow, find, marked, openStudyWindow, passages, press, show, title } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
afterEach(() => {
  closeStudyWindow()
  vi.restoreAllMocks()
})

const info = (id: string, short: string, name: string): TranslationInfo => ({ id, short, name, copyright: 'Public domain', terms: 'Free.' })
const INFOS = [info('asv', 'ASV', 'American Standard'), info('web', 'World English', 'World English Bible'), info('bsb', 'Berean', 'Berean Standard Bible')]
/** Every chapter 1 to 3 of Genesis and John has 40 verses; verse 5 is not there, and verse 6 has another number. */
const ROWS = (id: string): TranslationRow[] =>
  [1, 43].flatMap(b => [1, 2, 3].flatMap(c => Array.from({ length: 40 }, (_, i): TranslationRow => [b, c, i + 1, `${id} ${b}.${c}.${i + 1}`, i === 0 ? [[0, 3]] : null, i === 5 ? '9:9' : null]).filter(r => r[2] !== 5)))

type Api = Awaited<ReturnType<typeof openStudyWindow>>
const sent = (api: Api) => (api.present.mock.lastCall as unknown as [DisplayState] | undefined)?.[0]
const columns = () => all('.compare__names h3').map(h => h.textContent)
const column = (name: string) => find(`.compare__column[aria-label="${name}"]`)!
const cells = (name: string) => [...column(name).children].map(c => c.textContent!.trim())
const compareButton = () => find('.compare-menu__button')!
const box = (label: string) => all('.compare-menu__popup label').find(l => l.textContent!.trim() === label)!.querySelector('input')!

async function open(compare: Partial<ComparePrefs> = {}, prefs: Partial<StudyPrefs> = {}, overrides: Partial<ControlApi> = {}) {
  return openStudyWindow({
    getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, ...prefs, compare: { ids: [], classSees: true, ...compare } }),
    getTranslations: async () => INFOS,
    getTranslation: vi.fn(async (id: string) => ROWS(id)),
    ...overrides,
  })
}
const tick = async (label: string) => {
  if (!find('.compare-menu__popup')) await click(compareButton())
  await click(box(label))
  await settle()
}

describe('the Compare button', () => {
  it('puts the ticked translations beside the text in a fixed order, and remembers them', async () => {
    const api = await open()
    expect(find('.compare')).toBeNull()
    expect(compareButton().textContent).toBe('Compare ▾')
    await tick('Berean Standard Bible')
    await tick('American Standard')
    expect(columns()).toEqual(['KJV', 'ASV', 'Berean'])
    expect(compareButton().textContent).toBe('Compare: ASV, Berean ▾')
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ compare: { ids: ['bsb', 'asv'], classSees: true } }))
    await tick('Berean Standard Bible')
    await tick('American Standard')
    expect(find('.compare')).toBeNull()
    expect(all('.reading__verse').length).toBe(40)
  })

  it('opens with the ticks of last time, and leaves out one that is gone', async () => {
    await open({ ids: ['niv', 'web'] })
    expect(columns()).toEqual(['KJV', 'World English'])
  })

  it('is not there without other translations', async () => {
    await open({}, {}, { getTranslations: async () => [] })
    expect(find('.compare-menu')).toBeNull()
  })

  it('closes its menu with Esc, which does nothing else, or with a click elsewhere', async () => {
    await open()
    await show('jn 3:16')
    await click(compareButton())
    await press('Escape')
    expect(find('.compare-menu__popup')).toBeNull()
    expect(passages()).toEqual(['John 3:16'])
    await click(compareButton())
    await settle(() => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })))
    expect(find('.compare-menu__popup')).toBeNull()
  })
})

describe('the columns in the study window', () => {
  it('have a row for each verse, with its own number, and say what is not there', async () => {
    await open({ ids: ['web'] })
    expect(cells('KJV')).toHaveLength(40)
    const web = cells('World English')
    expect(web).toHaveLength(40)
    expect(web.slice(3, 6)).toEqual(['4web 1.1.4', 'Not in this translation', '9:9web 1.1.6'])
    // Partners are in the same row, whatever is missing.
    const rows = (name: string) => [...column(name).children].map(c => (c as HTMLElement).style.gridRow)
    expect(rows('World English')).toEqual(rows('KJV'))
    expect(new Set(rows('KJV')).size).toBe(40)
    expect(column('World English').querySelector('.reading__red')!.textContent).toBe('web')
  })

  it('keep the KJV working, and a number in another column selects the verse', async () => {
    const api = await open({ ids: ['web'] })
    await clickWord('1.1.3')
    expect(api.getStrongsEntry).toHaveBeenCalledWith('G2316')
    await click(column('World English').children[7].querySelector('button'))
    expect(passages()).toEqual(['Genesis 1:8'])
    expect(marked()).toEqual(['1.1.8'])
    expect(column('World English').querySelectorAll('.is-selected')).toHaveLength(1)
  })

  it('work for selected verses too, each passage under its name', async () => {
    await open({ ids: ['asv'] }, { view: 'selected' })
    await show('jn 3:16; gen 1:1-2')
    expect(all('.compare .reading__heading').map(h => h.textContent)).toEqual(['John 3:16', 'Genesis 1:1-2'])
    expect(all('.compare__column--other .reading__text').map(t => t.textContent)).toEqual(['asv 43.3.16', 'asv 1.1.1', 'asv 1.1.2'])
  })

  it('say so when a translation cannot be read, and ticking it again tries again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const getTranslation = vi.fn(async (id: string) => ROWS(id)).mockRejectedValueOnce(new Error('damaged'))
    const api = await open({ ids: ['asv'] }, {}, { getTranslation })
    expect(cells('ASV')).toEqual(['This translation could not be opened.'])
    expect(cells('KJV')).toHaveLength(40)
    // The class sees the KJV as it is.
    await show('jn 3:16')
    await click(button('Present ▶'))
    expect(sent(api)!.others).toBeUndefined()
    await tick('American Standard')
    await tick('American Standard')
    expect(cells('ASV')).toHaveLength(40)
  })

  it('take the last ticks when an earlier one is slower to load', async () => {
    let finish = () => {}
    const slow = new Promise<TranslationRow[]>(done => (finish = () => done(ROWS('asv'))))
    await open({}, {}, { getTranslation: async id => (id === 'asv' ? slow : ROWS(id)) })
    await tick('American Standard')
    expect(find('.compare')).toBeNull()
    await tick('American Standard')
    await tick('Berean Standard Bible')
    expect(columns()).toEqual(['KJV', 'Berean'])
    await settle(() => finish())
    expect(columns()).toEqual(['KJV', 'Berean'])
  })
})

describe('what the class sees', () => {
  const names = (api: Api) => sent(api)!.others?.map(o => o.short)

  it('is the same columns, at once with Follow on', async () => {
    const api = await open({ ids: ['web'] })
    await show('jn 3:5-6')
    await click(button('Present ▶'))
    expect(names(api)).toEqual(['World English'])
    expect(sent(api)!.others![0].verses).toEqual({ '43.3.6': { text: 'web 43.3.6', redLetter: [], own: '9:9' } })
    await tick('American Standard')
    expect(names(api)).toEqual(['ASV', 'World English'])
    await tick('The class sees them too')
    expect(names(api)).toBeUndefined()
    expect(sent(api)!.groups[0].label).toBe('John 3:5-6')
    expect(columns()).toEqual(['KJV', 'ASV', 'World English'])
  })

  it('waits to be sent with Follow off', async () => {
    const api = await open({}, { follow: false })
    await show('jn 3:16')
    await click(button('Present ▶'))
    const before = api.present.mock.calls.length
    await tick('American Standard')
    expect(api.present.mock.calls.length).toBe(before)
    await press('Enter', { ctrlKey: true })
    expect(names(api)).toEqual(['ASV'])
  })

  it('stays as it was while a translation loads', async () => {
    let finish = () => {}
    const slow = new Promise<TranslationRow[]>(done => (finish = () => done(ROWS('asv'))))
    const api = await open({}, {}, { getTranslation: () => slow })
    await show('jn 3:16')
    await click(button('Present ▶'))
    const before = api.present.mock.calls.length
    await tick('American Standard')
    expect(api.present.mock.calls.length).toBe(before)
    await settle(() => finish())
    expect(names(api)).toEqual(['ASV'])
  })

  it('has the columns with lesson steps', async () => {
    const kept = { lesson: { title: 'L', opening: '', steps: [{ kind: 'passage' as const, text: 'John 3:16', note: '' }] }, path: null, dirty: false }
    const api = await open({ ids: ['asv'] }, { follow: false }, { getLesson: async () => kept as never })
    await click(button('Present ▶'))
    ;(document.activeElement as HTMLElement | null)?.blur()
    await press('n')
    await settle()
    expect(sent(api)!.groups.map(g => g.label)).toEqual(['John 3:16'])
    expect(names(api)).toEqual(['ASV'])
  })

  it('does not change for the harmony', async () => {
    const api = await open({ ids: ['asv'] }, { harmony: '72', front: 'harmony' })
    await click(button('Present ▶'))
    expect(sent(api)!.columns!.accounts).toHaveLength(4)
    expect(names(api)).toBeUndefined()
  })

  it('keeps the chapter being read when the ticks change, and practice has no columns', async () => {
    const api = fakeControlApi()
    const passage = (label: string, bookId: number): Shown => {
      const ref = { label, bookId, startChapter: 1, startVerse: 1, endChapter: 1, endVerse: 2, whole: false, inputStart: 0, inputEnd: 0 }
      return { ...NOTHING_SHOWN, passages: [ref], groups: fakeGroups([ref]) }
    }
    const chosen = passage('chosen', 1)
    const plain = (s: Shown): Shown => ({ ...s, others: undefined })
    const compared = (s: Shown): Shown => ({ ...s, others: [{ id: 'asv', short: 'ASV', verses: {} }] })
    const follow = { follow: true, setFollow: () => {} }
    let change = (_: typeof plain) => {}
    const hook = renderHook(() => {
      const [forClass, setForClass] = useState(() => plain)
      change = next => setForClass(() => next)
      return usePresenting(chosen, follow, forClass)
    })
    await settle(() => hook.current.start())
    await settle(() => hook.current.showReading(passage('read', 43)))
    await settle(() => change(compared))
    expect(sent(api)!.groups[0].label).toBe('read')
    expect(names(api)).toEqual(['ASV'])
    await settle(() => hook.current.practice({ ...passage('by heart', 43), hidden: [] }))
    expect(names(api)).toBeUndefined()
    await settle(() => hook.current.finishPractice())
    expect(sent(api)!.groups[0].label).toBe('read')
    expect(names(api)).toEqual(['ASV'])
    hook.unmount()
  })
})

describe('the list of verses not in a translation', () => {
  const MISSING = {
    verses: [
      { bookId: 43, chapter: 2, verse: 5, text: 'first', notIn: ['asv', 'bsb'] },
      { bookId: 43, chapter: 3, verse: 5, text: 'second', notIn: ['asv', 'web', 'bsb'] },
    ],
    moved: [{ id: 'web', kjv: 'Romans 16:25-27', own: 'Romans 14:24-26' }],
  }
  const items = () => all('.missing-verses__list li').map(l => l.textContent)
  const openList = async () => {
    await click(compareButton())
    await click(button('Verses not in a translation…'))
    await settle()
  }

  it('shows all of them or one translation’s, copies them, and opens one', async () => {
    const writeText = vi.fn(async (_: string) => {})
    Object.assign(navigator, { clipboard: { writeText } })
    await open({}, { view: 'selected' }, { getMissingVerses: async () => MISSING })
    await openList()
    expect(items()).toEqual(['John 2:5 not in ASV and Bereanfirst', 'John 3:5 not in ASV, World English and Bereansecond'])
    expect(find('.missing-verses')!.textContent).toContain('World English has Romans 16:25-27 at Romans 14:24-26.')
    const select = find<HTMLSelectElement>('.missing-verses select')!
    await settle(() => {
      select.value = 'web'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(items()).toHaveLength(1)
    await click(button('Copy list'))
    expect(writeText.mock.lastCall![0]).toContain('John 3:5 (not in ASV, World English and Berean)\nsecond')
    await click(button('John 3:5'))
    expect(find('.missing-verses')).toBeNull()
    expect(title()).toBe('John 3')
  })

  it('closes with Esc, which does nothing else', async () => {
    await open({}, {}, { getMissingVerses: async () => MISSING })
    await show('jn 3:16')
    await openList()
    await press('Escape')
    expect(find('.missing-verses')).toBeNull()
    expect(passages()).toEqual(['John 3:16'])
  })
})
```

The fake api, and the display:

```diff
--- a/tests/helpers/fakeControlApi.ts
+++ b/tests/helpers/fakeControlApi.ts
@@ -3,4 +3,5 @@
 import { DEFAULT_AUDIO_PREFS, type AudioState, type ChapterAudio } from '../../src/shared/audio'
 import { BOOKS } from '../../src/shared/books'
+import type { MissingVerses, TranslationInfo, TranslationRow } from '../../src/shared/compare'
 import type { CommentaryNote } from '../../src/shared/commentary'
 import type { CrossRef } from '../../src/shared/crossRefs'
@@ -109,4 +110,7 @@
     stopVerseFinder: vi.fn(async () => {}),
     loadGroups: vi.fn(async (groups: RefGroup[]) => fakeGroups(groups)),
+    getTranslations: vi.fn(async (): Promise<TranslationInfo[]> => []),
+    getTranslation: vi.fn(async (_: string): Promise<TranslationRow[]> => []),
+    getMissingVerses: vi.fn(async (): Promise<MissingVerses> => ({ verses: [], moved: [] })),
     getStyles: vi.fn(async () => DEFAULT_STYLES),
     setStyles: vi.fn(async () => {}),
```

```diff
--- a/tests/renderer/DisplayLayout.test.tsx
+++ b/tests/renderer/DisplayLayout.test.tsx
@@ -39,4 +39,28 @@
   })
 
+  it('puts other translations beside the verses, marks the verse being read in all of them, and keeps the band', () => {
+    const verse = (n: number) => ({ bookId: 45, chapter: 16, verse: n, text: `kjv ${n}`, redLetter: [], highlights: [] })
+    const groups = [{ label: 'Romans 16:24-25', verses: [verse(24), verse(25)] }]
+    const other = (id: string) => ({ id, short: id.toUpperCase(), verses: { '45.16.25': { text: `${id} 25`, redLetter: [], own: '14:24' } } })
+    const draw = (ids: string[], more: { reading?: string; hidden?: string[]; strongs?: DisplayStrongs } = {}) =>
+      renderToStaticMarkup(
+        <DisplayLayout groups={groups} styles={DEFAULT_STYLES} blank={false} strongs={null} map={null} others={ids.map(other)} {...more} />,
+      )
+    const out = draw(['web'], { reading: '45.16.24', strongs: STRONGS })
+    expect(out.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).toContain('Romans 16:24-25 KJV WEB 24 kjv 24 Not in this translation 25 kjv 25 14:24 web 25')
+    expect(out).toContain('verse-view--reading')
+    expect(out.match(/is-reading/g)).toHaveLength(2)
+    expect(out).toContain('strongs-band')
+    // Words are marked in the KJV only.
+    expect(out.match(/data-verse-key/g)).toHaveLength(2)
+    const size = (html: string) => Number(/verse-body[^>]*?font-size:([\d.]+)px/.exec(html)![1])
+    const alone = Number(/verse-body[^>]*?font-size:([\d.]+)px/.exec(render())![1])
+    expect(size(out)).toBe(alone)
+    expect(size(draw(['asv', 'web']))).toBeLessThan(alone)
+    expect(size(draw(['asv', 'web', 'bsb']))).toBeLessThan(size(draw(['asv', 'web'])))
+    // Practicing by heart shows only the verses.
+    expect(draw(['web'], { hidden: [] })).not.toContain('compare-rows')
+  })
+
   it('shows only the verses when there is no Strong\u2019s entry', () => {
     const out = render()
```

- [ ] **Step 2:** Run both. Expected: they fail, there is no Compare button and no `compare-rows`.
- [ ] **Step 3: The bridge**

```diff
--- a/src/shared/ipc.ts
+++ b/src/shared/ipc.ts
@@ -39,4 +39,7 @@
   stopVerseFinder: 'audio:finder-stop',
   loadGroups: 'bible:load-groups',
+  getTranslations: 'translations:list',
+  getTranslation: 'translations:get',
+  getMissingVerses: 'translations:missing',
   getStyles: 'styles:get',
   setStyles: 'styles:set',
```

```diff
--- a/src/shared/api.ts
+++ b/src/shared/api.ts
@@ -1,4 +1,5 @@
 import type { AudioPrefs, AudioSource, AudioState, ChapterAudio, DownloadState, FinderState } from './audio'
 import type { ChapterRef } from './chapters'
+import type { MissingVerses, TranslationInfo, TranslationRow } from './compare'
 import type { CommentaryNote, CommentaryWork } from './commentary'
 import type { ArticleText, DictionaryRow, DictionaryWork } from './dictionary'
@@ -99,4 +100,10 @@
   stopVerseFinder(): Promise<void>
   loadGroups(groups: RefGroup[]): Promise<DisplayGroup[]>
+  /** The translations that can go beside the KJV, in order. */
+  getTranslations(): Promise<TranslationInfo[]>
+  /** Every verse of one of them. Fails if its file cannot be read. */
+  getTranslation(id: string): Promise<TranslationRow[]>
+  /** The verses of the KJV that a translation does not have, and those numbered differently there. */
+  getMissingVerses(): Promise<MissingVerses>
   getStyles(): Promise<Styles>
   setStyles(styles: Styles): Promise<void>
```

```diff
--- a/src/preload/index.ts
+++ b/src/preload/index.ts
@@ -51,4 +51,7 @@
     stopVerseFinder: () => ipcRenderer.invoke(IPC.stopVerseFinder),
     loadGroups: groups => ipcRenderer.invoke(IPC.loadGroups, groups),
+    getTranslations: () => ipcRenderer.invoke(IPC.getTranslations),
+    getTranslation: id => ipcRenderer.invoke(IPC.getTranslation, id),
+    getMissingVerses: () => ipcRenderer.invoke(IPC.getMissingVerses),
     getStyles: () => ipcRenderer.invoke(IPC.getStyles),
     setStyles: styles => ipcRenderer.invoke(IPC.setStyles, styles),
```

```diff
--- a/src/main/ipc.ts
+++ b/src/main/ipc.ts
@@ -42,8 +42,10 @@
 import { normalizeCards } from '../shared/memory'
 import { exportCards } from './memoryExport/exportCards'
+import type { Translations } from './translations'
 import type { UserDb } from './userDb'
 
 export interface MainContext {
   bible: BibleDb
+  translations: Translations
   user: UserDb
   exports: ExportJobs
@@ -216,4 +218,7 @@
   })
   ipcMain.handle(IPC.loadGroups, (_e, groups: RefGroup[]) => loadGroups(ctx.bible, ctx.user, groups))
+  ipcMain.handle(IPC.getTranslations, () => ctx.translations.list())
+  ipcMain.handle(IPC.getTranslation, (_e, id: unknown) => ctx.translations.rows(id))
+  ipcMain.handle(IPC.getMissingVerses, () => ctx.translations.missing(ctx.bible.allVerses()))
   ipcMain.handle(IPC.getStyles, () => ctx.user.getStyles())
   ipcMain.handle(IPC.setStyles, (_e, styles: Styles) => {
```

```diff
--- a/src/main/index.ts
+++ b/src/main/index.ts
@@ -32,4 +32,5 @@
 import { Popouts } from './popouts'
 import { attachTextMenu } from './textMenu'
+import { Translations } from './translations'
 import { createControlWindow, createDisplayWindow, iconPath, lockNavigation } from './windows'
 
@@ -47,4 +48,8 @@
 }
 
+function translationsDir(): string {
+  return app.isPackaged ? join(process.resourcesPath, 'translations') : join(app.getAppPath(), 'resources', 'translations')
+}
+
 function mapsDir(): string {
   return app.isPackaged ? join(process.resourcesPath, 'maps') : join(app.getAppPath(), 'resources', 'maps')
@@ -274,4 +279,5 @@
     registerIpc({
       bible,
+      translations: new Translations(translationsDir()),
       user,
       exports,
```

- [ ] **Step 4: Loading the ticked translations**, `src/renderer/src/control/useTranslations.ts`

```ts
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { besides, toTranslation, type ComparePrefs, type LoadedTranslation, type TranslationInfo } from '../../../shared/compare'
import type { Shown } from '../../../shared/presenting'

export interface TranslationsControl {
  /** All there are, for the menu. */
  infos: TranslationInfo[]
  /** The ticked ones, once every one of them has loaded; until then those shown before. */
  open: LoadedTranslation[]
  /** Puts the translations the class sees beside verses, or takes them away. */
  forClass(shown: Shown): Shown
}

/** The translations beside the KJV. Each is loaded whole when first ticked, so after that nothing has to wait. */
export function useTranslations(prefs: ComparePrefs): TranslationsControl {
  const [infos, setInfos] = useState<TranslationInfo[]>([])
  const [open, setOpen] = useState<LoadedTranslation[]>([])
  const loaded = useRef(new Map<string, LoadedTranslation>())
  const asked = useRef(0)

  useEffect(() => {
    window.bible.control.getTranslations().then(setInfos, e => console.error('The translations could not be listed:', e))
  }, [])

  const wanted = infos.filter(i => prefs.ids.includes(i.id))
  const wantedKey = wanted.map(i => i.id).join('|')
  useEffect(() => {
    const mine = ++asked.current
    const have = wanted.map(i => loaded.current.get(i.id))
    if (have.every(t => t !== undefined)) {
      setOpen(have as LoadedTranslation[])
      return
    }
    const load = async (info: TranslationInfo): Promise<LoadedTranslation> => {
      const before = loaded.current.get(info.id)
      if (before) return before
      try {
        const now = toTranslation(info, await window.bible.control.getTranslation(info.id))
        loaded.current.set(info.id, now)
        return now
      } catch (e) {
        // Not kept, so ticking it again tries again.
        console.error(`${info.name} could not be read:`, e)
        return { id: info.id, short: info.short, verses: null }
      }
    }
    void Promise.all(wanted.map(load)).then(all => mine === asked.current && setOpen(all))
  }, [wantedKey])

  const { classSees } = prefs
  const forClass = useCallback(
    ({ others: _, ...shown }: Shown): Shown => {
      if (!classSees || shown.map || shown.columns || shown.passages.length === 0) return shown
      const others = besides(open, shown.groups)
      return others.length > 0 ? { ...shown, others } : shown
    },
    [open, classSees],
  )
  return useMemo(() => ({ infos, open, forClass }), [infos, open, forClass])
}
```

- [ ] **Step 5: Sending them with whatever is sent**

```diff
--- a/src/renderer/src/control/usePresenting.ts
+++ b/src/renderer/src/control/usePresenting.ts
@@ -1,3 +1,3 @@
-import { useCallback, useEffect, useRef, useState } from 'react'
+import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
 import { NOTHING_SHOWN, textKey, toDisplayState, wouldChange, type Shown } from '../../../shared/presenting'
 
@@ -39,9 +39,15 @@
 }
 
+const asItIs = (shown: Shown) => shown
+
 /**
  * The only code that tells the display what to show. It keeps its own snapshot, so changes to the
- * selection (`next`) stay private until they are sent, or Follow is on.
+ * selection (`next`) stay private until they are sent, or Follow is on. `forClass` puts the translations
+ * the class sees beside whatever is sent.
  */
-export function usePresenting(next: Shown, followState: FollowState): Presenting {
+export function usePresenting(chosen: Shown, followState: FollowState, forClass: (shown: Shown) => Shown = asItIs): Presenting {
+  const next = useMemo(() => forClass(chosen), [chosen, forClass])
+  const forClassRef = useRef(forClass)
+  forClassRef.current = forClass
   const [presenting, setPresenting] = useState(false)
   const { follow, setFollow } = followState
@@ -93,7 +99,7 @@
       if (!followRef.current || !live.current.presenting || held.current) return
       lastFollow.current = Date.now()
-      // Only a Strong's entry is new: it joins the chapter being read.
+      // Only a Strong's entry or the translations are new: they join the chapter being read.
       if (under.current !== null && under.current === textKey(nextRef.current)) {
-        put({ ...live.current.shown, strongs: nextRef.current.strongs }, live.current.blank)
+        put(forClassRef.current({ ...live.current.shown, strongs: nextRef.current.strongs }), live.current.blank)
         return
       }
@@ -104,5 +110,5 @@
     if (wait > 0) followTimer.current = setTimeout(go, wait)
     else go()
-  }, [follow, next.groups, next.strongs, next.map, next.columns])
+  }, [follow, next.groups, next.strongs, next.map, next.columns, forClass])
   useEffect(
     () => () => {
@@ -144,10 +150,10 @@
       if (held.current) return
       under.current = null
-      if (live.current.presenting) put(shown, live.current.blank)
+      if (live.current.presenting) put(forClass(shown), live.current.blank)
     },
     showReading: shown => {
       if (!live.current.presenting || held.current) return
       under.current = textKey(nextRef.current)
-      put(shown, live.current.blank)
+      put(forClass(shown), live.current.blank)
     },
     markReading: verse => {
```

- [ ] **Step 6: One verse, now shared by both views**, `src/renderer/src/control/ReadingVerse.tsx`

```tsx
import type { CSSProperties } from 'react'
import { plural } from '../../../shared/parser'
import type { ClickMods, VerseRef } from '../../../shared/pickerSelection'
import { buildMarkedSegments, type MarkedSegment } from '../../../shared/segments'
import type { Theme } from '../../../shared/studyPrefs'
import { highlightTint } from '../../../shared/theme'
import type { VerseData } from '../../../shared/types'

interface Props {
  v: VerseData
  /** Its number as shown, or null for none. */
  number: string | null
  theme: Theme
  selected: boolean
  playing: boolean
  /** How many notes start here; with any there is a ✎. */
  notes?: number
  onNote?(verse: VerseRef): void
  onVerseNumber(verse: VerseRef, mods: ClickMods): void
  /** From another translation: only to read and copy, so words are not looked up or highlighted in it. */
  other?: boolean
  style?: CSSProperties
}

function segmentStyle(seg: MarkedSegment, theme: Theme): CSSProperties | undefined {
  if (seg.color === undefined) return undefined
  const tint = highlightTint(seg.color, theme)
  return { background: tint.background, outline: tint.outline ? '1px solid var(--muted)' : undefined }
}

const refOf = (v: VerseData): VerseRef => ({ bookId: v.bookId, chapter: v.chapter, verse: v.verse })

/** One verse in the study window. */
export function ReadingVerse({ v, number, theme, selected, playing, notes = 0, onNote, onVerseNumber, other = false, style }: Props) {
  const verseKey = `${v.bookId}.${v.chapter}.${v.verse}`
  return (
    <span className={`reading__verse${selected ? ' is-selected' : ''}${playing ? ' is-playing' : ''}`} style={style}>
      {number !== null && (
        <button
          type="button"
          className="reading__number"
          title="Select this verse"
          data-number={other ? undefined : verseKey}
          // Shift+click must not stretch the browser's own text selection.
          onMouseDown={e => e.shiftKey && e.preventDefault()}
          onClick={e => onVerseNumber(refOf(v), { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey })}
        >
          {number}
        </button>
      )}
      {notes > 0 && (
        <button
          type="button"
          className="reading__note"
          title={plural(notes, 'note')}
          aria-label={`${plural(notes, 'note')} on verse ${v.verse}`}
          onClick={() => onNote?.(refOf(v))}
        />
      )}
      <span className="reading__text" data-verse-key={other ? undefined : verseKey}>
        {buildMarkedSegments(v.text, v.redLetter, v.highlights).map(seg => (
          <span
            key={seg.start}
            data-offset={seg.start}
            className={seg.jesus ? 'reading__red' : undefined}
            style={segmentStyle(seg, theme)}
          >
            {seg.text}
          </span>
        ))}
      </span>{' '}
    </span>
  )
}
```

```diff
--- a/src/renderer/src/control/ReadingView.tsx
+++ b/src/renderer/src/control/ReadingView.tsx
@@ -1,13 +1,10 @@
-import type { CSSProperties, MouseEvent } from 'react'
-import { plural } from '../../../shared/parser'
 import { isSelected, type ClickMods, type Passage, type VerseRef } from '../../../shared/pickerSelection'
-import { buildMarkedSegments, type MarkedSegment } from '../../../shared/segments'
 import type { ReadingText, Theme } from '../../../shared/studyPrefs'
 import { fontStack } from '../../../shared/styles'
-import { highlightTint } from '../../../shared/theme'
 import type { DisplayGroup, VerseData } from '../../../shared/types'
+import { ReadingVerse } from './ReadingVerse'
 import './reading.css'
 
-interface Props {
+export interface ReadingViewProps {
   groups: DisplayGroup[]
   text: ReadingText
@@ -24,17 +21,10 @@
 }
 
-function segmentStyle(seg: MarkedSegment, theme: Theme): CSSProperties | undefined {
-  if (seg.color === undefined) return undefined
-  const tint = highlightTint(seg.color, theme)
-  return { background: tint.background, outline: tint.outline ? '1px solid var(--muted)' : undefined }
-}
-
-const refOf = (v: VerseData): VerseRef => ({ bookId: v.bookId, chapter: v.chapter, verse: v.verse })
+/** A verse's number, with its chapter where a passage goes into another one. */
+export const numberOf = (verses: VerseData[], i: number) =>
+  i > 0 && verses[i].chapter !== verses[i - 1].chapter ? `${verses[i].chapter}:${verses[i].verse}` : `${verses[i].verse}`
 
 /** Bible text in the study window. Uses the same data attributes as VerseView, so word lookup works on it. */
-export function ReadingView({ groups, text, theme, marked, headings, playing = null, onVerseNumber, notes, onNote }: Props) {
-  const clickNumber = (v: VerseData, e: MouseEvent) =>
-    onVerseNumber(refOf(v), { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey })
-
+export function ReadingView({ groups, text, theme, marked, headings, playing = null, onVerseNumber, notes, onNote }: ReadingViewProps) {
   return (
     <div className="reading" style={{ fontFamily: fontStack(text.font), fontSize: text.size }}>
@@ -44,46 +34,17 @@
           <div className={`reading__body reading__body--${text.layout}`}>
             {g.verses.map((v, i) => {
-              const showChapter = i > 0 && v.chapter !== g.verses[i - 1].chapter
               const verseKey = `${v.bookId}.${v.chapter}.${v.verse}`
               return (
-                <span
+                <ReadingVerse
                   key={`${v.chapter}:${v.verse}`}
-                  className={`reading__verse${isSelected(marked, refOf(v)) ? ' is-selected' : ''}${verseKey === playing ? ' is-playing' : ''}`}
-                >
-                  {text.numbers && (
-                    <button
-                      type="button"
-                      className="reading__number"
-                      title="Select this verse"
-                      data-number={verseKey}
-                      // Shift+click must not stretch the browser's own text selection.
-                      onMouseDown={e => e.shiftKey && e.preventDefault()}
-                      onClick={e => clickNumber(v, e)}
-                    >
-                      {showChapter ? `${v.chapter}:${v.verse}` : v.verse}
-                    </button>
-                  )}
-                  {notes?.has(verseKey) && (
-                    <button
-                      type="button"
-                      className="reading__note"
-                      title={plural(notes.get(verseKey)!, 'note')}
-                      aria-label={`${plural(notes.get(verseKey)!, 'note')} on verse ${v.verse}`}
-                      onClick={() => onNote?.(refOf(v))}
-                    />
-                  )}
-                  <span className="reading__text" data-verse-key={verseKey}>
-                    {buildMarkedSegments(v.text, v.redLetter, v.highlights).map(seg => (
-                      <span
-                        key={seg.start}
-                        data-offset={seg.start}
-                        className={seg.jesus ? 'reading__red' : undefined}
-                        style={segmentStyle(seg, theme)}
-                      >
-                        {seg.text}
-                      </span>
-                    ))}
-                  </span>{' '}
-                </span>
+                  v={v}
+                  number={text.numbers ? numberOf(g.verses, i) : null}
+                  theme={theme}
+                  selected={isSelected(marked, v)}
+                  playing={verseKey === playing}
+                  notes={notes?.get(verseKey)}
+                  onNote={onNote}
+                  onVerseNumber={onVerseNumber}
+                />
               )
             })}
```

- [ ] **Step 7: Keeping the place**

```diff
--- a/src/renderer/src/control/followVerse.ts
+++ b/src/renderer/src/control/followVerse.ts
@@ -1,18 +1,19 @@
 const GAP = 0.2
 
-const find = (pane: HTMLElement, key: string) =>
+/** The verse with this key ("43.3.16") in a pane. */
+export const findVerse = (pane: HTMLElement, key: string) =>
   pane.querySelector(`[data-verse-key="${key}"]`)?.closest('.reading__verse, .verse') ?? null
 
-/** On the display, the height of the heading that stays at the top and covers what is under it. */
-const covered = (verse: Element | null) =>
-  verse?.closest('.verse-group')?.querySelector('.verse-heading')?.getBoundingClientRect().height ?? 0
+/** The height of the heading that stays at the top and covers what is under it: the passage's on the display, the translations' names in the study window. */
+export const coveredAt = (verse: Element | null) =>
+  (verse?.closest('.verse-group')?.querySelector('.verse-heading') ?? verse?.closest('.compare')?.querySelector('.compare__names'))?.getBoundingClientRect().height ?? 0
 
 /** Some of the verse shows in the pane. A pane hidden behind a map counts as showing it: the user has not scrolled away. */
 export function verseInView(pane: HTMLElement, key: string): boolean {
   if (pane.clientHeight === 0) return true
-  const el = find(pane, key)
+  const el = findVerse(pane, key)
   const verse = el?.getBoundingClientRect()
   const box = pane.getBoundingClientRect()
-  return !!verse && verse.bottom > box.top + covered(el) && verse.top < box.bottom
+  return !!verse && verse.bottom > box.top + coveredAt(el) && verse.top < box.bottom
 }
 
@@ -20,9 +21,9 @@
  * `ahead` is how much of the pane's height to keep free below the verse. */
 export function goToVerse(pane: HTMLElement, key: string, ahead = 0): void {
-  const el = find(pane, key)
+  const el = findVerse(pane, key)
   const verse = el?.getBoundingClientRect()
   if (!verse || pane.clientHeight === 0) return
   const box = pane.getBoundingClientRect()
-  const top = covered(el)
+  const top = coveredAt(el)
   if (verse.top >= box.top + top && verse.bottom <= box.bottom - pane.clientHeight * ahead) return
   const gap = Math.max(top, Math.min(pane.clientHeight * GAP, pane.clientHeight - verse.height))
```

`src/renderer/src/control/KeepPlace.tsx`

```tsx
import { Component, type ReactNode, type RefObject } from 'react'
import { coveredAt, findVerse } from './followVerse'

interface Props {
  scroller: RefObject<HTMLElement | null>
  /** When this changes the text is laid out anew, and the verse at the top stays there. */
  by: string
  children: ReactNode
}

interface Place {
  key: string
  top: number
}

/** Keeps the reader's place in the text. A class, because only a class can look at the page just before it changes. */
export class KeepPlace extends Component<Props> {
  getSnapshotBeforeUpdate(before: Props): Place | null {
    const el = this.props.scroller.current
    if (!el || before.by === this.props.by || el.scrollTop === 0) return null
    const box = el.getBoundingClientRect()
    for (const text of el.querySelectorAll<HTMLElement>('[data-verse-key]')) {
      const key = text.dataset.verseKey!
      const verse = findVerse(el, key)!
      const { top, bottom } = verse.getBoundingClientRect()
      if (bottom > box.top + coveredAt(verse) + 1) return { key, top: top - box.top }
    }
    return null
  }

  componentDidUpdate(_props: Props, _state: unknown, place: Place | null) {
    const el = this.props.scroller.current
    const verse = place && el ? findVerse(el, place.key) : null
    if (!el || !place || !verse) return
    // Not under a heading that was not there before.
    const wanted = Math.max(place.top, coveredAt(verse))
    el.scrollTop += verse.getBoundingClientRect().top - el.getBoundingClientRect().top - wanted
  }

  render() {
    return this.props.children
  }
}
```

- [ ] **Step 8: The columns in the study window**, `src/renderer/src/control/CompareView.tsx`

```tsx
import type { LoadedTranslation } from '../../../shared/compare'
import { isSelected } from '../../../shared/pickerSelection'
import { fontStack } from '../../../shared/styles'
import { numberOf, type ReadingViewProps } from './ReadingView'
import { ReadingVerse } from './ReadingVerse'
import './compare.css'

interface Props extends ReadingViewProps {
  translations: LoadedTranslation[]
}

/** Bible text in the study window with other translations beside it, each verse level with its partners.
 * The page holds one column after another, so words dragged over in a column stay in it. */
export function CompareView({ groups, text, theme, marked, headings, playing = null, onVerseNumber, notes, onNote, translations }: Props) {
  const count = translations.length + 1
  const grid = { gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }
  return (
    <div className="reading compare" style={{ fontFamily: fontStack(text.font), fontSize: text.size, ['--compare-columns' as string]: count }}>
      <div className="compare__names" style={grid}>
        {['KJV', ...translations.map(t => t.short)].map((name, i) => (
          <h3 key={i}>{name}</h3>
        ))}
      </div>
      {groups.map((g, gi) => (
        <section className="reading__group" key={`${gi}-${g.label}`}>
          {headings && <h3 className="reading__heading">{g.label}</h3>}
          <div className="reading__body reading__body--lines compare__rows" style={grid}>
            <div className="compare__column" role="group" aria-label="KJV">
              {g.verses.map((v, i) => {
                const verseKey = `${v.bookId}.${v.chapter}.${v.verse}`
                return (
                  <ReadingVerse
                    key={`${v.chapter}:${v.verse}`}
                    v={v}
                    number={text.numbers ? numberOf(g.verses, i) : null}
                    theme={theme}
                    selected={isSelected(marked, v)}
                    playing={verseKey === playing}
                    notes={notes?.get(verseKey)}
                    onNote={onNote}
                    onVerseNumber={onVerseNumber}
                    style={{ gridColumn: 1, gridRow: i + 1 }}
                  />
                )
              })}
            </div>
            {translations.map((t, c) => (
              <div className="compare__column compare__column--other" role="group" aria-label={t.short} key={t.id}>
                {t.verses === null ? (
                  <span className="compare__none" role="alert" style={{ gridColumn: c + 2, gridRow: 1 }}>
                    This translation could not be opened.
                  </span>
                ) : (
                  g.verses.map((v, i) => {
                    const verseKey = `${v.bookId}.${v.chapter}.${v.verse}`
                    const other = t.verses!.get(verseKey)
                    const style = { gridColumn: c + 2, gridRow: i + 1 }
                    return other ? (
                      <ReadingVerse
                        key={`${v.chapter}:${v.verse}`}
                        v={{ bookId: v.bookId, chapter: v.chapter, verse: v.verse, text: other.text, redLetter: other.redLetter, highlights: [] }}
                        number={text.numbers ? (other.own ?? numberOf(g.verses, i)) : null}
                        theme={theme}
                        selected={isSelected(marked, v)}
                        playing={verseKey === playing}
                        onVerseNumber={onVerseNumber}
                        other
                        style={style}
                      />
                    ) : (
                      <span className="compare__none" key={`${v.chapter}:${v.verse}`} style={style}>
                        Not in this translation
                      </span>
                    )
                  })
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
```

`src/renderer/src/control/compare.css`

```css
.compare {
  /* Each column at least 220 pixels wide: when they do not fit, the text scrolls sideways. */
  min-width: calc(var(--compare-columns) * 220px + (var(--compare-columns) - 1) * 1.2em);
  max-width: calc(var(--compare-columns) * 34em);
}

.compare__names,
.compare__rows {
  display: grid;
  column-gap: 1.2em;
}

/* The names stay at the top while the text scrolls. */
.compare__names {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 0 0 0.3em 0.9em;
  border-bottom: 1px solid var(--border);
  margin-bottom: 0.4em;
  background: var(--panel);
  user-select: none;
}

.compare__names h3 {
  margin: 0;
  padding: 0 0.3em;
  font: 600 14px/1.5 'Segoe UI', sans-serif;
}

/* The verses themselves are what the grid lines up. */
.compare__column {
  display: contents;
}

.compare__column--other .reading__verse.is-playing::before {
  content: none;
}

.compare__none {
  padding: 0 0.6em;
  color: var(--muted);
  font-size: 0.85em;
  font-style: italic;
  user-select: none;
}

.compare-menu {
  position: relative;
}

.compare-menu__button {
  max-width: 16em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.compare-menu__popup {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  z-index: 5;
  width: max-content;
  max-width: 300px;
  padding: 10px 14px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--panel);
  box-shadow: 0 2px 10px rgb(0 0 0 / 25%);
}

.compare-menu__popup--right {
  right: auto;
  left: 0;
}

.compare-menu__popup label {
  display: block;
  padding: 3px 0;
}

.compare-menu__popup hr {
  margin: 8px 0;
  border: none;
  border-top: 1px solid var(--border);
}

.missing-verses {
  display: flex;
  flex-direction: column;
}

.missing-verses__list {
  flex: 1;
  min-height: 0;
  margin: 8px 0;
  padding: 0;
  overflow-y: auto;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  list-style: none;
}

.missing-verses__list li {
  padding: 6px 0;
}

.missing-verses__list li + li {
  border-top: 1px solid var(--border);
}

.missing-verses__list p {
  margin: 2px 0 0;
}
```

- [ ] **Step 9: The button and its menu**, `src/renderer/src/control/CompareMenu.tsx`

```tsx
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { type ComparePrefs, type TranslationInfo } from '../../../shared/compare'
import './compare.css'

interface Props {
  infos: TranslationInfo[]
  prefs: ComparePrefs
  onPrefs(prefs: ComparePrefs): void
  /** Opens the list of verses not in a translation. */
  onMissing(): void
}

/** The Compare button above the text, and its menu of translations. */
export function CompareMenu({ infos, prefs, onPrefs, onMissing }: Props) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  // Where the pane is too narrow for the menu to go to the left of the button, it goes to the right.
  const [toRight, setToRight] = useState(false)
  useLayoutEffect(() => {
    const pane = root.current?.closest('.reading-pane')
    if (!open || !popup.current || !pane) setToRight(false)
    else if (popup.current.getBoundingClientRect().left < pane.getBoundingClientRect().left) setToRight(true)
  }, [open])
  const ticked = infos.filter(i => prefs.ids.includes(i.id))

  useEffect(() => {
    if (!open) return
    // Runs before the study window's own key handler, so Esc only closes this.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
    }
    const onDown = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', onKey, true)
    document.addEventListener('pointerdown', onDown, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('pointerdown', onDown, true)
    }
  }, [open])

  const label = ticked.length > 0 ? `Compare: ${ticked.map(i => i.short).join(', ')}` : 'Compare'
  return (
    <div className="compare-menu" ref={root}>
      <button
        type="button"
        className={`btn compare-menu__button${ticked.length > 0 ? ' btn--primary' : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={ticked.length > 0 ? label : 'Read other translations beside the King James Version'}
        onClick={() => setOpen(o => !o)}
      >
        {label} ▾
      </button>
      {open && (
        <div className={`compare-menu__popup${toRight ? ' compare-menu__popup--right' : ''}`} ref={popup} role="dialog" aria-label="Compare translations">
          {infos.map(i => (
            <label key={i.id} title={`${i.name}. ${i.terms}`}>
              <input
                type="checkbox"
                checked={prefs.ids.includes(i.id)}
                onChange={e => onPrefs({ ...prefs, ids: e.target.checked ? [...prefs.ids, i.id] : prefs.ids.filter(id => id !== i.id) })}
              />{' '}
              {i.name}
            </label>
          ))}
          <hr />
          <label>
            <input type="checkbox" checked={prefs.classSees} onChange={e => onPrefs({ ...prefs, classSees: e.target.checked })} /> The class sees
            them too
          </label>
          <hr />
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              setOpen(false)
              onMissing()
            }}
          >
            Verses not in a translation…
          </button>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 10: The list**, `src/renderer/src/control/MissingVersesDialog.tsx`

```tsx
import { useEffect, useState } from 'react'
import { missingAsText, missingLabel, namesOf, type MissingVerses, type TranslationInfo } from '../../../shared/compare'
import { plural } from '../../../shared/parser'
import type { VerseRef } from '../../../shared/pickerSelection'
import './compare.css'

interface Props {
  infos: TranslationInfo[]
  onOpen(verse: VerseRef): void
  onClose(): void
}

/** Every verse of the KJV that another translation does not have. */
export function MissingVersesDialog({ infos, onOpen, onClose }: Props) {
  const [found, setFound] = useState<MissingVerses | null>(null)
  const [failed, setFailed] = useState(false)
  const [only, setOnly] = useState('')
  const [copied, setCopied] = useState<string | null>(null)

  useEffect(() => {
    let gone = false
    window.bible.control.getMissingVerses().then(
      f => !gone && setFound(f),
      () => !gone && setFailed(true),
    )
    return () => {
      gone = true
    }
  }, [])
  // Runs before the study window's own key handler, so Esc only closes this window.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const verses = (found?.verses ?? []).filter(v => only === '' || v.notIn.includes(only))
  const moved = (found?.moved ?? []).filter(m => only === '' || m.id === only)
  const copy = () =>
    void navigator.clipboard.writeText(missingAsText(verses, infos)).then(
      () => setCopied('Copied'),
      () => setCopied('Could not copy.'),
    )

  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Verses not in a translation">
      <div className="help-panel missing-verses">
        <h2>Verses not in a translation</h2>
        <p className="muted">
          These translations follow Greek texts without these verses, or put them in a footnote. Only whole verses are listed: some
          others are shorter than in the King James Version.
        </p>
        <label>
          Show{' '}
          <select
            autoFocus
            value={only}
            onChange={e => {
              setOnly(e.target.value)
              setCopied(null)
            }}
          >
            <option value="">all translations</option>
            {infos.map(i => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>{' '}
          {found && <span className="muted">{plural(verses.length, 'verse')}</span>}
        </label>
        {failed && (
          <p className="error-text" role="alert">
            The list could not be made.
          </p>
        )}
        <ul className="missing-verses__list">
          {verses.map(v => (
            <li key={`${v.bookId}.${v.chapter}.${v.verse}`}>
              <button
                type="button"
                className="link-btn"
                title="Open this chapter"
                onClick={() => {
                  onClose()
                  onOpen({ bookId: v.bookId, chapter: v.chapter, verse: v.verse })
                }}
              >
                {missingLabel(v)}
              </button>{' '}
              <span className="muted">not in {namesOf(v.notIn, infos)}</span>
              <p>{v.text}</p>
            </li>
          ))}
        </ul>
        {moved.map(m => (
          <p className="muted" key={`${m.id}-${m.kjv}`}>
            {namesOf([m.id], infos)} has {m.kjv} at {m.own}.
          </p>
        ))}
        <div className="button-row">
          <button type="button" className="btn" disabled={verses.length === 0} onClick={copy}>
            Copy list
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
          {copied && <span role="status">{copied}</span>}
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 11: The columns on the display**, `src/renderer/src/verse/CompareRows.tsx`

```tsx
import type { CSSProperties } from 'react'
import { fontStack, type Styles } from '../../../shared/styles'
import type { DisplayGroup, OtherText } from '../../../shared/types'
import { Verse } from './VerseView'
import './verse.css'

interface Props {
  groups: DisplayGroup[]
  /** The translations beside the KJV. */
  others: OtherText[]
  styles: Styles
  reading: string | null
}

/** Two columns keep the text's size; with more it gets smaller, down to a size that can still be read from the back. */
const TEXT_SCALE = [1, 1, 1, 0.85, 0.72]
export const compareScale = (columns: number) => TEXT_SCALE[Math.min(columns, TEXT_SCALE.length - 1)]

/** Verses with other translations beside them, each level with its partners: on the display and in its previews. */
export function CompareRows({ groups, others, styles, reading }: Props) {
  const columns = others.length + 1
  const k = styles.scale * compareScale(columns)
  const marking = reading !== null && groups.some(g => g.verses.some(v => `${v.bookId}.${v.chapter}.${v.verse}` === reading))
  const heading: CSSProperties = {
    fontFamily: fontStack(styles.heading.font),
    fontSize: styles.heading.size * k,
    color: styles.heading.color,
    fontWeight: styles.heading.bold ? 700 : 400,
  }
  const grid = { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }
  return (
    <div className={`verse-view compare-rows${marking ? ' verse-view--reading' : ''}`} style={{ background: styles.background }}>
      {groups.map((g, gi) => (
        <section className="verse-group" key={`${gi}-${g.label}`}>
          <div className="verse-heading" style={{ background: styles.background }}>
            <h2 className="compare-rows__label" style={heading}>
              {g.label}
            </h2>
            <div className="compare-rows__grid compare-rows__names" style={grid}>
              {['KJV', ...others.map(o => o.short)].map((name, i) => (
                <h3 key={i} style={{ ...heading, fontSize: styles.heading.size * k * 0.7 }}>
                  {name}
                </h3>
              ))}
            </div>
          </div>
          <div
            className="verse-body verse-body--lines compare-rows__grid"
            style={{ ...grid, fontFamily: fontStack(styles.verse.font), fontSize: styles.verse.size * k, color: styles.verse.color }}
          >
            {g.verses.map((v, i) => {
              const key = `${v.bookId}.${v.chapter}.${v.verse}`
              const same = { styles, read: key === reading, hidden: null, showChapter: i > 0 && v.chapter !== g.verses[i - 1].chapter }
              return [
                <Verse key={key} v={v} {...same} />,
                ...others.map(o => {
                  const other = o.verses[key]
                  return other ? (
                    <Verse
                      key={`${key}-${o.id}`}
                      v={{ bookId: v.bookId, chapter: v.chapter, verse: v.verse, text: other.text, redLetter: other.redLetter, highlights: [] }}
                      {...same}
                      other={{ number: other.own }}
                    />
                  ) : (
                    <span key={`${key}-${o.id}`} className={`verse compare-rows__none${same.read ? ' is-reading' : ''}`}>
                      Not in this translation
                    </span>
                  )
                }),
              ]
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
```

```diff
--- a/src/renderer/src/verse/VerseView.tsx
+++ b/src/renderer/src/verse/VerseView.tsx
@@ -52,15 +52,17 @@
   read: boolean
   hidden: ReadonlySet<string> | null
+  /** From another translation, whose own number is shown if it has one. Words are not marked in it. */
+  other?: { number?: string }
 }
 
-export function Verse({ v, styles, showChapter, read, hidden }: VerseProps) {
+export function Verse({ v, styles, showChapter, read, hidden, other }: VerseProps) {
   return (
     <span className={read ? 'verse is-reading' : 'verse'}>
       {styles.verseNumbers.show && (
         <sup className="verse-num" style={{ color: styles.verseNumbers.color }}>
-          {showChapter ? `${v.chapter}:${v.verse}` : v.verse}
+          {other?.number ?? (showChapter ? `${v.chapter}:${v.verse}` : v.verse)}
         </sup>
       )}
-      <span className="verse-text" data-verse-key={keyOf(v)}>
+      <span className="verse-text" data-verse-key={other ? undefined : keyOf(v)}>
         {buildSegments(v.text, v.redLetter, v.highlights).map(seg => (
           <span key={seg.start} data-offset={seg.start} style={segmentStyle(seg, styles)}>
```

```diff
--- a/src/renderer/src/verse/verse.css
+++ b/src/renderer/src/verse/verse.css
@@ -97,4 +97,20 @@
 }
 
+/* Other translations beside the verses. */
+.compare-rows__label,
+.compare-rows__names h3 {
+  margin: 0;
+}
+
+.compare-rows__grid {
+  display: grid;
+  column-gap: 3%;
+}
+
+.compare-rows__none {
+  font-size: 0.75em;
+  font-style: italic;
+}
+
 .columns-view {
   min-height: 100%;
```

```diff
--- a/src/renderer/src/verse/DisplayLayout.tsx
+++ b/src/renderer/src/verse/DisplayLayout.tsx
@@ -2,8 +2,9 @@
 import type { DisplayMap } from '../../../shared/maps'
 import { fontStack, type Styles } from '../../../shared/styles'
-import type { DisplayColumns, DisplayGroup, DisplayStrongs } from '../../../shared/types'
+import type { DisplayColumns, DisplayGroup, DisplayStrongs, OtherText } from '../../../shared/types'
 import { observeSize } from '../control/panelWindow'
 import { StrongsEntryView } from '../control/StrongsEntryView'
 import { ColumnsView } from './ColumnsView'
+import { CompareRows } from './CompareRows'
 import { DisplayLogo } from './DisplayLogo'
 import { MapDisplay } from './MapDisplay'
@@ -23,4 +24,6 @@
   /** An event from the harmony: the groups side by side. */
   columns?: DisplayColumns
+  /** Other translations beside the verses. */
+  others?: OtherText[]
   /** The scrolling verses element (scroll commands, scroll reports, the tint). */
   versesRef?: Ref<HTMLDivElement>
@@ -61,5 +64,5 @@
 
 /** What the projector shows (and the preview mirrors): the verses, and optionally a Strong's band under them; the logo (or only the background, if the user chose that) when there are none, or while blank; a map instead of the verses when one is sent. */
-export function DisplayLayout({ groups, styles, blank, strongs, map, reading = null, hidden, columns, versesRef }: Props) {
+export function DisplayLayout({ groups, styles, blank, strongs, map, reading = null, hidden, columns, others, versesRef }: Props) {
   const showBand = strongs !== null && !blank && !map && !columns && groups.length > 0
   const empty = blank || (!map && groups.length === 0)
@@ -77,4 +80,6 @@
         ) : columns ? (
           <ColumnsView groups={groups} columns={columns} styles={styles} />
+        ) : others && !hidden ? (
+          <CompareRows groups={groups} others={others} styles={styles} reading={reading} />
         ) : (
           <VerseView groups={groups} styles={styles} blank={false} reading={reading} hidden={hidden} />
```

```diff
--- a/src/renderer/src/display/DisplayScreen.tsx
+++ b/src/renderer/src/display/DisplayScreen.tsx
@@ -3,4 +3,5 @@
 import type { DisplayState } from '../../../shared/types'
 import { goToVerse, verseInView } from '../control/followVerse'
+import { KeepPlace } from '../control/KeepPlace'
 import { verseTextRange } from '../control/selection'
 import { DisplayLayout } from '../verse/DisplayLayout'
@@ -104,5 +105,7 @@
     <div className="display" style={{ background: styles.background }}>
       <div className="display__content" style={loaded ? undefined : { visibility: 'hidden' }}>
-        <DisplayLayout groups={state.groups} styles={styles} blank={state.blank} strongs={state.strongs} map={state.map} reading={state.reading} hidden={state.hidden} columns={state.columns} versesRef={scroller} />
+        <KeepPlace scroller={scroller} by={(state.others ?? []).map(o => o.id).join('|')}>
+          <DisplayLayout groups={state.groups} styles={styles} blank={state.blank} strongs={state.strongs} map={state.map} reading={state.reading} hidden={state.hidden} columns={state.columns} others={state.others} versesRef={scroller} />
+        </KeepPlace>
       </div>
     </div>
```

```diff
--- a/src/renderer/src/control/PreviewPanel.tsx
+++ b/src/renderer/src/control/PreviewPanel.tsx
@@ -2,5 +2,5 @@
 import type { DisplayMap } from '../../../shared/maps'
 import type { Styles } from '../../../shared/styles'
-import type { DisplayColumns, DisplayGroup, DisplayInfo, DisplayStrongs, ScrollCommand } from '../../../shared/types'
+import type { DisplayColumns, DisplayGroup, DisplayInfo, DisplayStrongs, OtherText, ScrollCommand } from '../../../shared/types'
 import { DisplayLayout } from '../verse/DisplayLayout'
 import { setHighlight } from '../verse/highlights'
@@ -35,4 +35,6 @@
   /** An event from the harmony, side by side there. */
   columns?: DisplayColumns
+  /** Other translations beside the verses there. */
+  others?: OtherText[]
   /** The name its word mark is painted under; each picture needs its own. */
   markName?: 'strongs-preview' | 'strongs-teacher'
@@ -57,4 +59,5 @@
   hidden,
   columns,
+  others,
   markName = 'strongs-preview',
 }: Props) {
@@ -81,5 +84,5 @@
   useEffect(() => {
     if (versesEl.current) versesEl.current.scrollTop = scrollTop
-  }, [scrollTop, groups, strongs, map, columns])
+  }, [scrollTop, groups, strongs, map, columns, others])
 
   // Measure the verses area so the scrollbar beside the preview matches it.
@@ -96,5 +99,5 @@
     if (el.firstElementChild) ro.observe(el.firstElementChild)
     return () => ro.disconnect()
-  }, [groups, strongs, map, columns, styles, blank, info])
+  }, [groups, strongs, map, columns, others, styles, blank, info])
 
   const k = previewScale({ width: Math.max(0, panel.width - BAR_SPACE), height: panel.height }, info)
@@ -132,5 +135,5 @@
       viewport.current && m && !blank ? verseTextRange(viewport.current, `${m.bookId}.${m.chapter}.${m.verse}`, m.start, m.end) : null,
     )
-  }, [strongs, groups, map, blank, styles])
+  }, [strongs, groups, map, others, blank, styles])
 
   useEffect(() => () => setHighlight(markName, null), [])
@@ -149,5 +152,5 @@
             style={{ width: info.width, height: info.height, transform: `scale(${k})` }}
           >
-            <DisplayLayout groups={groups} styles={styles} blank={blank} strongs={strongs} map={map} reading={reading} hidden={hidden} columns={columns} versesRef={versesEl} />
+            <DisplayLayout groups={groups} styles={styles} blank={blank} strongs={strongs} map={map} reading={reading} hidden={hidden} columns={columns} others={others} versesRef={versesEl} />
           </div>
         </div>
```

```diff
--- a/src/renderer/src/control/TeacherView.tsx
+++ b/src/renderer/src/control/TeacherView.tsx
@@ -87,4 +87,5 @@
               hidden={shown.hidden}
               columns={shown.columns}
+              others={shown.others}
               styles={p.styles}
               blank={blank}
```

- [ ] **Step 12: Joining it to the study window**

```diff
--- a/src/renderer/src/control/ReadingPane.tsx
+++ b/src/renderer/src/control/ReadingPane.tsx
@@ -3,10 +3,13 @@
 import type { ClickMods, VerseRef } from '../../../shared/pickerSelection'
 import type { VersePoint } from '../../../shared/strongs'
+import type { LoadedTranslation } from '../../../shared/compare'
 import { toVerseText } from '../../../shared/exportVerses'
 import type { ReadingFront, ReadingText, ReadingViewMode, Theme } from '../../../shared/studyPrefs'
 import type { DisplayGroup, RefGroup, VerseRange } from '../../../shared/types'
 import { setHighlight } from '../verse/highlights'
+import { CompareView } from './CompareView'
 import { goToVerse, verseInView } from './followVerse'
 import { HighlightToolbar } from './HighlightToolbar'
+import { KeepPlace } from './KeepPlace'
 import { PreviewMenu } from './PreviewMenu'
 import { ReadingView } from './ReadingView'
@@ -93,4 +96,8 @@
   /** "Show in harmony" on a right-clicked verse; null when it is in no event. */
   harmonyAction?(verse: VerseRef): (() => void) | null
+  /** The translations beside the text. */
+  translations?: LoadedTranslation[]
+  /** The Compare button. */
+  compare?: ReactNode
   /** The audio bar, always at the bottom of the pane (also when a map is in front). */
   audio?: ReactNode
@@ -98,5 +105,6 @@
 
 export function ReadingPane(props: Props) {
-  const { chapter, group, view, passages, selected, text, theme, target, scrollerRef, strongsMark, playing = null } = props
+  const { chapter, group, view, passages, selected, text, theme, target, scrollerRef, strongsMark, playing = null, translations = [] } = props
+  const beside = translations.map(t => t.id).join('|')
   const menuRef = useRef<HTMLDivElement>(null)
   const [anchor, setAnchor] = useState<Anchor | null>(null)
@@ -104,4 +112,15 @@
 
   const groups = view === 'selected' ? selected : group ? [group] : []
+  const shown = {
+    groups,
+    text,
+    theme,
+    marked: view === 'selected' ? [] : passages,
+    headings: view === 'selected',
+    playing,
+    onVerseNumber: props.onVerseNumber,
+    notes: props.notes,
+    onNote: props.onNote,
+  }
   const verses = groups.flatMap(g => g.verses)
   const before = prevChapter(chapter)
@@ -157,5 +176,5 @@
       el && m ? verseTextRange(el, `${m.bookId}.${m.chapter}.${m.verse}`, m.start, m.end) : null,
     )
-  }, [strongsMark, group, selected, view, text, theme, showHarmony])
+  }, [strongsMark, group, selected, view, text, theme, showHarmony, beside])
 
   useEffect(() => () => {
@@ -301,4 +320,5 @@
           <h2 className="reading-pane__title">{view === 'selected' ? 'Selected verses' : chapterLabel(chapter)}</h2>
           {props.notice && <span className="save-notice">{props.notice}</span>}
+          {props.compare}
           <div className="btn-group" role="group" aria-label="View">
             {viewButton('chapter', 'Chapter')}
@@ -339,15 +359,7 @@
             <p className="muted">No verses selected. Type a reference, search, or pick verses in Browse.</p>
           ) : (
-            <ReadingView
-              groups={groups}
-              text={text}
-              theme={theme}
-              marked={view === 'selected' ? [] : passages}
-              headings={view === 'selected'}
-              playing={playing}
-              onVerseNumber={props.onVerseNumber}
-              notes={props.notes}
-              onNote={props.onNote}
-            />
+            <KeepPlace scroller={scrollerRef} by={beside}>
+              {translations.length > 0 ? <CompareView {...shown} translations={translations} /> : <ReadingView {...shown} />}
+            </KeepPlace>
           )}
         </div>
```

```diff
--- a/src/renderer/src/control/ControlScreen.tsx
+++ b/src/renderer/src/control/ControlScreen.tsx
@@ -104,4 +104,7 @@
 import { useSelection } from './useSelection'
 import { verseAudioItems, type VerseAudioActions } from './verseAudioMenu'
+import { CompareMenu } from './CompareMenu'
+import { MissingVersesDialog } from './MissingVersesDialog'
+import { useTranslations } from './useTranslations'
 import { useHarmonyTab } from './useHarmonyTab'
 import { useMapTab } from './useMapTab'
@@ -252,8 +255,8 @@
   const inFront = harmonyFront && !harmony.shown ? lastFront.current : chosenNow
   lastFront.current = inFront
-  const presenting = usePresenting(inFront, {
-    follow: prefs.follow,
-    setFollow: follow => updatePrefs({ follow }),
-  })
+  const translations = useTranslations(prefs.compare)
+  const [missingOpen, setMissingOpen] = useState(false)
+  const closeMissing = useCallback(() => setMissingOpen(false), [])
+  const presenting = usePresenting(inFront, { follow: prefs.follow, setFollow: follow => updatePrefs({ follow }) }, translations.forClass)
   // Show on display: opens the map and sends it in one step.
   const showMapNow = (id: string) => {
@@ -932,5 +935,5 @@
   const chooseMonitor = (id: number | null) => void api().setDisplayMonitor(id)
   const otherTheme = prefs.theme === 'dark' ? 'light' : 'dark'
-  const dialogOpen = exportOpen || (lessonExportOpen && !!lesson.kept) || (handoutOpen && !!lesson.kept) || !!printPlan || !!practicing || cardsOpen || styleOpen || audioOpen || settingsOpen
+  const dialogOpen = exportOpen || (lessonExportOpen && !!lesson.kept) || (handoutOpen && !!lesson.kept) || !!printPlan || !!practicing || cardsOpen || styleOpen || audioOpen || settingsOpen || missingOpen
   // The teacher view covers the study window. Whatever opens a window, or ends presenting, closes it.
   const [teacherOpen, setTeacherOpen] = useState(false)
@@ -1180,4 +1183,5 @@
           hidden={presenting.shown.hidden}
           columns={presenting.shown.columns}
+          others={presenting.shown.others}
           styles={styles}
           blank={presenting.blank}
@@ -1411,4 +1415,15 @@
 
           <ReadingPane
+            translations={translations.open}
+            compare={
+              translations.infos.length > 0 && (
+                <CompareMenu
+                  infos={translations.infos}
+                  prefs={prefs.compare}
+                  onPrefs={compare => updatePrefs({ compare })}
+                  onMissing={() => setMissingOpen(true)}
+                />
+              )
+            }
             verseAudioMenu={verseAudioMenu}
             playing={readKey}
@@ -1660,4 +1675,5 @@
           />
         )}
+        {missingOpen && <MissingVersesDialog infos={translations.infos} onOpen={openForUser} onClose={closeMissing} />}
         {helpOpen && <HelpPanel version={__APP_VERSION__} videos={videos} captions={savedPrefs?.captions ?? true} onClose={() => setHelpOpen(false)} />}
         {POPOUT_PANELS.filter(p => popouts.out[p] && sectionBody[p] !== null).map(p => (
```

- [ ] **Step 13:** Run `npm test` and `npm run typecheck`. Everything passes.
- [ ] **Step 14: Prove the tests can fail.** Break each of these, see a test fail, and put it back: `mine === asked.current` and `!classSees` in `useTranslations.ts`; `others: undefined` in `textKey`; `forClass` in `showNow` and in the Follow effect; the row number in `CompareView.tsx`; `other ? undefined :` in `VerseView.tsx` and `ReadingVerse.tsx`.
- [ ] **Step 15:** Commit: `feat(compare translations): beside the KJV, for you and the class`.

### Task 4: The real app

**Files:** Create `e2e/compare.spec.ts`.

- [ ] **Step 1: Write the test** `e2e/compare.spec.ts`

```ts
import { _electron, expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/* Other translations beside the KJV, driving the real app built by `npm run e2e`, with the real texts and the real display window. */

const ROOT = resolve(__dirname, '..')
let app: ElectronApplication
let page: Page
let display: Page
let work: string
const launch = async () => {
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
}
const button = (name: string) => page.getByRole('button', { name, exact: true })
const names = (p: Page) => p.locator(p === page ? '.compare__names h3' : '.compare-rows__names h3').allTextContents()
const compare = () => page.locator('.compare-menu__button')
const popup = () => page.locator('.compare-menu__popup')
const column = (name: string) => page.locator('.compare').getByRole('group', { name, exact: true })
const picture = (p: Page, name: string) => p.screenshot({ path: test.info().outputPath(`${name}.png`) })
const show = async (reference: string) => {
  await page.locator('.ref-input__input').fill(reference)
  await button('Show').click()
}
const tick = async (name: RegExp, on = true) => {
  await compare().click()
  await popup().getByLabel(name).setChecked(on)
  await page.keyboard.press('Escape')
  await expect(popup()).toHaveCount(0)
}
/** The tops of the verses of each row, rounded: level rows have one top each. */
const tops = (cells: Locator, columns: number) =>
  cells.evaluateAll((els, n) => {
    const rows = new Map<number, number>()
    for (const el of els) {
      const top = Math.round(el.getBoundingClientRect().top)
      rows.set(top, (rows.get(top) ?? 0) + 1)
    }
    return { rows: rows.size, level: [...rows.values()].every(c => c === n) }
  }, columns)
const setWindow = (width: number, height: number) =>
  app.evaluate(({ BrowserWindow }, [w, h]) => {
    const win = BrowserWindow.getAllWindows().find(b => !b.webContents.getURL().includes('display'))!
    win.unmaximize()
    win.setContentSize(w, h)
  }, [width, height])

test.describe.configure({ mode: 'serial', timeout: 25_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await launch()
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('the verses of each translation are level with the KJV, and the place in the text is kept', async () => {
  await setWindow(1500, 900)
  await show('jn 3:16')
  const top = () => page.locator('.reading-pane__scroll').evaluate(el => el.scrollTop)
  await page.locator('.reading-pane__scroll').evaluate(el => {
    const verse = el.querySelector('[data-verse-key="43.3.20"]')!.closest('.reading__verse')!
    el.scrollTop += verse.getBoundingClientRect().top - el.getBoundingClientRect().top
  })
  await expect.poll(top).toBeGreaterThan(200)
  await tick(/Berean/)
  await expect.poll(() => names(page)).toEqual(['KJV', 'Berean'])
  const under = await page.locator('.reading-pane__scroll').evaluate(el => {
    const head = el.querySelector('.compare__names')!.getBoundingClientRect().bottom
    return el.querySelector('[data-verse-key="43.3.20"]')!.closest('.reading__verse')!.getBoundingClientRect().top - head
  })
  expect(Math.abs(under)).toBeLessThan(3)
  expect(await tops(page.locator('.compare__column > *'), 2)).toEqual({ rows: 36, level: true })
  await expect(column('Berean')).toContainText('For God so loved the world that He gave His one and only Son')
  await picture(page, 'two')
  // The names are still in view far down the chapter.
  await expect(page.locator('.compare__names')).toBeInViewport({ ratio: 1 })
})

test('Strong’s works in the KJV, and dragging in another column copies only that column', async () => {
  const word = column('KJV').locator('[data-verse-key="43.3.16"]')
  await word.evaluate(el => el.scrollIntoView({ block: 'center' }))
  const at = (await word.boundingBox())!
  await page.mouse.click(at.x + 35, at.y + 12)
  await expect(page.locator('section[aria-label="Strong\'s"]')).toContainText(/G\d+/)
  const cells = column('Berean').locator('.reading__text')
  const from = (await cells.nth(15).boundingBox())!
  const to = (await cells.nth(16).boundingBox())!
  await page.mouse.move(from.x + 60, from.y + 12)
  await page.mouse.down()
  await page.mouse.move(to.x + 60, to.y + 12, { steps: 6 })
  await page.mouse.up()
  const words = await page.evaluate(() => window.getSelection()!.toString())
  expect(words).toContain('one and only Son')
  expect(words).not.toContain('begotten')
  await expect(page.locator('.highlight-toolbar')).toHaveCount(0)
  await page.keyboard.press('Control+c')
  expect(await app.evaluate(({ clipboard }) => clipboard.readText())).not.toContain('begotten')
  // A number there selects the verse.
  await column('Berean').getByRole('button', { name: '17', exact: true }).click()
  await expect(page.locator('.passages')).toContainText('John 3:17')
})

test('the class sees the same rows, in up to four columns', async () => {
  await show('jn 5:3-6; mt 5:3-9')
  const [opened] = await Promise.all([app.waitForEvent('window'), button('Present ▶').click()])
  display = opened
  await expect.poll(() => names(display)).toEqual(['KJV', 'Berean', 'KJV', 'Berean'])
  const cells = display.locator('.compare-rows .verse-body > *')
  expect(await tops(cells, 2)).toEqual({ rows: 11, level: true })
  await expect(display.getByText('Not in this translation')).toHaveCount(1)
  await picture(display, 'display-two')
  await tick(/American/)
  await tick(/World English/)
  await expect.poll(() => names(display)).toEqual(['KJV', 'ASV', 'World English', 'Berean', 'KJV', 'ASV', 'World English', 'Berean'])
  expect(await tops(cells, 4)).toEqual({ rows: 11, level: true })
  await picture(display, 'display-four')
  await picture(page, 'four')
  // Narrow: every column keeps its width and the text scrolls sideways.
  await setWindow(1000, 700)
  await expect.poll(() => page.locator('.compare__names h3').first().evaluate(el => el.getBoundingClientRect().width)).toBeGreaterThan(195)
  await picture(page, 'narrow')
  // The whole menu can be seen there too, also from the small button of no ticks.
  for (const name of [/American/, /World English/, /Berean/]) await tick(name, false)
  await compare().click()
  const box = (await popup().boundingBox())!
  const pane = (await page.locator('.reading-pane').boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(pane.x)
  expect(box.x + box.width).toBeLessThanOrEqual(pane.x + pane.width)
  await picture(page, 'narrow-menu')
  await page.keyboard.press('Escape')
  for (const name of [/American/, /World English/, /Berean/]) await tick(name)
  await setWindow(1500, 900)
  await button('🌙 Dark').or(page.getByRole('button', { name: /Dark/ })).first().click()
  await picture(page, 'dark')
})

test('the teacher compares alone, and the teacher view shows what the class sees', async () => {
  await button('Teacher view').click()
  await expect(page.locator('.teacher .compare-rows')).toBeVisible()
  // The passage's name looks as it does on the display.
  const look = (label: Locator) => label.first().evaluate(el => [getComputedStyle(el).fontSize, getComputedStyle(el).color])
  expect(await look(page.locator('.teacher .compare-rows__label'))).toEqual(await look(display.locator('.compare-rows__label')))
  await picture(page, 'teacher')
  await page.keyboard.press('Escape')
  await tick(/The class sees/, false)
  await expect(display.locator('.compare-rows')).toHaveCount(0)
  await expect(display.locator('.verse-view')).toContainText('Blessed are the poor in spirit')
  expect(await names(page)).toHaveLength(4)
  await tick(/The class sees/)
  await expect(display.locator('.compare-rows')).toHaveCount(1)
})

test('Romans 16:25 stands beside the World English 14:24', async () => {
  await show('ro 16:24-27')
  const web = column('World English')
  await expect(web.getByRole('button', { name: '14:24', exact: true })).toBeVisible()
  await expect(web).toContainText('Now to him who is able to establish you')
  await expect(display.locator('.compare-rows')).toContainText('14:26')
  await picture(display, 'romans')
})

test('the list has every verse that is not there, and opens one', async () => {
  await compare().click()
  await picture(page, 'menu')
  await button('Verses not in a translation…').click()
  const list = page.locator('.missing-verses__list li')
  await expect(list).toHaveCount(16)
  await expect(page.locator('.missing-verses')).toContainText('World English has Romans 16:25-27 at Romans 14:24-26.')
  await expect(button('Close')).toBeInViewport({ ratio: 1 })
  await picture(page, 'list')
  await page.locator('.missing-verses select').selectOption({ label: 'World English Bible Updated' })
  await expect(list).toHaveCount(4)
  await button('Acts 8:37').click()
  await expect(page.locator('.reading-pane__title')).toHaveText('Acts 8')
  await expect(column('KJV').locator('[data-verse-key="44.8.37"]')).toBeInViewport()
  await expect(column('Berean').getByText('Not in this translation')).toBeInViewport()
})

test('the ticks are there the next time', async () => {
  await tick(/American/, false)
  await tick(/World English/, false)
  await app.close()
  await launch()
  await expect(compare()).toHaveText('Compare: Berean ▾')
  await expect.poll(() => names(page)).toEqual(['KJV', 'Berean'])
})
```

- [ ] **Step 2:** `npx electron-vite build`, then `npx playwright test e2e/compare.spec.ts`. All 7 pass. Look at every picture it takes.
- [ ] **Step 3: Prove it can fail:** in `KeepPlace.tsx` return null from `getSnapshotBeforeUpdate`, build, see the first test fail, put it back and build again.
- [ ] **Step 4:** Commit: `test(compare translations): the real app`.

### Task 5: Help and the full checks

**Files:** Modify `src/renderer/src/control/HelpPanel.tsx`, `README.md`, `src/shared/releaseNotes.ts`.

- [ ] **Step 1: The help, the README and the release notes** (`date` is the day the installer is built)

```diff
--- a/src/renderer/src/control/HelpPanel.tsx
+++ b/src/renderer/src/control/HelpPanel.tsx
@@ -144,4 +144,34 @@
         </p>
 
+        <h3>Comparing translations</h3>
+        <p>
+          <strong>Compare</strong>, above the text, puts other translations beside the King James Version, each verse level with its
+          partners: the American Standard Version (1901), the World English Bible and the Berean Standard Bible.
+        </p>
+        <ul>
+          <li>
+            Click <strong>Compare</strong> and tick the ones you want. Your ticks are remembered. Untick them all to go back to the King
+            James Version alone.
+          </li>
+          <li>
+            With <strong>The class sees them too</strong> ticked, the display shows the same columns: at once with{' '}
+            <strong>Follow</strong> ticked, or when you click <strong>Send to display</strong>. Untick it to compare on your own. One
+            other translation is easiest to read from the back of the room.
+          </li>
+          <li>
+            Strong&apos;s, highlights, notes, search, audio and printing work with the King James Version. In the other columns you can
+            drag over words and copy them.
+          </li>
+          <li>
+            Where a translation leaves a verse out, its place says &ldquo;Not in this translation&rdquo;.{' '}
+            <strong>Verses not in a translation…</strong>, in the same menu, lists them all. Click one to open its chapter.
+          </li>
+        </ul>
+        <p className="muted">
+          All three are in the public domain and come from eBible.org; see TRANSLATIONS-SOURCES.txt beside the program. &ldquo;World
+          English Bible&rdquo; is a trademark of eBible.org. Only its text marks the words of Jesus in red, as the King James Version
+          here does.
+        </p>
+
         <h3>Typing verses</h3>
         {watch('typing')}
```

```diff
--- a/README.md
+++ b/README.md
@@ -43,4 +43,5 @@
 - **Maps**: 81 Bible maps (Biblica Open Bible Maps and G. A. Smith's 1915 atlas). The maps for the chapter you are reading are listed first; open one in a tab, zoom and drag, and send it to the display. See `MAPS-LICENSE.txt` for their terms. To rebuild the map pictures: `npm run import-maps`.
 - **Harmony**: the life of Christ in order, with what each Gospel tells of an event side by side, for you or on the display. The order is that of A. T. Robertson's harmony of 1922, public domain (see `HARMONY-SOURCE.txt`); the titles are the app's own, in `data/harmony/titles.txt`. After changing one, or to rebuild it, put Project Gutenberg's `pg36264.txt` in `data/source/harmony/` and run `npm run import-harmony`.
+- **Compare**, above the text: the American Standard Version, the World English Bible and the Berean Standard Bible beside the King James Version, each verse level with its partners, for you and, if you like, the class. **Verses not in a translation…** in its menu lists the verses the others do not have. All three are public domain, from eBible.org (see `TRANSLATIONS-SOURCES.txt`). To rebuild them, unzip `eng-asv_usfm.zip`, `engwebp_usfm.zip` and `engbsb_usfm.zip` into folders of those names in `data/source/translations/` and run `npm run import-translations`.
 - Highlight: drag across words, then pick a color in the toolbar that pops up. **Remove highlight** clears the selected part.
 - Right-click the text to **Save verse list…** (re-importable), **Save verse text…** (full text), **Print…**, **Add to Recent**, or **Clear** the selected verses.
```

```diff
--- a/src/shared/releaseNotes.ts
+++ b/src/shared/releaseNotes.ts
@@ -9,4 +9,13 @@
 export const RELEASE_NOTES: ReleaseNote[] = [
   {
+    version: '0.1.40',
+    date: '2026-12-26',
+    changes: [
+      'Compare translations: click Compare above the text to read the American Standard Version, the World English Bible or the Berean Standard Bible beside the King James Version, verse by verse.',
+      'The class can see the same columns on the display, or you can compare on your own.',
+      'Verses not in a translation, in the Compare menu, lists every verse of the King James Version that the others leave out. Click one to open it, or copy the list.',
+    ],
+  },
+  {
     version: '0.1.39',
     date: '2026-12-26',
```

- [ ] **Step 2: Full checks.** Side by side: `npm run typecheck`, `npm test`, `npm run check-translations`, `npx electron-vite build`. Then, each with its own `--output` folder and `--reporter=line`: side by side `lessons`, `verse-audio`, `compare`, and the other specs; afterwards `popouts` alone. Expected: 1,787 unit tests and 80 real app tests pass.
- [ ] **Step 3:** Commit: `docs(compare translations): help, README and release notes`.
- [ ] **Step 4:** Start the app for the user on a test profile and let them try it before any installer is built or anything is pushed.
