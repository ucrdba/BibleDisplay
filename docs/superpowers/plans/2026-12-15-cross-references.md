# Cross-references Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the OpenBible.info cross-references of the verse last clicked or shown, ranked by votes, in a Study-column section; clicking one opens it in the reading pane and **+** adds it to the selection.

**Architecture:** A build-time import adds a `cross_refs` table to `resources/bible.db`. `BibleDb.crossRefs()` returns one verse's references with their KJV text, already ordered; one IPC call brings them to the study window, where `useCrossRefs` loads them for the chosen verse and `CrossRefsPanel` lists them. A check script guards the build.

**Tech Stack:** Electron 44 + electron-vite, React 19, TypeScript, better-sqlite3, Vitest (jsdom for renderer tests), esbuild for data scripts.

**Spec:** `docs/superpowers/specs/2026-12-15-cross-references-design.md`

## Global Constraints

- Source: OpenBible.info cross references, CC BY 4.0; credit "Cross references: OpenBible.info (CC BY)" in the panel, Help and `CROSSREFS-LICENSE.txt`.
- The source file lives at `data/source/crossrefs/cross_references.txt` (git-ignored); the import writes table `cross_refs` into `resources/bible.db` and must never change verse text.
- Import rules: drop votes ≤ 0; drop rows with a from-verse or target start/end not in the KJV; drop references to their own from-verse; drop ranges that run into another book; merge duplicates keeping the higher votes; more than 10 unreadable lines fails the import.
- Order: votes descending, then target book, chapter, verse, end chapter, end verse ascending.
- The panel shows the first 10, then **Show all (n)** / **Show fewer**; it follows the verse last clicked (reading-pane verse number or Browse verse) or the first verse shown by Show.
- Clicking a reference never changes the selection; **+** adds the target to the selection as picking verses would.
- `npm run dist` must run `npm run check-crossrefs` after `npm run check-audio`.
- Code style: no semicolons, single quotes, 2-space indent, about 130 columns; keep each file's line endings.
- Tests: `npm test -- <files>`; full suite `npm test`; `npm run typecheck`.
- Never add `.idea/` or `commands.txt`. Never run `npm run dist` unless the user asks. Commits end with a `Co-Authored-By:` trailer naming the model that wrote them.

## File Structure

| File | Responsibility |
|---|---|
| `data/lib/crossrefs/buildCrossRefs.ts` (new) | Parse OpenBible lines, apply the import rules, write `cross_refs` |
| `data/import-crossrefs.ts` (new) | Developer script: read the source file, build, print the report |
| `src/shared/crossRefs.ts` (new) | `CrossRef` type, `toVerseRef` (validates an IPC argument), `CROSSREFS_SHOWN` |
| `src/shared/parser.ts` | Export `spanLabel(span)` (the usual reference label) |
| `src/main/bibleDb.ts` | `hasCrossRefs`, `crossRefs(verse)`, `crossRefCount()` |
| `data/lib/crossrefs/checkCrossRefs.ts` (new) + `scripts/check-crossrefs.ts` (new) | The build check |
| `src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts`, `src/main/ipc.ts` | `getCrossRefs` |
| `src/renderer/src/control/useCrossRefs.ts` (new) | Loads the chosen verse's references; ignores late answers |
| `src/renderer/src/control/CrossRefsPanel.tsx` (new) | The list, Show all, empty/error states, credit |
| `src/renderer/src/control/useSelection.ts` | `add(passage)` |
| `src/shared/panels.ts`, `src/main/userDb.ts` | The new foldable section `crossrefs` |
| `src/renderer/src/control/ControlScreen.tsx`, `control.css` | Wiring and styles |
| `src/renderer/src/control/HelpPanel.tsx`, `README.md`, `CROSSREFS-LICENSE.txt`, `package.json` | Docs, credit and packaging |

---

### Task 1: Import rules and the `cross_refs` table

**Files:**
- Create: `data/lib/crossrefs/buildCrossRefs.ts`, `data/import-crossrefs.ts`
- Modify: `package.json` (script `import-crossrefs`)
- Test: `tests/data/buildCrossRefs.test.ts`

**Interfaces:**
- Consumes: `BOOKS` (`src/shared/books.ts`, each with `id` and `osis`); `verseChecksum(db)` from `data/lib/strongs/buildStrongs.ts`; `makeFixtureBible()` (`tests/helpers/fixtureBible.ts`: John 3:16, 3:17, 3:18, 4:1 and Mark 3:3).
- Produces: table `cross_refs (from_book, from_chapter, from_verse, to_book, to_chapter, to_verse, to_end_chapter, to_end_verse, votes)` with index `cross_refs_from`; `parseCrossRefLine(line)`; `buildCrossRefs(dbPath, text): CrossRefReport`; `CrossRefBuildError`; `MAX_UNREADABLE = 10`.

- [ ] **Step 1: Write the failing test** — `tests/data/buildCrossRefs.test.ts`

```ts
import Database from 'better-sqlite3'
import { describe, expect, it } from 'vitest'
import { buildCrossRefs, CrossRefBuildError, parseCrossRefLine } from '../../data/lib/crossrefs/buildCrossRefs'
import { verseChecksum } from '../../data/lib/strongs/buildStrongs'
import { makeFixtureBible } from '../helpers/fixtureBible'

const HEADER = 'From Verse\tTo Verse\tVotes\t#www.openbible.info CC-BY 2026-12-14'

const rows = (path: string) => {
  const db = new Database(path, { readonly: true })
  try {
    return db
      .prepare(
        `SELECT from_book || '.' || from_chapter || '.' || from_verse AS f,
                to_book || '.' || to_chapter || '.' || to_verse || '-' || to_end_chapter || '.' || to_end_verse AS t, votes
         FROM cross_refs ORDER BY f, t`,
      )
      .all()
  } finally {
    db.close()
  }
}

describe('parseCrossRefLine', () => {
  it('reads a verse and a range', () => {
    expect(parseCrossRefLine('John.3.16\tJohn.3.17\t50')).toEqual({
      kind: 'row',
      row: { from: { book: 43, chapter: 3, verse: 16 }, to: { book: 43, chapter: 3, verse: 17 }, toEnd: { book: 43, chapter: 3, verse: 17 }, votes: 50 },
    })
    expect(parseCrossRefLine('Matt.5.48\tMatt.5.48-Matt.6.1\t3')).toMatchObject({
      kind: 'row',
      row: { to: { book: 40, chapter: 5, verse: 48 }, toEnd: { book: 40, chapter: 6, verse: 1 } },
    })
  })

  it('sorts out the lines it leaves out', () => {
    expect(parseCrossRefLine('John.3.16\tMark.3.3\t0')).toEqual({ kind: 'skip', reason: 'votes' })
    expect(parseCrossRefLine('John.3.16\tMark.3.3\t-2')).toEqual({ kind: 'skip', reason: 'votes' })
    expect(parseCrossRefLine('Isa.44.28\t2Chr.36.22-Ezra.1.3\t13')).toEqual({ kind: 'skip', reason: 'books' })
    for (const bad of ['nonsense', 'John.3.16\tJohn.3.17', 'John.3.16\tJohn.3.17\tmany', 'Jhn.3.16\tJohn.3.17\t5', 'John.3.18\tJohn.3.17-John.3.16\t5']) {
      expect(parseCrossRefLine(bad)).toEqual({ kind: 'unreadable' })
    }
  })
})

describe('buildCrossRefs', () => {
  it('keeps the good rows, drops the rest, and leaves the verse text alone', () => {
    const path = makeFixtureBible()
    const db = new Database(path)
    const before = verseChecksum(db)
    db.close()
    const text = [
      HEADER,
      'John.3.16\tJohn.3.17\t50',
      'John.3.16\tJohn.3.18-John.4.1\t80',
      'John.3.16\tMark.3.3\t0',
      'John.3.16\tRom.5.8\t1003',
      'John.3.16\tJohn.3.16\t9',
      'John.3.17\tJohn.3.16\t5',
      'John.3.17\tJohn.3.16\t7',
      'John.3.17\tMark.3.3-John.3.16\t4',
      'John.3.18\tMark.3.3\t2',
      'garbage',
      '',
    ].join('\r\n')

    const report = buildCrossRefs(path, text)

    expect(report).toEqual({ read: 10, kept: 4, unreadable: 1, noVotes: 1, crossBook: 1, notInKjv: 1, selfRefs: 1, duplicates: 1 })
    expect(rows(path)).toEqual([
      { f: '43.3.16', t: '43.3.17-3.17', votes: 50 },
      { f: '43.3.16', t: '43.3.18-4.1', votes: 80 },
      { f: '43.3.17', t: '43.3.16-3.16', votes: 7 },
      { f: '43.3.18', t: '41.3.3-3.3', votes: 2 },
    ])
    const after = new Database(path)
    expect(verseChecksum(after)).toEqual(before)
    after.close()
  })

  it('replaces the table when run again', () => {
    const path = makeFixtureBible()
    buildCrossRefs(path, `${HEADER}\nJohn.3.16\tJohn.3.17\t50`)
    buildCrossRefs(path, `${HEADER}\nJohn.3.17\tJohn.3.18\t9`)
    expect(rows(path)).toEqual([{ f: '43.3.17', t: '43.3.18-3.18', votes: 9 }])
  })

  it('refuses a file with more than 10 unreadable lines', () => {
    const path = makeFixtureBible()
    const text = [HEADER, ...Array.from({ length: 11 }, () => 'garbage')].join('\n')
    expect(() => buildCrossRefs(path, text)).toThrow(CrossRefBuildError)
    expect(() => buildCrossRefs(path, text)).toThrow(/11 lines could not be read/)
  })
})
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npm test -- tests/data/buildCrossRefs.test.ts`
Expected: FAIL — the module does not exist.

- [ ] **Step 3: Write `data/lib/crossrefs/buildCrossRefs.ts`**

```ts
import Database from 'better-sqlite3'
import { BOOKS } from '../../../src/shared/books'
import { verseChecksum } from '../strongs/buildStrongs'

export interface Point {
  book: number
  chapter: number
  verse: number
}

export interface CrossRefRow {
  from: Point
  to: Point
  toEnd: Point
  votes: number
}

export type LineResult = { kind: 'row'; row: CrossRefRow } | { kind: 'skip'; reason: 'votes' | 'books' } | { kind: 'unreadable' }

export interface CrossRefReport {
  /** Lines after the header, blank lines not counted. */
  read: number
  kept: number
  unreadable: number
  noVotes: number
  crossBook: number
  notInKjv: number
  selfRefs: number
  duplicates: number
}

export class CrossRefBuildError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CrossRefBuildError'
  }
}

export const MAX_UNREADABLE = 10

const BOOK_IDS = new Map(BOOKS.map(b => [b.osis, b.id]))
const VERSE_RE = /^(\w+)\.(\d+)\.(\d+)$/

function parseVerse(s: string): Point | null {
  const m = VERSE_RE.exec(s)
  const book = m ? BOOK_IDS.get(m[1]) : undefined
  if (!m || book === undefined) return null
  const chapter = Number(m[2])
  const verse = Number(m[3])
  return chapter >= 1 && verse >= 1 ? { book, chapter, verse } : null
}

const order = (p: Point) => p.chapter * 1000 + p.verse

/** One line of OpenBible's cross_references.txt (not the header). */
export function parseCrossRefLine(line: string): LineResult {
  const fields = line.split('\t')
  if (fields.length !== 3 || !/^-?\d+$/.test(fields[2].trim())) return { kind: 'unreadable' }
  const from = parseVerse(fields[0].trim())
  const [startText, endText, extra] = fields[1].trim().split('-')
  const to = parseVerse(startText)
  const toEnd = endText === undefined ? to : parseVerse(endText)
  if (!from || !to || !toEnd || extra !== undefined) return { kind: 'unreadable' }
  const votes = Number(fields[2].trim())
  if (toEnd.book !== to.book) return { kind: 'skip', reason: 'books' }
  if (order(toEnd) < order(to)) return { kind: 'unreadable' }
  if (votes <= 0) return { kind: 'skip', reason: 'votes' }
  return { kind: 'row', row: { from, to, toEnd, votes } }
}

const SCHEMA = `
DROP TABLE IF EXISTS cross_refs;
CREATE TABLE cross_refs (
  from_book INTEGER NOT NULL, from_chapter INTEGER NOT NULL, from_verse INTEGER NOT NULL,
  to_book INTEGER NOT NULL, to_chapter INTEGER NOT NULL, to_verse INTEGER NOT NULL,
  to_end_chapter INTEGER NOT NULL, to_end_verse INTEGER NOT NULL,
  votes INTEGER NOT NULL
);
CREATE INDEX cross_refs_from ON cross_refs (from_book, from_chapter, from_verse);
`

const key = (p: Point) => `${p.book}.${p.chapter}.${p.verse}`

/** Replaces the cross_refs table in the Bible database with the references in `text`. */
export function buildCrossRefs(dbPath: string, text: string): CrossRefReport {
  const report: CrossRefReport = { read: 0, kept: 0, unreadable: 0, noVotes: 0, crossBook: 0, notInKjv: 0, selfRefs: 0, duplicates: 0 }
  const lines = text.split(/\r?\n/)
  if (lines[0]?.startsWith('From Verse')) lines.shift()

  const db = new Database(dbPath)
  try {
    const before = verseChecksum(db)
    const verses = new Set(
      (db.prepare('SELECT book_id, chapter, verse FROM verses').raw().all() as [number, number, number][]).map(([b, c, v]) => `${b}.${c}.${v}`),
    )
    const kept = new Map<string, CrossRefRow>()
    for (const line of lines) {
      if (line.trim() === '') continue
      report.read++
      const r = parseCrossRefLine(line)
      if (r.kind === 'unreadable') report.unreadable++
      else if (r.kind === 'skip') r.reason === 'votes' ? report.noVotes++ : report.crossBook++
      else {
        const { from, to, toEnd } = r.row
        if (![from, to, toEnd].every(p => verses.has(key(p)))) report.notInKjv++
        else if (key(to) === key(from) && key(toEnd) === key(from)) report.selfRefs++
        else {
          const id = `${key(from)}>${key(to)}-${key(toEnd)}`
          const old = kept.get(id)
          if (old) {
            report.duplicates++
            if (r.row.votes > old.votes) kept.set(id, r.row)
          } else kept.set(id, r.row)
        }
      }
    }
    if (report.unreadable > MAX_UNREADABLE) {
      throw new CrossRefBuildError(`${report.unreadable} lines could not be read (at most ${MAX_UNREADABLE} may be). Is this OpenBible's cross_references.txt?`)
    }

    const insert = db.prepare('INSERT INTO cross_refs VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    db.transaction(() => {
      db.exec(SCHEMA)
      for (const { from, to, toEnd, votes } of kept.values()) {
        insert.run(from.book, from.chapter, from.verse, to.book, to.chapter, to.verse, toEnd.chapter, toEnd.verse, votes)
      }
    })()
    report.kept = kept.size

    const after = verseChecksum(db)
    if (after.sha256 !== before.sha256 || after.count !== before.count) throw new CrossRefBuildError('The verse text changed during the import')
    return report
  } finally {
    db.close()
  }
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npm test -- tests/data/buildCrossRefs.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Write `data/import-crossrefs.ts`**

```ts
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildCrossRefs } from './lib/crossrefs/buildCrossRefs'

const SOURCE = join(process.cwd(), 'data', 'source', 'crossrefs', 'cross_references.txt')
const DB = join(process.cwd(), 'resources', 'bible.db')

for (const path of [SOURCE, DB]) {
  if (!existsSync(path)) {
    console.error(`Not found: ${path}`)
    if (path === SOURCE) console.error('Download https://a.openbible.info/data/cross-references.zip and unpack it into data/source/crossrefs/')
    process.exit(1)
  }
}

try {
  const r = buildCrossRefs(DB, readFileSync(SOURCE, 'utf8'))
  console.log(`Read ${r.read} references; kept ${r.kept}.`)
  console.log(
    `Left out: ${r.noVotes} with no positive votes, ${r.notInKjv} with a verse the KJV lacks, ${r.crossBook} running into another book, ` +
      `${r.selfRefs} pointing to their own verse, ${r.duplicates} duplicates, ${r.unreadable} unreadable.`,
  )
  console.log(`Wrote cross-references to ${DB}`)
} catch (e) {
  console.error((e as Error).message)
  process.exit(1)
}
```

- [ ] **Step 6: Add the script to `package.json`** (after `"import-strongs"`, same form)

```json
    "import-crossrefs": "esbuild data/import-crossrefs.ts --bundle --platform=node --format=cjs --external:better-sqlite3 --outfile=out/import-crossrefs.cjs && cross-env ELECTRON_RUN_AS_NODE=1 electron out/import-crossrefs.cjs",
```

- [ ] **Step 7: Check the script builds** (do not run it — the real import is Task 7)

Run: `npx esbuild data/import-crossrefs.ts --bundle --platform=node --format=cjs --external:better-sqlite3 --outfile=out/import-crossrefs.cjs`
Expected: builds without errors.

- [ ] **Step 8: Typecheck, full tests, commit**

Run: `npm run typecheck` and `npm test`. Expected: clean, all pass.

```bash
git add data/lib/crossrefs/buildCrossRefs.ts data/import-crossrefs.ts package.json tests/data/buildCrossRefs.test.ts
git commit -m "feat: import OpenBible cross-references into the Bible database"
```

---

### Task 2: Reading cross-references, and the build check

**Files:**
- Create: `src/shared/crossRefs.ts`, `data/lib/crossrefs/checkCrossRefs.ts`, `scripts/check-crossrefs.ts`
- Modify: `src/shared/parser.ts` (export `spanLabel`), `src/main/bibleDb.ts`, `package.json` (script `check-crossrefs`, `dist`)
- Test: `tests/shared/crossRefs.test.ts`, `tests/main/bibleDbCrossRefs.test.ts`, `tests/data/checkCrossRefs.test.ts`

**Interfaces:**
- Consumes: `buildCrossRefs` (Task 1); `BibleDb.open`; `makeFixtureBible()`; `VerseSpan` (`src/shared/types.ts`); `VerseRef` (`src/shared/pickerSelection.ts`); `bookById`.
- Produces:
  - `src/shared/crossRefs.ts`: `interface CrossRef { target: VerseSpan; text: string }`; `CROSSREFS_SHOWN = 10`; `toVerseRef(raw: unknown): VerseRef | null`.
  - `src/shared/parser.ts`: `spanLabel(span: VerseSpan): string` ("Romans 5:8", "1 John 4:9-10", "Matthew 5:48-6:1").
  - `BibleDb`: `readonly hasCrossRefs: boolean`; `crossRefs(v: VerseRef): CrossRef[] | null` (null when the table is missing); `crossRefCount(): number`.
  - `checkCrossRefs(dbPath, expect?): string[]` (problems; empty when good) and `CROSSREF_EXPECTATIONS`.

- [ ] **Step 1: Write the failing tests**

`tests/shared/crossRefs.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { toVerseRef } from '../../src/shared/crossRefs'
import { spanLabel } from '../../src/shared/parser'

describe('spanLabel', () => {
  it('writes a verse, a range and a range into the next chapter', () => {
    expect(spanLabel({ bookId: 45, startChapter: 5, startVerse: 8, endChapter: 5, endVerse: 8 })).toBe('Romans 5:8')
    expect(spanLabel({ bookId: 62, startChapter: 4, startVerse: 9, endChapter: 4, endVerse: 10 })).toBe('1 John 4:9-10')
    expect(spanLabel({ bookId: 40, startChapter: 5, startVerse: 48, endChapter: 6, endVerse: 1 })).toBe('Matthew 5:48-6:1')
  })
})

describe('toVerseRef', () => {
  it('accepts a real book, chapter and verse number', () => {
    expect(toVerseRef({ bookId: 43, chapter: 3, verse: 16 })).toEqual({ bookId: 43, chapter: 3, verse: 16 })
  })

  it('refuses anything else', () => {
    for (const bad of [null, 'John 3:16', { bookId: 0, chapter: 1, verse: 1 }, { bookId: 67, chapter: 1, verse: 1 },
      { bookId: 43, chapter: 22, verse: 1 }, { bookId: 43, chapter: 3, verse: 0 }, { bookId: 43, chapter: 3.5, verse: 1 }, { bookId: 43, chapter: 3 }]) {
      expect(toVerseRef(bad)).toBeNull()
    }
  })
})
```

`tests/main/bibleDbCrossRefs.test.ts`:

```ts
import Database from 'better-sqlite3'
import { afterEach, describe, expect, it } from 'vitest'
import { buildCrossRefs } from '../../data/lib/crossrefs/buildCrossRefs'
import { BibleDb } from '../../src/main/bibleDb'
import { JOHN_3_16, makeFixtureBible } from '../helpers/fixtureBible'

let db: BibleDb | null = null
afterEach(() => {
  db?.close()
  db = null
})

const withRefs = (lines: string[]) => {
  const path = makeFixtureBible()
  buildCrossRefs(path, lines.join('\n'))
  return path
}

describe('BibleDb.crossRefs', () => {
  it('lists a verse’s references, most votes first, ties in Bible order, with their text', () => {
    db = BibleDb.open(
      withRefs(['John.3.17\tMark.3.3\t5', 'John.3.17\tJohn.4.1\t5', 'John.3.17\tJohn.3.16\t9', 'John.3.17\tJohn.3.18-John.4.1\t5']),
    )
    expect(db.hasCrossRefs).toBe(true)
    const refs = db.crossRefs({ bookId: 43, chapter: 3, verse: 17 })!
    expect(refs.map(r => `${r.target.bookId} ${r.target.startChapter}:${r.target.startVerse}-${r.target.endChapter}:${r.target.endVerse}`)).toEqual([
      '43 3:16-3:16',
      '41 3:3-3:3',
      '43 3:18-4:1',
      '43 4:1-4:1',
    ])
    expect(refs[0].text).toBe(JOHN_3_16)
    expect(refs[2].text).toBe('He that believeth on him is not condemned. When therefore the Lord knew how the Pharisees had heard.')
    expect(db.crossRefCount()).toBe(4)
  })

  it('gives an empty list for a verse with none', () => {
    db = BibleDb.open(withRefs(['John.3.17\tJohn.3.16\t9']))
    expect(db.crossRefs({ bookId: 41, chapter: 3, verse: 3 })).toEqual([])
  })

  it('gives null when the Bible database has no cross-references', () => {
    db = BibleDb.open(makeFixtureBible())
    expect(db.hasCrossRefs).toBe(false)
    expect(db.crossRefs({ bookId: 43, chapter: 3, verse: 16 })).toBeNull()
    expect(db.crossRefCount()).toBe(0)
  })

  it('still opens a database whose table was dropped', () => {
    const path = withRefs(['John.3.17\tJohn.3.16\t9'])
    const raw = new Database(path)
    raw.exec('DROP TABLE cross_refs')
    raw.close()
    db = BibleDb.open(path)
    expect(db.crossRefs({ bookId: 43, chapter: 3, verse: 17 })).toBeNull()
  })
})
```

`tests/data/checkCrossRefs.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { buildCrossRefs } from '../../data/lib/crossrefs/buildCrossRefs'
import { checkCrossRefs, type CrossRefExpectations } from '../../data/lib/crossrefs/checkCrossRefs'
import { makeFixtureBible } from '../helpers/fixtureBible'

const EXPECT: CrossRefExpectations = {
  minRows: 1,
  first: { from: { bookId: 43, chapter: 3, verse: 16 }, label: 'John 3:17' },
  contains: { from: { bookId: 43, chapter: 3, verse: 18 }, label: 'Mark 3:3' },
}

const bible = (lines: string[]) => {
  const path = makeFixtureBible()
  if (lines.length > 0) buildCrossRefs(path, lines.join('\n'))
  return path
}

describe('checkCrossRefs', () => {
  it('passes a good table', () => {
    expect(checkCrossRefs(bible(['John.3.16\tJohn.3.17\t50', 'John.3.16\tJohn.3.18\t9', 'John.3.18\tMark.3.3\t2']), EXPECT)).toEqual([])
  })

  it('names each problem', () => {
    expect(checkCrossRefs(bible([]), EXPECT)).toEqual(['There are no cross-references in the Bible database. Run: npm run import-crossrefs'])
    expect(checkCrossRefs(bible(['John.3.16\tJohn.3.18\t50', 'John.3.16\tJohn.3.17\t9']), EXPECT)).toEqual([
      'John 3:16 should list John 3:17 first, but lists John 3:18.',
      'John 3:18 should list Mark 3:3.',
    ])
    expect(checkCrossRefs(bible(['John.3.16\tJohn.3.17\t50']), EXPECT)).toEqual([
      'Only 1 cross-references; expected more than 1.',
      'John 3:18 should list Mark 3:3.',
    ])
  })
})
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm test -- tests/shared/crossRefs.test.ts tests/main/bibleDbCrossRefs.test.ts tests/data/checkCrossRefs.test.ts`
Expected: FAIL — modules and methods do not exist.

- [ ] **Step 3: Export `spanLabel` from `src/shared/parser.ts`**

Next to `formatLabel` (which stays as it is), add — importing `bookById` from `./books` and `VerseSpan` from `./types` if the file does not already:

```ts
/** The usual reference label for a passage: "Romans 5:8", "1 John 4:9-10", "Matthew 5:48-6:1". */
export function spanLabel(s: VerseSpan): string {
  return formatLabel(bookById(s.bookId), s.startChapter, s.startVerse, s.endChapter, s.endVerse, false)
}
```

- [ ] **Step 4: Write `src/shared/crossRefs.ts`**

```ts
import { BOOKS } from './books'
import type { VerseRef } from './pickerSelection'
import type { VerseSpan } from './types'

/** One cross-reference: the passage it points to and that passage's KJV text. */
export interface CrossRef {
  target: VerseSpan
  text: string
}

/** How many the panel lists before "Show all". */
export const CROSSREFS_SHOWN = 10

const whole = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1

/** A verse sent over IPC: a real book and chapter and a verse number from 1, or null. */
export function toVerseRef(raw: unknown): VerseRef | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { bookId, chapter, verse } = raw as Record<string, unknown>
  if (!whole(bookId) || !whole(chapter) || !whole(verse) || bookId > BOOKS.length) return null
  if (chapter > BOOKS[bookId - 1].chapters) return null
  return { bookId, chapter, verse }
}
```

- [ ] **Step 5: Add cross-references to `src/main/bibleDb.ts`**

Change the constructor and `open` so the class knows whether the table exists:

```ts
  private constructor(
    private readonly db: Database.Database,
    readonly hasStrongs: boolean,
    readonly hasCrossRefs: boolean,
  ) {}
```

In `open`, after the Strong's table count:

```ts
      const crossRefs = db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'cross_refs'").get() as { n: number }
      return new BibleDb(db, tables.n === 2, crossRefs.n === 1)
```

Add the methods (and `import type { CrossRef } from '../shared/crossRefs'`, `import type { VerseRef } from '../shared/pickerSelection'`):

```ts
  /** A verse's cross-references, most votes first; null when this database has none. */
  crossRefs(v: VerseRef): CrossRef[] | null {
    if (!this.hasCrossRefs) return null
    const rows = this.db
      .prepare(
        `SELECT c.to_book AS b, c.to_chapter AS sc, c.to_verse AS sv, c.to_end_chapter AS ec, c.to_end_verse AS ev,
           (SELECT group_concat(text, ' ') FROM (
              SELECT t.text FROM verses t
              WHERE t.book_id = c.to_book AND t.chapter * 1000 + t.verse BETWEEN c.to_chapter * 1000 + c.to_verse AND c.to_end_chapter * 1000 + c.to_end_verse
              ORDER BY t.chapter, t.verse)) AS text
         FROM cross_refs c
         WHERE c.from_book = ? AND c.from_chapter = ? AND c.from_verse = ?
         ORDER BY c.votes DESC, c.to_book, c.to_chapter, c.to_verse, c.to_end_chapter, c.to_end_verse`,
      )
      .all(v.bookId, v.chapter, v.verse) as { b: number; sc: number; sv: number; ec: number; ev: number; text: string | null }[]
    return rows.map(r => ({
      target: { bookId: r.b, startChapter: r.sc, startVerse: r.sv, endChapter: r.ec, endVerse: r.ev },
      text: r.text ?? '',
    }))
  }

  crossRefCount(): number {
    if (!this.hasCrossRefs) return 0
    return (this.db.prepare('SELECT count(*) AS n FROM cross_refs').get() as { n: number }).n
  }
```

- [ ] **Step 6: Write `data/lib/crossrefs/checkCrossRefs.ts`**

```ts
import { BibleDb } from '../../../src/main/bibleDb'
import { spanLabel } from '../../../src/shared/parser'
import type { VerseRef } from '../../../src/shared/pickerSelection'

export interface CrossRefExpectations {
  /** More rows than this. */
  minRows: number
  /** A verse whose first reference must be `label`. */
  first: { from: VerseRef; label: string }
  /** A verse whose references must include `label`. */
  contains: { from: VerseRef; label: string }
}

export const CROSSREF_EXPECTATIONS: CrossRefExpectations = {
  minRows: 300_000,
  first: { from: { bookId: 43, chapter: 3, verse: 16 }, label: 'Romans 5:8' },
  contains: { from: { bookId: 1, chapter: 1, verse: 1 }, label: '2 Peter 3:5' },
}

const verseLabel = (v: VerseRef) => spanLabel({ bookId: v.bookId, startChapter: v.chapter, startVerse: v.verse, endChapter: v.chapter, endVerse: v.verse })

/** What is wrong with the Bible database's cross-references; empty when nothing is. */
export function checkCrossRefs(dbPath: string, expect: CrossRefExpectations = CROSSREF_EXPECTATIONS): string[] {
  const db = BibleDb.open(dbPath)
  try {
    if (!db.hasCrossRefs || db.crossRefCount() === 0) return ['There are no cross-references in the Bible database. Run: npm run import-crossrefs']
    const problems: string[] = []
    const count = db.crossRefCount()
    if (count <= expect.minRows) problems.push(`Only ${count} cross-references; expected more than ${expect.minRows}.`)
    const first = db.crossRefs(expect.first.from)?.[0]
    const firstLabel = first ? spanLabel(first.target) : 'nothing'
    if (firstLabel !== expect.first.label) {
      problems.push(`${verseLabel(expect.first.from)} should list ${expect.first.label} first, but lists ${firstLabel}.`)
    }
    const labels = (db.crossRefs(expect.contains.from) ?? []).map(r => spanLabel(r.target))
    if (!labels.includes(expect.contains.label)) problems.push(`${verseLabel(expect.contains.from)} should list ${expect.contains.label}.`)
    return problems
  } finally {
    db.close()
  }
}
```

- [ ] **Step 7: Write `scripts/check-crossrefs.ts`**

```ts
// Run before building an installer: the Bible database must hold the cross-references.
import { join } from 'node:path'
import { checkCrossRefs } from '../data/lib/crossrefs/checkCrossRefs'

const problems = checkCrossRefs(join(process.cwd(), 'resources', 'bible.db'))
if (problems.length > 0) {
  for (const p of problems) console.error(p)
  process.exit(1)
}
console.log('Cross-references are good.')
```

- [ ] **Step 8: Add the scripts to `package.json`**

After `"check-audio"`:

```json
    "check-crossrefs": "esbuild scripts/check-crossrefs.ts --bundle --platform=node --format=cjs --external:better-sqlite3 --outfile=out/check-crossrefs.cjs && cross-env ELECTRON_RUN_AS_NODE=1 electron out/check-crossrefs.cjs",
```

and change `dist` so the check runs after the audio check (keep the rest of the line as it is):

```json
    "dist": "node scripts/check-maps.mjs && npm run check-audio && npm run check-crossrefs && npm version patch --no-git-tag-version && npm run build && electron-builder --win"
```

- [ ] **Step 9: Run the tests to see them pass**

Run: `npm test -- tests/shared/crossRefs.test.ts tests/main/bibleDbCrossRefs.test.ts tests/data/checkCrossRefs.test.ts tests/main/bibleDb.test.ts`
Expected: PASS.

- [ ] **Step 10: Typecheck, full tests, commit**

Run: `npm run typecheck` and `npm test`. Expected: clean, all pass.

```bash
git add src/shared/crossRefs.ts src/shared/parser.ts src/main/bibleDb.ts data/lib/crossrefs/checkCrossRefs.ts scripts/check-crossrefs.ts package.json tests/shared/crossRefs.test.ts tests/main/bibleDbCrossRefs.test.ts tests/data/checkCrossRefs.test.ts
git commit -m "feat: read a verse's cross-references; check them before building"
```

---

### Task 3: The study window asks for a verse's cross-references

**Files:**
- Create: `src/renderer/src/control/useCrossRefs.ts`
- Modify: `src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts`, `src/main/ipc.ts`, `tests/helpers/fakeControlApi.ts`
- Test: `tests/renderer/useCrossRefs.test.tsx`

**Interfaces:**
- Consumes: `CrossRef`, `toVerseRef` (Task 2); `BibleDb.crossRefs`, `hasCrossRefs` (Task 2); `renderHook`, `settle` (`tests/helpers/renderHook.tsx`); `fakeControlApi` (sets `window.bible`).
- Produces:
  - IPC name `getCrossRefs: 'crossrefs:get'`; `ControlApi.getCrossRefs(verse: VerseRef): Promise<CrossRef[] | null>`; fake default `getCrossRefs: vi.fn(async () => [])`.
  - `useCrossRefs(verse: VerseRef | null): CrossRefsView` with `CrossRefsView = { status: CrossRefsStatus; refs: CrossRef[]; retry(): void }` and `CrossRefsStatus = 'none' | 'loading' | 'ready' | 'missing' | 'error'`.

- [ ] **Step 1: Write the failing test** — `tests/renderer/useCrossRefs.test.tsx`

```tsx
// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useCrossRefs } from '../../src/renderer/src/control/useCrossRefs'
import type { CrossRef } from '../../src/shared/crossRefs'
import type { VerseRef } from '../../src/shared/pickerSelection'
import { fakeControlApi } from '../helpers/fakeControlApi'
import { renderHook, settle } from '../helpers/renderHook'

const J316: VerseRef = { bookId: 43, chapter: 3, verse: 16 }
const J317: VerseRef = { bookId: 43, chapter: 3, verse: 17 }
const ref = (verse: number): CrossRef => ({
  target: { bookId: 45, startChapter: 5, startVerse: verse, endChapter: 5, endVerse: verse },
  text: `Romans 5:${verse} text`,
})

type Hooked = ReturnType<typeof useCrossRefs> & { choose(v: VerseRef | null): void }
let hook: { current: Hooked; unmount(): void } | null = null
afterEach(() => hook?.unmount())

/** Runs the hook with the verse in state, so a test can choose another verse. */
function run(initial: VerseRef | null) {
  hook = renderHook(() => {
    const [verse, choose] = useState(initial)
    return { ...useCrossRefs(verse), choose }
  })
}

describe('useCrossRefs', () => {
  it('has nothing to show before a verse is chosen', () => {
    fakeControlApi()
    run(null)
    expect(hook!.current.status).toBe('none')
  })

  it("loads the verse's references", async () => {
    const api = fakeControlApi({ getCrossRefs: vi.fn(async () => [ref(8)]) })
    run(J316)
    expect(hook!.current.status).toBe('loading')
    await settle()
    expect(api.getCrossRefs).toHaveBeenCalledWith(J316)
    expect(hook!.current).toMatchObject({ status: 'ready', refs: [ref(8)] })
  })

  it('says when the Bible database has none, and when the lookup fails, and can try again', async () => {
    fakeControlApi({ getCrossRefs: vi.fn(async () => null) })
    run(J316)
    await settle()
    expect(hook!.current.status).toBe('missing')
    hook!.unmount()

    const getCrossRefs = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce([ref(8)])
    fakeControlApi({ getCrossRefs })
    run(J316)
    await settle()
    expect(hook!.current.status).toBe('error')
    await settle(() => hook!.current.retry())
    expect(hook!.current).toMatchObject({ status: 'ready', refs: [ref(8)] })
  })

  it('ignores an answer for a verse that is no longer chosen', async () => {
    let answerFirst: (r: CrossRef[]) => void = () => {}
    const getCrossRefs = vi
      .fn()
      .mockImplementationOnce(() => new Promise<CrossRef[]>(r => (answerFirst = r)))
      .mockImplementationOnce(async () => [ref(9)])
    fakeControlApi({ getCrossRefs })
    run(J316)
    await settle(() => hook!.current.choose(J317))
    await settle(() => answerFirst([ref(8)]))
    expect(hook!.current).toMatchObject({ status: 'ready', refs: [ref(9)] })
  })
})
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npm test -- tests/renderer/useCrossRefs.test.tsx`
Expected: FAIL — the module does not exist.

- [ ] **Step 3: Add the IPC call**

`src/shared/ipc.ts`, after `getStrongsEntry`:

```ts
  getCrossRefs: 'crossrefs:get',
```

`src/shared/api.ts`: import `type { CrossRef } from './crossRefs'` and `type { VerseRef } from './pickerSelection'`, and add after `getStrongsEntry`:

```ts
  /** The verse's cross-references, most votes first; null when the Bible database has none. */
  getCrossRefs(verse: VerseRef): Promise<CrossRef[] | null>
```

`src/preload/index.ts`, after `getStrongsEntry`:

```ts
    getCrossRefs: verse => ipcRenderer.invoke(IPC.getCrossRefs, verse),
```

`src/main/ipc.ts` (import `toVerseRef` from `../shared/crossRefs`), after the `getStrongsEntry` handler:

```ts
  ipcMain.handle(IPC.getCrossRefs, (_e, raw: unknown) => {
    const verse = toVerseRef(raw)
    if (verse) return ctx.bible.crossRefs(verse)
    return ctx.bible.hasCrossRefs ? [] : null
  })
```

`tests/helpers/fakeControlApi.ts`, after `getStrongsEntry` (import `type CrossRef`):

```ts
    getCrossRefs: vi.fn(async (): Promise<CrossRef[] | null> => []),
```

- [ ] **Step 4: Write `src/renderer/src/control/useCrossRefs.ts`**

```ts
import { useEffect, useState } from 'react'
import type { CrossRef } from '../../../shared/crossRefs'
import type { VerseRef } from '../../../shared/pickerSelection'

export type CrossRefsStatus = 'none' | 'loading' | 'ready' | 'missing' | 'error'

export interface CrossRefsView {
  status: CrossRefsStatus
  refs: CrossRef[]
  retry(): void
}

const EMPTY: CrossRef[] = []

/** The cross-references of the chosen verse. A late answer for an earlier verse is ignored. */
export function useCrossRefs(verse: VerseRef | null): CrossRefsView {
  const [state, setState] = useState<{ status: CrossRefsStatus; refs: CrossRef[] }>({ status: 'none', refs: EMPTY })
  const [attempt, setAttempt] = useState(0)
  const key = verse ? `${verse.bookId}.${verse.chapter}.${verse.verse}` : ''

  useEffect(() => {
    if (!verse) {
      setState({ status: 'none', refs: EMPTY })
      return
    }
    let live = true
    setState({ status: 'loading', refs: EMPTY })
    window.bible.control.getCrossRefs(verse).then(
      refs => live && setState(refs === null ? { status: 'missing', refs: EMPTY } : { status: 'ready', refs }),
      () => live && setState({ status: 'error', refs: EMPTY }),
    )
    return () => {
      live = false
    }
    // The verse is read through its key, so a new object for the same verse does not ask again.
  }, [key, attempt])

  return { ...state, retry: () => setAttempt(n => n + 1) }
}
```

- [ ] **Step 5: Run the test to see it pass**

Run: `npm test -- tests/renderer/useCrossRefs.test.tsx`
Expected: PASS (4 tests).

- [ ] **Step 6: Typecheck, full tests, commit**

Run: `npm run typecheck` and `npm test`. Expected: clean, all pass.

```bash
git add src/shared/ipc.ts src/shared/api.ts src/preload/index.ts src/main/ipc.ts src/renderer/src/control/useCrossRefs.ts tests/helpers/fakeControlApi.ts tests/renderer/useCrossRefs.test.tsx
git commit -m "feat: the study window can ask for a verse's cross-references"
```

---

### Task 4: The Cross-references panel

**Files:**
- Create: `src/renderer/src/control/CrossRefsPanel.tsx`
- Modify: `src/renderer/src/control/control.css`
- Test: `tests/renderer/CrossRefsPanel.test.tsx`

**Interfaces:**
- Consumes: `CrossRef`, `CROSSREFS_SHOWN` (Task 2); `spanLabel` (Task 2); `CrossRefsView` (Task 3); `VerseRef`; `VerseSpan`.
- Produces: `CrossRefsPanel` with props `{ verse: VerseRef | null; view: CrossRefsView; onOpen(target: VerseSpan): void; onAdd(target: VerseSpan): void }`; `CROSSREFS_SOURCE = 'https://www.openbible.info/labs/cross-references/'`.

- [ ] **Step 1: Write the failing test** — `tests/renderer/CrossRefsPanel.test.tsx`

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CrossRefsPanel } from '../../src/renderer/src/control/CrossRefsPanel'
import type { CrossRefsView } from '../../src/renderer/src/control/useCrossRefs'
import type { CrossRef } from '../../src/shared/crossRefs'
import type { VerseRef } from '../../src/shared/pickerSelection'

let root: Root
let host: HTMLDivElement
const onOpen = vi.fn()
const onAdd = vi.fn()
const retry = vi.fn()

const J316: VerseRef = { bookId: 43, chapter: 3, verse: 16 }
const ref = (chapter: number, verse: number, endVerse = verse): CrossRef => ({
  target: { bookId: 45, startChapter: chapter, startVerse: verse, endChapter: chapter, endVerse },
  text: `Text of Romans ${chapter}:${verse}`,
})
const MANY = Array.from({ length: 23 }, (_, i) => ref(5, i + 1))

function render(verse: VerseRef | null, view: Partial<CrossRefsView>) {
  act(() =>
    root.render(<CrossRefsPanel verse={verse} view={{ status: 'ready', refs: [], retry, ...view }} onOpen={onOpen} onAdd={onAdd} />),
  )
}
const rows = () => [...host.querySelectorAll('.crossrefs__item')]
const button = (label: string) =>
  [...host.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent === label || b.getAttribute('aria-label') === label)
const click = (el: Element | undefined) => act(() => void el!.dispatchEvent(new MouseEvent('click', { bubbles: true })))

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  for (const f of [onOpen, onAdd, retry]) f.mockClear()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('CrossRefsPanel', () => {
  it('lists the first 10 with their text, then all of them, then 10 again', () => {
    render(J316, { refs: MANY })
    expect(host.querySelector('.crossrefs__title')!.textContent).toBe('Cross-references: John 3:16')
    expect(rows()).toHaveLength(10)
    expect(rows()[0].querySelector('.crossrefs__ref')!.textContent).toBe('Romans 5:1')
    expect(rows()[0].querySelector('.crossrefs__text')!.textContent).toBe('Text of Romans 5:1')
    expect(rows()[0].querySelector<HTMLElement>('.crossrefs__open')!.title).toBe('Text of Romans 5:1')
    click(button('Show all (23)'))
    expect(rows()).toHaveLength(23)
    click(button('Show fewer'))
    expect(rows()).toHaveLength(10)
  })

  it('goes back to 10 when the verse changes', () => {
    render(J316, { refs: MANY })
    click(button('Show all (23)'))
    render({ bookId: 43, chapter: 3, verse: 17 }, { refs: MANY })
    expect(rows()).toHaveLength(10)
  })

  it('opens a reference or adds it to the selection', () => {
    render(J316, { refs: [ref(5, 8), ref(8, 32, 33)] })
    click(rows()[1].querySelector('.crossrefs__open')!)
    expect(onOpen).toHaveBeenCalledWith(ref(8, 32, 33).target)
    click(button('Add Romans 8:32-33 to the selection'))
    expect(onAdd).toHaveBeenCalledWith(ref(8, 32, 33).target)
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('says what to do, or why there is nothing', () => {
    render(null, { status: 'none' })
    expect(host.textContent).toContain('Click a verse number to see its cross-references.')
    render({ bookId: 64, chapter: 1, verse: 14 }, { status: 'ready', refs: [] })
    expect(host.textContent).toContain('No cross-references for 3 John 1:14.')
    render(J316, { status: 'missing' })
    expect(host.textContent).toContain("Cross-references aren't available in this copy.")
    render(J316, { status: 'error' })
    expect(host.textContent).toContain("Couldn't load cross-references.")
    click(button('Retry'))
    expect(retry).toHaveBeenCalled()
  })

  it('credits OpenBible.info', () => {
    render(J316, { refs: [ref(5, 8)] })
    const credit = host.querySelector<HTMLElement>('.crossrefs__credit')!
    expect(credit.textContent).toBe('Cross references: OpenBible.info (CC BY)')
    expect(credit.title).toBe('https://www.openbible.info/labs/cross-references/')
  })
})
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npm test -- tests/renderer/CrossRefsPanel.test.tsx`
Expected: FAIL — the module does not exist.

- [ ] **Step 3: Write `src/renderer/src/control/CrossRefsPanel.tsx`**

```tsx
import { useEffect, useState, type ReactNode } from 'react'
import { CROSSREFS_SHOWN } from '../../../shared/crossRefs'
import { spanLabel } from '../../../shared/parser'
import type { VerseRef } from '../../../shared/pickerSelection'
import type { VerseSpan } from '../../../shared/types'
import type { CrossRefsView } from './useCrossRefs'

export const CROSSREFS_SOURCE = 'https://www.openbible.info/labs/cross-references/'

interface Props {
  /** The verse whose references are listed, or null before one is chosen. */
  verse: VerseRef | null
  view: CrossRefsView
  onOpen(target: VerseSpan): void
  onAdd(target: VerseSpan): void
}

const verseLabel = (v: VerseRef) => spanLabel({ bookId: v.bookId, startChapter: v.chapter, startVerse: v.verse, endChapter: v.chapter, endVerse: v.verse })

export function CrossRefsPanel({ verse, view, onOpen, onAdd }: Props) {
  const [all, setAll] = useState(false)
  const key = verse ? verseLabel(verse) : ''
  useEffect(() => setAll(false), [key])

  let body: ReactNode
  if (!verse) body = <p className="muted">Click a verse number to see its cross-references.</p>
  else if (view.status === 'missing') body = <p className="muted">Cross-references aren't available in this copy.</p>
  else if (view.status === 'error') {
    body = (
      <p className="crossrefs__error">
        Couldn't load cross-references.{' '}
        <button type="button" className="link-btn" onClick={view.retry}>
          Retry
        </button>
      </p>
    )
  } else if (view.status === 'loading' || view.status === 'none') body = <p className="muted">Loading…</p>
  else if (view.refs.length === 0) body = <p className="muted">No cross-references for {key}.</p>
  else {
    const shown = all ? view.refs : view.refs.slice(0, CROSSREFS_SHOWN)
    body = (
      <>
        <ul className="crossrefs__list">
          {shown.map(r => {
            const label = spanLabel(r.target)
            return (
              <li key={label} className="crossrefs__item">
                <button type="button" className="crossrefs__open" title={r.text} onClick={() => onOpen(r.target)}>
                  <span className="crossrefs__ref">{label}</span>
                  <span className="crossrefs__text">{r.text}</span>
                </button>
                <button type="button" className="icon-btn crossrefs__add" aria-label={`Add ${label} to the selection`} title="Add to the selection" onClick={() => onAdd(r.target)}>
                  +
                </button>
              </li>
            )
          })}
        </ul>
        {view.refs.length > CROSSREFS_SHOWN && (
          <button type="button" className="link-btn crossrefs__more" onClick={() => setAll(a => !a)}>
            {all ? 'Show fewer' : `Show all (${view.refs.length})`}
          </button>
        )}
      </>
    )
  }

  return (
    <div className="crossrefs">
      {verse && <h4 className="crossrefs__title">Cross-references: {key}</h4>}
      {body}
      <p className="crossrefs__credit muted" title={CROSSREFS_SOURCE}>
        Cross references: OpenBible.info (CC BY)
      </p>
    </div>
  )
}
```

- [ ] **Step 4: Style it in `src/renderer/src/control/control.css`** (at the end)

```css
.crossrefs__title {
  margin: 0 0 6px;
  font-size: 14px;
}

.crossrefs__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.crossrefs__item {
  display: flex;
  align-items: center;
  gap: 4px;
}

.crossrefs__open {
  display: flex;
  flex: 1;
  min-width: 0;
  gap: 6px;
  padding: 3px 4px;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.crossrefs__open:hover,
.crossrefs__open:focus-visible {
  background: var(--hover);
}

.crossrefs__ref {
  flex-shrink: 0;
  font-weight: 600;
}

.crossrefs__text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--muted);
}

.crossrefs__more {
  margin-top: 4px;
}

.crossrefs__credit {
  margin: 8px 0 0;
  font-size: 12px;
}
```

- [ ] **Step 5: Run the test to see it pass**

Run: `npm test -- tests/renderer/CrossRefsPanel.test.tsx`
Expected: PASS (5 tests).

- [ ] **Step 6: Typecheck, commit**

Run: `npm run typecheck`. Expected: clean.

```bash
git add src/renderer/src/control/CrossRefsPanel.tsx src/renderer/src/control/control.css tests/renderer/CrossRefsPanel.test.tsx
git commit -m "feat: Cross-references panel"
```

---

### Task 5: Cross-references in the study window

**Files:**
- Modify: `src/shared/panels.ts`, `src/main/userDb.ts`, `src/renderer/src/control/useSelection.ts`, `src/renderer/src/control/ControlScreen.tsx`
- Test: `tests/renderer/useSelection.test.tsx` (add a case), `tests/renderer/CrossRefsStudy.test.tsx`

**Interfaces:**
- Consumes: `useCrossRefs` (Task 3); `CrossRefsPanel` (Task 4); `addRange` (`src/shared/pickerSelection.ts`); the study-window helpers (`tests/helpers/studyWindow.tsx`: `openStudyWindow`, `closeStudyWindow`, `find`, `all`, `button`, `click`, `show`, `title`, `passages`); `fakeControlApi`.
- Produces: `Selection.add(passage: Passage): string` (returns the new verse box text, like `pick`); panel name `'crossrefs'` (saved as `crossrefsSectionCollapsed`); in ControlScreen, state `crossRefVerse: VerseRef | null`.

- [ ] **Step 1: Write the failing tests**

Add inside the `describe('useSelection')` block of `tests/renderer/useSelection.test.tsx` (it already defines `index`, `john`, `plain`, `labels`):

```tsx
  it('adds a passage at the end, once', async () => {
    fakeControlApi()
    const h = renderHook(() => useSelection(index))
    await settle(() => h.current.pick(john(16), plain))
    const rom = { bookId: 45, startChapter: 5, startVerse: 8, endChapter: 5, endVerse: 8, whole: false }
    let text = ''
    await settle(() => (text = h.current.add(rom)))
    expect(text).toBe('Joh 3:16, Rom 5:8')
    expect(labels(h)).toEqual(['John 3:16', 'Romans 5:8'])
    await settle(() => (text = h.current.add(rom)))
    expect(text).toBe('Joh 3:16, Rom 5:8')
    expect(labels(h)).toEqual(['John 3:16', 'Romans 5:8'])
  })
```

`tests/renderer/CrossRefsStudy.test.tsx`:

```tsx
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CrossRef } from '../../src/shared/crossRefs'
import type { VerseRef } from '../../src/shared/pickerSelection'
import { all, button, click, closeStudyWindow, find, openStudyWindow, passages, show, title } from '../helpers/studyWindow'
import { settle } from '../helpers/renderHook'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

const ROM_5_8: CrossRef = { target: { bookId: 45, startChapter: 5, startVerse: 8, endChapter: 5, endVerse: 8 }, text: 'But God commendeth his love' }
const refsFor = async (v: VerseRef): Promise<CrossRef[]> => (v.bookId === 43 && v.chapter === 3 && v.verse === 16 ? [ROM_5_8] : [])
const panel = () => find('section[aria-label="Cross-references"]')!
const verseNumber = (key: string) => find(`.reading [data-verse-key="${key}"] .reading__number`)

describe('cross-references in the study window', () => {
  it('follows the verse number you click', async () => {
    const api = await openStudyWindow({ getCrossRefs: vi.fn(refsFor) })
    expect(panel().textContent).toContain('Click a verse number to see its cross-references.')
    await show('John 3')
    await click(verseNumber('43.3.16'))
    expect(api.getCrossRefs).toHaveBeenLastCalledWith({ bookId: 43, chapter: 3, verse: 16 })
    expect(panel().textContent).toContain('Romans 5:8')
  })

  it('follows the first verse of what you show, but not Browse or Prev/Next', async () => {
    const api = await openStudyWindow({ getCrossRefs: vi.fn(refsFor) })
    await show('John 3:16-18')
    expect(api.getCrossRefs).toHaveBeenLastCalledWith({ bookId: 43, chapter: 3, verse: 16 })
    await click(button('Next chapter'))
    expect(title()).toBe('John 4')
    expect(api.getCrossRefs).toHaveBeenLastCalledWith({ bookId: 43, chapter: 3, verse: 16 })
  })

  it('opens a reference without changing the selection or the display', async () => {
    const api = await openStudyWindow({ getCrossRefs: vi.fn(refsFor) })
    await show('John 3:16')
    await click(button('Present ▶'))
    const sent = api.present.mock.calls.length
    await click(panel().querySelector<HTMLElement>('.crossrefs__open'))
    expect(title()).toBe('Romans 5')
    expect(passages()).toEqual(['John 3:16'])
    expect(api.present.mock.calls.length).toBe(sent)
  })

  it('+ adds a reference to the selection, and the display follows', async () => {
    const api = await openStudyWindow({ getCrossRefs: vi.fn(refsFor) })
    await show('John 3:16')
    await click(button('Present ▶'))
    const sent = api.present.mock.calls.length
    await click(panel().querySelector<HTMLElement>('[aria-label="Add Romans 5:8 to the selection"]'))
    await settle()
    expect(passages()).toEqual(['John 3:16', 'Romans 5:8'])
    expect(api.present.mock.calls.length).toBeGreaterThan(sent)
  })

  it('folds like the other sections', async () => {
    const api = await openStudyWindow()
    await click(all('section[aria-label="Cross-references"] .section__head button')[0])
    expect(api.setPanelCollapsed).toHaveBeenCalledWith('crossrefs', true)
  })
})
```

These rely on: the verse number being `.reading__number` inside `[data-verse-key]` (`ReadingView.tsx`), the Next button's title `Next chapter` (`ReadingPane.tsx`), Follow being ticked by default (so the display follows selection changes while presenting), and `setPanelCollapsed(name, collapsed)` saving a fold. If `.reading__number` is not the clickable element, click the element `ReadingView` puts `onClick` on.

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm test -- tests/renderer/useSelection.test.tsx tests/renderer/CrossRefsStudy.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Add `add` to `src/renderer/src/control/useSelection.ts`**

In the `Selection` interface, after `pick`:

```ts
  /** Adds a passage (as picking verses would: it joins a passage it touches). Returns the new selection as verse box text. */
  add(passage: Passage): string
```

Import `addRange` from `../../../shared/pickerSelection`, and in the returned object, after `pick`:

```ts
    add: passage => {
      if (!index) return ''
      anchor.current = null
      return choose(addRange(wanted.current, passage, index))
    },
```

- [ ] **Step 4: Make the section foldable**

`src/shared/panels.ts`:

```ts
export const PANEL_NAMES = ['find', 'study', 'browse', 'search', 'lists', 'strongs', 'crossrefs', 'display', 'maps'] as const
```

`src/main/userDb.ts`, in `PANEL_KEYS` after `strongs`:

```ts
  crossrefs: 'crossrefsSectionCollapsed',
```

- [ ] **Step 5: Wire it into `src/renderer/src/control/ControlScreen.tsx`**

Imports: `CrossRefsPanel` from `./CrossRefsPanel`; `useCrossRefs` from `./useCrossRefs`; `type VerseSpan` from `../../../shared/types` (if not imported already).

State (near the other `useState`s):

```ts
  // The verse whose cross-references are listed: the last verse clicked, or the first verse shown.
  const [crossRefVerse, setCrossRefVerse] = useState<VerseRef | null>(null)
  const crossRefs = useCrossRefs(crossRefVerse)
```

In `show`, right after `if (result.groups.length === 0) return`:

```ts
    const firstGroup = result.groups[0]
    setCrossRefVerse({ bookId: firstGroup.bookId, chapter: firstGroup.startChapter, verse: firstGroup.startVerse })
```

In `pickInBrowse`, first line:

```ts
    setCrossRefVerse(verse)
```

Replace the reading pane's `onVerseNumber` prop with:

```tsx
          onVerseNumber={(verse, mods) => {
            setCrossRefVerse(verse)
            picked(selection.pick(verse, mods))
          }}
```

Two handlers (near `readChapter`):

```ts
  // Opening a cross-reference reads it; it never touches the selection.
  const openCrossRef = (t: VerseSpan) => {
    byHand()
    toText()
    updatePrefs({ view: 'chapter' })
    reading.open({ bookId: t.bookId, chapter: t.startChapter }, { bookId: t.bookId, chapter: t.startChapter, verse: t.startVerse })
  }
  const addCrossRef = (t: VerseSpan) => picked(selection.add({ ...t, whole: false }))
```

The section, in the Study column right after the Strong's `Section`:

```tsx
          <Section title="Cross-references" folded={folded.crossrefs} onFold={f => fold('crossrefs', f)}>
            <CrossRefsPanel verse={crossRefVerse} view={crossRefs} onOpen={openCrossRef} onAdd={addCrossRef} />
          </Section>
```

- [ ] **Step 6: Run the tests to see them pass**

Run: `npm test -- tests/renderer/useSelection.test.tsx tests/renderer/CrossRefsStudy.test.tsx`
Expected: PASS. Then `npm test` (every older study-window and settings test must still pass — the new panel name is in the saved folded state) and `npm run typecheck`.

- [ ] **Step 7: Commit**

```bash
git add src/shared/panels.ts src/main/userDb.ts src/renderer/src/control/useSelection.ts src/renderer/src/control/ControlScreen.tsx tests/renderer/useSelection.test.tsx tests/renderer/CrossRefsStudy.test.tsx
git commit -m "feat: cross-references in the study window"
```

---

### Task 6: Help, README, license and packaging

**Files:**
- Create: `CROSSREFS-LICENSE.txt`
- Modify: `src/renderer/src/control/HelpPanel.tsx`, `README.md`, `package.json`
- Test: `tests/renderer/HelpPanel.test.tsx` (add a case)

**Interfaces:** none new.

- [ ] **Step 1: Write the failing test** (add to `tests/renderer/HelpPanel.test.tsx`, as its other cases render the panel)

```tsx
  it('explains cross-references', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Cross-references', 'OpenBible.info', 'CC BY', 'votes', 'Show all']) expect(out).toContain(text)
  })
```

- [ ] **Step 2: Run it to see it fail**

Run: `npm test -- tests/renderer/HelpPanel.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Add a section to `HelpPanel.tsx`** after the Strong's section, in the same markup style as its neighbours:

```tsx
        <h3>Cross-references</h3>
        <p>
          The <strong>Cross-references</strong> section lists verses related to the verse whose number you last clicked (or the
          first verse you showed). They are ranked by the votes of OpenBible.info's users, so the strongest links come first; the
          first 10 are listed and <strong>Show all</strong> lists the rest.
        </p>
        <ul>
          <li>Click a reference to read it in the reading pane. That never changes the selection or the display.</li>
          <li>
            <strong>+</strong> adds it to the selection, so you can present it next to the verse you started from.
          </li>
        </ul>
        <p className="muted">Cross references: OpenBible.info, licensed under CC BY 4.0.</p>
```

- [ ] **Step 4: Run it to see it pass**

Run: `npm test -- tests/renderer/HelpPanel.test.tsx`
Expected: PASS.

- [ ] **Step 5: README**

In the layout bullet near the top, change "**Study** (right) has **Strong's**." to "**Study** (right) has **Strong's** and **Cross-references**." Then after the bullet that starts "- Strong's: click a word", add:

```markdown
- **Cross-references**: the verses related to the verse you last clicked or showed, ranked by OpenBible.info's votes. Click one to read it; **+** adds it to the selection. See `CROSSREFS-LICENSE.txt`.
```

Under "## Development", after the Strong's paragraph:

```markdown
`resources/bible.db` also holds cross-references from OpenBible.info (CC BY 4.0). To rebuild them, download
https://a.openbible.info/data/cross-references.zip, unpack `cross_references.txt` into `data/source/crossrefs/`, and run
`npm run import-crossrefs`. `npm run check-crossrefs` checks them (`npm run dist` runs it).
```

- [ ] **Step 6: Write `CROSSREFS-LICENSE.txt`**

```text
Bible Display — cross-references

Cross references from OpenBible.info (https://www.openbible.info/labs/cross-references/),
licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).

Bible Display ranks them by OpenBible.info's vote counts and leaves out references with no
positive votes, references to verses not in the KJV, and ranges that run into another book.
```

- [ ] **Step 7: Package the license** — add to `build.extraResources` in `package.json`, beside the other license entries:

```json
      {
        "from": "CROSSREFS-LICENSE.txt",
        "to": "CROSSREFS-LICENSE.txt"
      }
```

- [ ] **Step 8: Typecheck, full tests, commit**

Run: `npm run typecheck` and `npm test`. Expected: clean, all pass.

```bash
git add CROSSREFS-LICENSE.txt src/renderer/src/control/HelpPanel.tsx README.md package.json tests/renderer/HelpPanel.test.tsx
git commit -m "docs: explain cross-references; credit OpenBible.info"
```

---

### Task 7: Import the real cross-references

**Files:**
- Modify: `resources/bible.db` (generated)

**Interfaces:** consumes Tasks 1–2.

The controller does this task itself. It downloads a 2 MB file from OpenBible.info (approved as part of this feature) and changes the committed `resources/bible.db`.

- [ ] **Step 1: Get the source file**

```bash
mkdir -p data/source/crossrefs
curl -s -A "crossrefs-import-script/1.0" -L -o data/source/crossrefs/cross-references.zip https://a.openbible.info/data/cross-references.zip
unzip -o data/source/crossrefs/cross-references.zip -d data/source/crossrefs
```

Expected: `data/source/crossrefs/cross_references.txt`, about 8 MB, first line `From Verse	To Verse	Votes	#www.openbible.info CC-BY …`.

- [ ] **Step 2: Import**

Run: `npm run import-crossrefs`
Expected: "Read 344799 references; kept …" (around 340,000), a "Left out" line (about 3,314 with no positive votes and 18 running into another book), 0 unreadable.

- [ ] **Step 3: Check**

Run: `npm run check-crossrefs`
Expected: `Cross-references are good.`

- [ ] **Step 4: Full tests, commit**

Run: `npm test` (the real-Bible tests read `resources/bible.db`). Expected: all pass.

```bash
git add resources/bible.db
git commit -m "feat: OpenBible.info cross-references in the Bible database"
```

---

### Task 8: The real-app check (with the user watching)

**Files:** none (fixes found here are their own commits, with tests).

Only with the user present and agreeing. Use a copy of the user's settings, never the installed app's.

- [ ] **Step 1:** Copy `%APPDATA%\BibleDisplay` to a scratch folder in the job's temp folder and start the app from source on that copy (`npx electron-vite dev -- --user-data-dir="<scratch folder>"`).

- [ ] **Step 2:** Ask the user to try, and note what happens:
1. Type John 3:16 and Show: the panel lists Romans 5:8 first, with its text; Show all lists the rest.
2. Click verse 17's number: the panel switches to John 3:17.
3. Click a reference with a range (e.g. 1 John 4:9-10): the reading pane opens 1 John 4 at verse 9; the selection is unchanged.
4. Present with Follow ticked; click a reference: the display does not change. Press **+**: the display adds it.
5. A verse with none (3 John 1:14, if it has none; otherwise any verse the panel says has none).
6. Fold and unfold the section; restart the app: it stays as left.

- [ ] **Step 3:** Close the app (only the one you started) and report what worked and anything that did not.
