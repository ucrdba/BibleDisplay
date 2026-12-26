# Harmony of the Gospels Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Go through the life of Christ event by event, and compare what each Gospel tells, side by side, alone or with the class.

**Architecture:** An import turns the outline of Robertson's harmony and the app's own titles into one small JSON file that is built into the app. Finding events and choosing accounts is pure shared code. An event travels to the display as ordinary groups of verses plus a note of which column each belongs to, so `usePresenting` stays the only code that sends, and reloading after a highlight works as before. A section in Study and a tab in the reading pane are the face of it.

**Tech Stack:** Electron 44, React 19, TypeScript 7, better-sqlite3 (import only), Vitest 5, Playwright. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-26-gospel-harmony-design.md`

All the code below was built and run in a copy of the project while this plan was written: types clean, every unit test and every real app test passing, and its windows and the display looked at in light and dark.

## Global Constraints

- **The user reads and corrects the titles before Task 1 is committed**: `docs/superpowers/plans/2026-12-26-gospel-harmony-titles.md`. Corrections go in `data/harmony/titles.txt`, then `npm run import-harmony`. Tests that name a title change with it.
- The class sees only the event's title and the ticked accounts.
- With Follow off, nothing reaches the display until it is sent. While another event loads, the display keeps what it has.
- The order and references are Robertson's. The app names him, and says others put some events in a different order.
- Never edit `src/shared/harmony.json` by hand.
- Many files use CRLF. Keep each file's own line endings. The patches below are shown with LF.
- Leave the user's untracked files alone. Stage files by name, never `git add -A`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Never bump the version by hand. Building an installer and pushing are not part of this plan.
- One test file: `npm test -- tests/shared/harmony.test.ts`. Types: `npm run typecheck`.

---

### Task 1: The harmony and its titles

**Files:** Create `data/harmony/titles.txt`, `data/lib/harmony/buildHarmony.ts`, `data/lib/harmony/verseCounts.ts`, `data/import-harmony.ts`, `scripts/check-harmony.ts`, `src/shared/harmony.ts`, `src/shared/harmony.json` (generated), `HARMONY-SOURCE.txt`; modify `package.json`, `src/shared/types.ts`, `src/shared/presenting.ts`; tests `tests/data/buildHarmony.test.ts`, `tests/shared/harmony.test.ts`.

**Interfaces — Produces:** `HARMONY`, `HarmonyEntry`, `HarmonyAccount`, `entryById(id)`, `accountTags(e)`, `entriesForChapter(chapter)`, `entryForVerse(verse)`, `searchHarmony(text, index)`, `stepEntry(e, 1 | -1)`, `accountPassages(account): RefGroup[]`, `toColumns(e, groups, hidden): { passages, groups, columns }`, `columnGroups(groups, columns)`; `DisplayColumns { title; accounts: { label; count }[] }`; `Shown.columns?`, `DisplayState.columns?`.

- [ ] **Step 1: Get the source.** Download https://www.gutenberg.org/cache/epub/36264/pg36264.txt to `data/source/harmony/pg36264.txt` (not in git).
- [ ] **Step 2: The titles**, as the user corrected them, in `data/harmony/titles.txt`

```text
# The app's own short titles for the events of A. T. Robertson's harmony (1922).
# P1 to P14 are the periods; 54.1 is the first part of event 54. The order and the references are his.

P1 Luke's Introduction
1 Why Luke wrote

P2 The Word Made Flesh
2 In the beginning was the Word

P3 The Genealogies
3 The genealogies of Jesus

P4 The Birth and Childhood of John and Jesus
4 Gabriel tells Zacharias of John's birth
5 Gabriel tells Mary of Jesus' birth
6 Mary visits Elisabeth
7 Mary's song of praise
8 The birth of John the Baptist
9 An angel speaks to Joseph
10 The birth of Jesus
11 The angels and the shepherds
12 Jesus is circumcised and named
13 Simeon and Anna in the temple
14 The wise men from the east
15 The flight into Egypt
16 The return to Nazareth
17 The child Jesus grows
18 Jesus in the temple at twelve years old
19 Jesus grows up in Nazareth

P5 John the Baptist Begins to Preach
20 When John began
21 The voice in the wilderness
22 John calls the people to repent
23 John tells of the one coming after him

P6 The Beginning of Jesus' Ministry
24 The baptism of Jesus
25 The temptation of Jesus
26 John answers the priests and Levites
27 Behold the Lamb of God
28 The first disciples
29 Water made wine at Cana
30 A short stay at Capernaum
31 Jesus cleanses the temple the first time
32 Nicodemus
33 He must increase, but I must decrease
34 Jesus leaves Judaea for Galilee
35 The woman at the well
36 Jesus arrives in Galilee

P7 The Great Ministry in Galilee
37 Jesus preaches in Galilee
38 The nobleman's son is healed
39 Jesus is rejected at Nazareth
40 Jesus dwells in Capernaum
41 Four fishermen are called
42 An unclean spirit cast out in the synagogue
43 Peter's wife's mother and many others are healed
44 Jesus preaches throughout Galilee
45 A leper is healed
46 The man let down through the roof
47 The call of Matthew
48 A question about fasting
49 The lame man at the pool of Bethesda
50 The disciples pluck corn on the sabbath
51 The man with the withered hand
52 Great multitudes by the sea
53 The twelve apostles are chosen
54 The Sermon on the Mount
54.1 Jesus sits down to teach
54.2 The Beatitudes
54.3 Salt, light, and the law fulfilled
54.4 Ye have heard, but I say unto you
54.5 Giving, prayer and fasting
54.6 Treasures in heaven, and take no thought
54.7 Judge not
54.8 Ask, seek, knock, and the golden rule
54.9 The two ways, the fruits and the two houses
55 The centurion's servant
56 The widow's son at Nain
57 Jesus answers John the Baptist
58 Woe to the cities, and rest for the weary
59 A woman anoints Jesus' feet
60 Women who helped Jesus on his way
61 A house divided against itself
62 The sign of Jonas
63 Jesus' mother and brethren
64 Parables by the sea
64.1 Jesus teaches from a ship
64.2 The sower
64.3 The seed that grows by itself
64.4 The tares
64.5 The mustard seed
64.6 The leaven
64.7 The tares explained
64.8 The hidden treasure
64.9 The pearl of great price
64.10 The net
64.11 The householder
65 Jesus calms the storm
66 The man with the legion of devils
67 Jairus' daughter, and the woman who touched his garment
68 Two blind men and a dumb man
69 Jesus' last visit to Nazareth
70 The twelve are sent out
71 The death of John the Baptist

P8 Jesus Teaches the Twelve
72 Feeding the five thousand
73 The people want to make Jesus a king
74 Jesus walks on the sea
75 The sick are healed at Gennesaret
76 The bread of life
77 What defiles a man
78 The Syrophenician woman's daughter
79 The deaf man healed, and four thousand fed
80 The Pharisees ask for a sign
81 The leaven of the Pharisees, and a blind man healed
82 Peter's confession of Christ
83 Jesus foretells his death, and take up your cross
84 The Son of man coming in glory
85 The transfiguration
86 A question about Elias
87 The boy the disciples could not heal
88 Jesus foretells his death again
89 The tribute money in the fish's mouth
90 Who is the greatest?
91 He that is not against us is for us
92 If thy brother trespass, and the unforgiving servant
93 The cost of following Jesus
94 Jesus' brethren do not believe
95 Jesus goes up to Jerusalem

P9 The Later Ministry in Judaea
96 Jesus at the feast of tabernacles
97 The woman taken in adultery
98 The light of the world
99 Before Abraham was, I am
100 The man born blind
101 The good shepherd
102 The seventy are sent out
103 The good Samaritan
104 Martha and Mary
105 Teach us to pray
106 A house divided, and the sign of Jonas
107 Woe to the Pharisees and lawyers
108 The rich fool, and be ye ready
109 Repent, and the barren fig tree
110 The woman bowed together eighteen years
111 I and my Father are one

P10 The Later Ministry in Perea
112 Jesus goes beyond Jordan
113 The strait gate, and weeping over Jerusalem
114 Dinner with a chief Pharisee, and the great supper
115 Counting the cost
116 The lost sheep, the lost coin and the lost son
117 The unjust steward, and the rich man and Lazarus
118 Lazarus raised from the dead
119 The council plans to kill Jesus
120 The ten lepers, and the days of the Son of man
121 The unjust judge, and the Pharisee and the publican
122 A question about divorce
123 Jesus blesses the children
124 The rich young ruler, and the laborers in the vineyard
125 Jesus foretells his death, and James and John ask for honor
126 Blind Bartimaeus
127 Zacchaeus, and the parable of the pounds

P11 The Last Public Ministry in Jerusalem
128a Jesus comes to Bethany
128b The triumphal entry
129 The fig tree cursed, and the temple cleansed
130 Certain Greeks would see Jesus
131 The fig tree withered
132 By what authority? The wicked husbandmen
133 Tribute to Caesar
134 The Sadducees ask about the resurrection
135 The great commandment
136 Whose son is Christ?
137 Woe to the scribes and Pharisees
138 The widow's mites

P12 The Last Days with the Disciples
139 The Olivet discourse
140 The rulers plot against Jesus
141 Mary anoints Jesus at Bethany
142 Judas agrees to betray Jesus
143 The passover made ready
144 Jesus eats the passover with the twelve
145 Jesus washes the disciples' feet
146 Jesus tells who will betray him
147 Jesus tells Peter he will deny him
148 The Lord's Supper
149 Let not your heart be troubled
150 The true vine, and the promise of the Comforter
151 Jesus prays for his disciples
152 Gethsemane

P13 The Arrest, Trial, Crucifixion and Burial
153 Jesus is betrayed and arrested
154 Jesus before Annas
155 Jesus before Caiaphas and the council
156 Peter denies Jesus
157 The council condemns Jesus
158 The death of Judas
159 Jesus before Pilate
160 Jesus before Herod
161 Pilate gives Jesus up to be crucified
162 The soldiers mock Jesus
163 The way to Golgotha
164 Jesus is crucified
165 Darkness, and the death of Jesus
166 The veil rent, and the centurion's words
167 The burial of Jesus
168 The tomb is watched

P14 The Resurrection and Ascension
169 The women prepare to visit the tomb
170 The stone rolled away
171 He is risen
172 Peter and John run to the tomb
173 Jesus appears to Mary Magdalene
174 Jesus meets the other women
175 The report of the watch
176 The road to Emmaus
177 The Lord is risen indeed
178 Jesus appears to the disciples
179 Thomas believes
180 Jesus by the sea of Tiberias
181 The great commission
182 Jesus appears to James
183 Jesus opens their understanding
184 The ascension
```

- [ ] **Step 3: Write the failing tests.** First `tests/data/buildHarmony.test.ts`

```ts
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { accountLabel, buildHarmony, checkHarmony, readSpans, readTitles } from '../../data/lib/harmony/buildHarmony'
import { readVerseCounts } from '../../data/lib/harmony/verseCounts'
import { HARMONY } from '../../src/shared/harmony'

const counts = readVerseCounts(resolve(__dirname, '../../resources/bible.db'))
const titles = readTitles(readFileSync(resolve(__dirname, '../../data/harmony/titles.txt'), 'utf8'))

describe('reading the harmony', () => {
  it('reads every way its references are written', () => {
    const read = (book: number, text: string) => {
      const spans = readSpans(text, book, counts)
      return [spans, accountLabel(book, spans, counts)]
    }
    expect(read(40, '24, 25')).toEqual([[[24, 1, 24, 51], [25, 1, 25, 46]], 'Matthew 24; 25'])
    expect(read(40, '5-7')).toEqual([[[5, 1, 7, 29]], 'Matthew 5-7'])
    expect(read(43, '14')).toEqual([[[14, 1, 14, 31]], 'John 14'])
    expect(read(40, '7:13-8:1')).toEqual([[[7, 13, 8, 1]], 'Matthew 7:13-8:1'])
    expect(read(40, '21:18-19, 12-13')).toEqual([[[21, 18, 21, 19], [21, 12, 21, 13]], 'Matthew 21:18-19, 12-13'])
    expect(read(43, '11:55-12:1, 9-11')).toEqual([[[11, 55, 12, 1], [12, 9, 12, 11]], 'John 11:55-12:1, 9-11'])
    expect(read(42, '23:45, 47-49')).toEqual([[[23, 45, 23, 45], [23, 47, 23, 49]], 'Luke 23:45, 47-49'])
  })
  it('stops at a verse that is not in the Bible', () => {
    expect(() => readSpans('28:19-21', 40, counts)).toThrow('Not in the Bible: Matthew 28:19-21')
  })
  it('stops when the source is not whole, or a title is missing or left over', () => {
    const outline = (sections: string) =>
      `\nANALYTICAL OUTLINE OF THE HARMONY\n\nPART I: X\n${sections}\nTABLE FOR FINDING ANY PASSAGE IN THE HARMONY\n`
    const one = outline('  Sect. 1: LUKE\n     Luke 1:1-4.\n')
    expect(() => buildHarmony('nothing', titles, counts)).toThrow('The outline was not found')
    expect(() => buildHarmony(one, titles, counts)).toThrow('Expected 14 periods and 185 events, found 1 and 1.')
    expect(() => buildHarmony(one, new Map([['P1', 'A']]), counts)).toThrow('No title for 1')
    expect(() => readTitles('72 Feeding\n72 Again')).toThrow('Two titles for 72')
  })
})

describe('the finished harmony', () => {
  it('has every event, and a place for every verse of the four Gospels', () => {
    expect(checkHarmony(HARMONY, counts)).toEqual([])
  })
  it('has the titles as they are in the list', () => {
    expect(HARMONY.flatMap((p, i) => [[`P${i + 1}`, p.title], ...p.entries.map(e => [e.id, e.title])])).toEqual([...titles])
  })
  it('would show a verse that was lost', () => {
    const cut = HARMONY.map(p => ({ ...p, entries: p.entries.filter(e => e.id !== '32') }))
    expect(checkHarmony(cut, counts)).toContain('John 3:16 has no place in the harmony.')
  })
})
```

Then `tests/shared/harmony.test.ts`

```ts
import { describe, expect, it } from 'vitest'
import {
  accountPassages, accountTags, columnGroups, entriesForChapter, entryById, entryForVerse, HARMONY, searchHarmony, stepEntry, toColumns,
} from '../../src/shared/harmony'
import { NOTHING_SHOWN, shownLabel, textKey, toDisplayState } from '../../src/shared/presenting'
import type { BibleIndex, DisplayGroup } from '../../src/shared/types'

const index: BibleIndex = { verseCount: (_b, c) => (c <= 28 ? 80 : 0) }
const entry = (id: string) => entryById(id)!
const ids = (text: string) => searchHarmony(text, index).flatMap(p => p.entries.map(e => e.id))
const groupsOf = (id: string): DisplayGroup[] => entry(id).accounts.flatMap(accountPassages).map(p => ({ label: p.label, verses: [] }))

describe('finding events', () => {
  it('names who tells each one', () => {
    expect(accountTags(entry('72'))).toBe('Mt Mk Lk Jn')
    expect(accountTags(entry('182'))).toBe('1 Cor')
  })
  it('lists the events of a chapter, with parts of long ones', () => {
    expect(entriesForChapter({ bookId: 43, chapter: 6 }).map(e => e.id)).toEqual(['72', '73', '74', '76'])
    expect(entriesForChapter({ bookId: 40, chapter: 6 }).map(e => e.id)).toEqual(['54', '54.5', '54.6'])
    expect(entriesForChapter({ bookId: 1, chapter: 1 })).toEqual([])
  })
  it('finds the event of a verse: the closest, when several have it', () => {
    expect(entryForVerse({ bookId: 41, chapter: 6, verse: 41 })?.id).toBe('72')
    expect(entryForVerse({ bookId: 40, chapter: 5, verse: 4 })?.id).toBe('54.2')
    expect(entryForVerse({ bookId: 45, chapter: 8, verse: 1 })).toBeNull()
  })
  it('searches the titles for every word, or a reference', () => {
    expect(searchHarmony(' ', index)).toBe(HARMONY)
    expect(ids('FIVE thousand')).toEqual(['72'])
    expect(ids('mk 6:41')).toEqual(['72'])
    expect(ids('mt 5:4')).toEqual(['54', '54.2'])
    expect(ids('zebra')).toEqual([])
    expect(searchHarmony('mustard', null).flatMap(p => p.entries)).toHaveLength(1)
  })
})

describe('going through the events', () => {
  const step = (id: string, dir: 1 | -1) => stepEntry(entry(id), dir)?.id
  it('goes from event to event, past the parts', () => {
    expect([step('53', 1), step('54', 1), step('55', -1), step('128a', 1)]).toEqual(['54', '55', '54', '128b'])
    expect([step('1', -1), step('184', 1)]).toEqual([undefined, undefined])
  })
  it('goes from part to part, then on', () => {
    expect([step('54.1', 1), step('54.9', 1), step('54.1', -1)]).toEqual(['54.2', '55', '54'])
  })
})

describe('the accounts side by side', () => {
  it('takes the ticked ones, each with all its passages', () => {
    const e = entry('166')
    const all = toColumns(e, groupsOf('166'), new Set())
    expect(all.columns).toEqual({
      title: 'The veil rent, and the centurion\'s words',
      accounts: [{ label: 'Matthew 27:51-56', count: 1 }, { label: 'Mark 15:38-41', count: 1 }, { label: 'Luke 23:45, 47-49', count: 2 }],
    })
    const luke = toColumns(e, groupsOf('166'), new Set([40, 41]))
    expect(luke.passages.map(p => p.label)).toEqual(['Luke 23:45', 'Luke 23:47-49'])
    expect(columnGroups(all.groups, all.columns)[2].groups).toEqual(luke.groups)
  })
  it('tells the display, and a tick is a change', () => {
    const all = { ...NOTHING_SHOWN, ...toColumns(entry('72'), groupsOf('72'), new Set()) }
    const two = { ...NOTHING_SHOWN, ...toColumns(entry('72'), groupsOf('72'), new Set([40, 43])) }
    expect(toDisplayState(all, false).columns).toEqual(all.columns)
    expect(toDisplayState(NOTHING_SHOWN, false)).not.toHaveProperty('columns')
    expect(textKey(all)).not.toBe(textKey(two))
    // The same verses one under another are something else.
    expect(textKey(all)).not.toBe(textKey({ ...all, columns: undefined }))
    expect(shownLabel(all, false)).toBe('Harmony: Feeding the five thousand')
  })
})
```

- [ ] **Step 4:** Run both. Expected: they fail, the modules are not found.
- [ ] **Step 5: What the display can be told**

```diff
--- a/src/shared/types.ts
+++ b/src/shared/types.ts
@@ -106,4 +106,10 @@
 }
 
+/** Verses drawn side by side: each account has the next `count` groups. */
+export interface DisplayColumns {
+  title: string
+  accounts: { label: string; count: number }[]
+}
+
 export type ScrollCommand =
   | { kind: 'lineUp' | 'lineDown' | 'pageUp' | 'pageDown' | 'home' | 'end' }
@@ -122,4 +128,6 @@
   /** Practicing by heart: the words drawn as blanks ("43.3.16/5"); left out at other times. */
   hidden?: string[]
+  /** An event from the harmony of the Gospels: the groups side by side; left out at other times. */
+  columns?: DisplayColumns
 }
 
```

```diff
--- a/src/shared/presenting.ts
+++ b/src/shared/presenting.ts
@@ -1,4 +1,4 @@
 import type { DisplayMap } from './maps'
-import type { DisplayGroup, DisplayState, DisplayStrongs, RefGroup } from './types'
+import type { DisplayColumns, DisplayGroup, DisplayState, DisplayStrongs, RefGroup } from './types'
 
 /** A snapshot of what was last sent to the display, or what would be sent now. */
@@ -11,4 +11,6 @@
   /** While practicing by heart: the words to draw as blanks. */
   hidden?: string[]
+  /** An event from the harmony: the groups side by side. */
+  columns?: DisplayColumns
 }
 
@@ -19,5 +21,5 @@
 
 // Highlights are left out: they reach the display by themselves.
-const keyOf = ({ passages, strongs, map }: Shown) =>
+const keyOf = ({ passages, strongs, map, columns }: Shown) =>
   JSON.stringify([
     passages.map(p => [p.label, p.bookId, p.startChapter, p.startVerse, p.endChapter, p.endVerse]),
@@ -25,4 +27,5 @@
     strongs && passages.length > 0 ? [strongs.entry.id, strongs.mark] : null,
     map ? [map.id, round(map.view.cx), round(map.view.cy), round(map.view.w), round(map.view.h)] : null,
+    columns ? [columns.title, columns.accounts.map(a => a.label)] : null,
   ])
 
@@ -33,5 +36,5 @@
 export const textKey = (shown: Shown) => keyOf({ ...shown, strongs: null })
 
-export const toDisplayState = ({ groups, strongs, map, hidden }: Shown, blank: boolean, reading: string | null = null): DisplayState => ({
+export const toDisplayState = ({ groups, strongs, map, hidden, columns }: Shown, blank: boolean, reading: string | null = null): DisplayState => ({
   groups,
   strongs,
@@ -40,8 +43,9 @@
   ...(reading !== null && { reading }),
   ...(hidden && { hidden }),
+  ...(columns && { columns }),
 })
 
-export function shownLabel({ passages, map }: Shown, blank: boolean): string {
-  const what = map ? `Map: ${map.title}` : passages.length > 0 ? passages.map(p => p.label).join(', ') : 'nothing'
+export function shownLabel({ passages, map, columns }: Shown, blank: boolean): string {
+  const what = map ? `Map: ${map.title}` : columns ? `Harmony: ${columns.title}` : passages.length > 0 ? passages.map(p => p.label).join(', ') : 'nothing'
   return blank ? `${what} (blank)` : what
 }
```

- [ ] **Step 6: Finding events and choosing accounts** in `src/shared/harmony.ts`

```ts
import type { ChapterRef } from './chapters'
import data from './harmony.json'
import { parseReferences, spanLabel } from './parser'
import type { VerseRef } from './pickerSelection'
import type { BibleIndex, DisplayColumns, DisplayGroup, RefGroup } from './types'

/** Chapter and verse of the first verse, then of the last. */
export type HarmonySpan = [number, number, number, number]

/** What one book tells of an event. */
export interface HarmonyAccount {
  bookId: number
  /** "Matthew 21:1-11, 14-17" */
  label: string
  /** How many verses it has. */
  verses: number
  spans: HarmonySpan[]
}

/** An event in the life of Christ, or a part of a long one. */
export interface HarmonyEntry {
  /** "72", "128a", or "54.2" for the second part of event 54. */
  id: string
  title: string
  part?: true
  /** In the order of the Bible. */
  accounts: HarmonyAccount[]
}

export interface HarmonyPeriod {
  title: string
  entries: HarmonyEntry[]
}

/** The life of Christ in A. T. Robertson's order. Made by `npm run import-harmony`. */
export const HARMONY = data as unknown as HarmonyPeriod[]

const ENTRIES = HARMONY.flatMap(p => p.entries)
const BY_ID = new Map(ENTRIES.map(e => [e.id, e]))

export const entryById = (id: string | null): HarmonyEntry | null => (id === null ? null : (BY_ID.get(id) ?? null))

const TAGS: Record<number, string> = { 40: 'Mt', 41: 'Mk', 42: 'Lk', 43: 'Jn', 44: 'Acts', 46: '1 Cor' }
/** Who tells it: "Mt Mk Lk Jn". */
export const accountTags = (e: HarmonyEntry): string => e.accounts.map(a => TAGS[a.bookId]).join(' ')

const at = (chapter: number, verse: number) => chapter * 1000 + verse

const touches = (e: HarmonyEntry, bookId: number, from: number, to: number) =>
  e.accounts.some(a => a.bookId === bookId && a.spans.some(([sc, sv, ec, ev]) => at(sc, sv) <= to && at(ec, ev) >= from))

/** The events, and parts, that tell something from a chapter. */
export const entriesForChapter = ({ bookId, chapter }: ChapterRef): HarmonyEntry[] =>
  ENTRIES.filter(e => touches(e, bookId, at(chapter, 0), at(chapter, 999)))

/** The event a verse belongs to: of several, the one that tells the least around it. */
export function entryForVerse({ bookId, chapter, verse }: VerseRef): HarmonyEntry | null {
  const v = at(chapter, verse)
  const size = (e: HarmonyEntry) => e.accounts.find(a => a.bookId === bookId)!.verses
  return ENTRIES.filter(e => touches(e, bookId, v, v)).reduce<HarmonyEntry | null>((best, e) => (best === null || size(e) < size(best) ? e : best), null)
}

/** The entries whose titles have every word, or that tell something from a reference such as "mk 6:41". */
export function searchHarmony(text: string, index: BibleIndex | null): HarmonyPeriod[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return HARMONY
  const refs = index && /\d/.test(text) ? parseReferences(text, index) : null
  const found = (e: HarmonyEntry) =>
    refs && refs.errors.length === 0 && refs.groups.length > 0
      ? refs.groups.some(g => touches(e, g.bookId, at(g.startChapter, g.startVerse), at(g.endChapter, g.endVerse)))
      : words.every(w => e.title.toLowerCase().includes(w))
  return HARMONY.map(p => ({ ...p, entries: p.entries.filter(found) })).filter(p => p.entries.length > 0)
}

/** The event after (1) or before (-1). From a part: the part beside it, and past the last or first of them the next or its own event. */
export function stepEntry(e: HarmonyEntry, dir: 1 | -1): HarmonyEntry | null {
  let i = ENTRIES.indexOf(e) + dir
  while (!e.part && ENTRIES[i]?.part) i += dir
  return ENTRIES[i] ?? null
}

/** Each account's passages, to load their verses with. */
export const accountPassages = (a: HarmonyAccount): RefGroup[] =>
  a.spans.map(([startChapter, startVerse, endChapter, endVerse]) => {
    const span = { bookId: a.bookId, startChapter, startVerse, endChapter, endVerse }
    return { ...span, label: spanLabel(span), whole: false, inputStart: 0, inputEnd: 0 }
  })

/** What is drawn side by side: some of an event's accounts, with their verses. */
export interface HarmonyColumns {
  passages: RefGroup[]
  groups: DisplayGroup[]
  columns: DisplayColumns
}

/** Picks the accounts to show out of all the event's verses (one group for each passage, in order). */
export function toColumns(e: HarmonyEntry, groups: DisplayGroup[], hidden: ReadonlySet<number>): HarmonyColumns {
  const out: HarmonyColumns = { passages: [], groups: [], columns: { title: e.title, accounts: [] } }
  let from = 0
  for (const a of e.accounts) {
    const own = groups.slice(from, from + a.spans.length)
    from += a.spans.length
    if (hidden.has(a.bookId)) continue
    out.passages.push(...accountPassages(a))
    out.groups.push(...own)
    out.columns.accounts.push({ label: a.label, count: a.spans.length })
  }
  return out
}

/** The groups under each account of the columns. */
export function columnGroups(groups: DisplayGroup[], columns: DisplayColumns): { label: string; groups: DisplayGroup[] }[] {
  let from = 0
  return columns.accounts.map(({ label, count }) => ({ label, groups: groups.slice(from, (from += count)) }))
}
```

- [ ] **Step 7: Read the outline** in `data/lib/harmony/buildHarmony.ts`

```ts
import type { HarmonyAccount, HarmonyEntry, HarmonyPeriod, HarmonySpan } from '../../../src/shared/harmony'
import { bookById } from '../../../src/shared/books'
import type { VerseCounts } from '../../../src/shared/types'

/** What the source must hold, so that a changed or cut-off download is noticed. */
const PERIODS = 14
const EVENTS = 185

const BOOKS: Record<string, number> = { 'Matt.': 40, Mark: 41, Luke: 42, John: 43, Acts: 44, '1 Cor.': 46 }
const NAME = '(?:Matt\\.|Mark|Luke|John|Acts|1 Cor\\.)'
const NUMBERS = '\\d+(?::\\d+)?(?:-\\d+(?::\\d+)?)?'
const PASSAGE = `(?:${NAME} )?${NUMBERS}(?:, ${NUMBERS})*`
/** A line of references: "Mark 6:30-44; Matt. 14:13-21; Luke 9:10-17; John 6:1-13." */
const REFERENCES = new RegExp(`${NAME} ${NUMBERS}(?:, ${NUMBERS})*(?:; ${PASSAGE})*\\.`, 'g')

/** Verses the Revised Version leaves out, and so the harmony too: each joins the verse before it. */
const LEFT_OUT = [
  { id: '87', bookId: 40, chapter: 17, verse: 21 },
  { id: '131', bookId: 41, chapter: 11, verse: 26 },
]

/** "128a The triumphal entry" lines; # starts a remark. */
export function readTitles(text: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '' || line.startsWith('#')) continue
    const m = /^(P?\d+[a-z]?(?:\.\d+)?) (\S.*)$/.exec(line.trim())
    if (!m) throw new Error(`Not a title: ${line}`)
    if (out.has(m[1])) throw new Error(`Two titles for ${m[1]}`)
    out.set(m[1], m[2])
  }
  return out
}

/** One book's passages, "17:21" style: chapters alone ("24, 25") are whole; a number after a verse is a verse. */
export function readSpans(numbers: string, bookId: number, counts: VerseCounts): HarmonySpan[] {
  const last = (chapter: number) => counts[bookId][chapter - 1] ?? 0
  let chapter: number | null = null
  return numbers.split(',').map(part => {
    const m = /^(\d+)(?::(\d+))?(?:-(\d+)(?::(\d+))?)?$/.exec(part.trim())
    if (!m) throw new Error(`Not a reference: ${part}`)
    const [a, b, c, d] = m.slice(1).map(x => (x === undefined ? null : Number(x)))
    let span: HarmonySpan
    if (b !== null) span = d !== null ? [a!, b, c!, d] : [a!, b, a!, c ?? b]
    else if (chapter !== null) span = [chapter, a!, chapter, c ?? a!]
    else span = [a!, 1, c ?? a!, last(c ?? a!)]
    if (b !== null) chapter = span[2]
    const [sc, sv, ec, ev] = span
    if (!(sv >= 1 && sv <= last(sc) && ev >= 1 && ev <= last(ec) && (sc < ec || (sc === ec && sv <= ev)))) {
      throw new Error(`Not in the Bible: ${bookById(bookId).name} ${part.trim()}`)
    }
    return span
  })
}

const isWhole = ([, sv, ec, ev]: HarmonySpan, last: (c: number) => number) => sv === 1 && ev === last(ec)

/** "Matthew 21:1-11, 14-17", "Luke 3:19-20; 4:14", "John 15-16". */
export function accountLabel(bookId: number, spans: HarmonySpan[], counts: VerseCounts): string {
  const last = (c: number) => counts[bookId][c - 1]
  let out = bookById(bookId).name
  let before: HarmonySpan | null = null
  for (const s of spans) {
    const [sc, sv, ec, ev] = s
    const inSame: boolean = before !== null && !isWhole(before, last) && before[2] === sc
    const to = sc !== ec ? `-${ec}:${ev}` : ev !== sv ? `-${ev}` : ''
    const text = isWhole(s, last) ? (sc === ec ? `${sc}` : `${sc}-${ec}`) : inSame && sc === ec ? `${sv}${to}` : `${sc}:${sv}${to}`
    out += before === null ? ` ${text}` : inSame ? `, ${text}` : `; ${text}`
    before = s
  }
  return out
}

function countVerses(spans: HarmonySpan[], counts: number[]): number {
  let n = 0
  for (const [sc, sv, ec, ev] of spans) {
    for (let c = sc; c <= ec; c++) n += (c === ec ? ev : counts[c - 1]) - (c === sc ? sv : 1) + 1
  }
  return n
}

/** Joins "24:1-51" and "25:1-46" into one passage. */
function joinSpans(spans: HarmonySpan[], counts: number[]): HarmonySpan[] {
  const out: HarmonySpan[] = []
  for (const s of spans) {
    const p = out.at(-1)
    const follows = p && ((s[0] === p[2] && s[1] === p[3] + 1) || (s[0] === p[2] + 1 && s[1] === 1 && p[3] === counts[p[2] - 1]))
    if (follows) out[out.length - 1] = [p[0], p[1], s[2], s[3]]
    else out.push(s)
  }
  return out
}

function readAccounts(id: string, references: string, counts: VerseCounts): HarmonyAccount[] {
  const byBook = new Map<number, HarmonySpan[]>()
  let book = 0
  for (const passage of references.replace(/\.$/, '').split('; ')) {
    const m = new RegExp(`^(${NAME}) (.*)$`).exec(passage)
    if (m) book = BOOKS[m[1]]
    byBook.set(book, [...(byBook.get(book) ?? []), ...readSpans(m ? m[2] : passage, book, counts)])
  }
  for (const v of LEFT_OUT.filter(v => v.id === id)) {
    const span = byBook.get(v.bookId)?.find(s => s[2] === v.chapter && s[3] === v.verse - 1)
    if (!span) throw new Error(`No place for ${bookById(v.bookId).name} ${v.chapter}:${v.verse}`)
    span[3] = v.verse
  }
  return [...byBook].sort(([a], [b]) => a - b).map(([bookId, raw]) => {
    const spans = joinSpans(raw, counts[bookId])
    return { bookId, label: accountLabel(bookId, spans, counts), verses: countVerses(spans, counts[bookId]), spans }
  })
}

/** Reads the "Analytical Outline" of Robertson's harmony, giving each period, event and part the app's own title. */
export function buildHarmony(source: string, titles: Map<string, string>, counts: VerseCounts): HarmonyPeriod[] {
  const text = source.replace(/\r/g, '')
  const from = text.indexOf('\nANALYTICAL OUTLINE OF THE HARMONY\n')
  const to = text.indexOf('\nTABLE FOR FINDING ANY PASSAGE IN THE HARMONY\n', from)
  if (from < 0 || to < 0) throw new Error('The outline was not found in the source.')
  const unused = new Set(titles.keys())
  const titleOf = (id: string) => {
    const title = titles.get(id)
    if (!title) throw new Error(`No title for ${id}`)
    unused.delete(id)
    return title
  }
  const periods: HarmonyPeriod[] = []
  let events = 0
  for (const block of text.slice(from, to).split(/\n(?=PART [IVX]+: )/).slice(1)) {
    const entries: HarmonyEntry[] = []
    for (const event of block.split(/Sect\. (?=\d+[a-z]?: )/).slice(1)) {
      const id = /^\d+[a-z]?/.exec(event)![0]
      const lines = event.replace(/\s+/g, ' ').match(REFERENCES) ?? []
      if (lines.length === 0) throw new Error(`No references for event ${id}`)
      events++
      lines.forEach((refs, i) => {
        const entryId = i === 0 ? id : `${id}.${i}`
        entries.push({ id: entryId, title: titleOf(entryId), ...(i > 0 && { part: true as const }), accounts: readAccounts(entryId, refs, counts) })
      })
    }
    periods.push({ title: titleOf(`P${periods.length + 1}`), entries })
  }
  if (periods.length !== PERIODS || events !== EVENTS) {
    throw new Error(`Expected ${PERIODS} periods and ${EVENTS} events, found ${periods.length} and ${events}.`)
  }
  if (unused.size > 0) throw new Error(`Titles for nothing: ${[...unused].join(', ')}`)
  return periods
}

/** What is wrong with a finished harmony; empty when nothing is. */
export function checkHarmony(periods: HarmonyPeriod[], counts: VerseCounts): string[] {
  const problems: string[] = []
  const has = new Set<string>()
  const ids = new Set<string>()
  for (const e of periods.flatMap(p => p.entries)) {
    if (ids.has(e.id)) problems.push(`Event ${e.id} is there twice.`)
    ids.add(e.id)
    if (e.title.trim() === '') problems.push(`Event ${e.id} has no title.`)
    for (const a of e.accounts) {
      for (const [sc, sv, ec, ev] of a.spans) {
        const n = counts[a.bookId]
        if (!(sv >= 1 && sv <= (n[sc - 1] ?? 0) && ev >= 1 && ev <= (n[ec - 1] ?? 0))) problems.push(`Event ${e.id}: ${a.label} is not in the Bible.`)
        for (let c = sc; c <= ec; c++) for (let v = c === sc ? sv : 1; v <= (c === ec ? ev : n[c - 1]); v++) has.add(`${a.bookId}.${c}.${v}`)
      }
    }
  }
  const events = periods.flatMap(p => p.entries).filter(e => !e.part).length
  if (periods.length !== PERIODS || events !== EVENTS) problems.push(`Expected ${PERIODS} periods and ${EVENTS} events, found ${periods.length} and ${events}.`)
  for (const bookId of [40, 41, 42, 43]) {
    counts[bookId].forEach((n, i) => {
      for (let v = 1; v <= n; v++) if (!has.has(`${bookId}.${i + 1}.${v}`)) problems.push(`${bookById(bookId).name} ${i + 1}:${v} has no place in the harmony.`)
    })
  }
  return problems
}
```

and count the Bible's verses in `data/lib/harmony/verseCounts.ts`

```ts
import Database from 'better-sqlite3'
import type { VerseCounts } from '../../../src/shared/types'

/** How many verses each chapter has in the app's Bible. */
export function readVerseCounts(dbPath: string): VerseCounts {
  const db = new Database(dbPath, { readonly: true })
  try {
    const rows = db.prepare('SELECT book_id AS b, chapter AS c, MAX(verse) AS n FROM verses GROUP BY book_id, chapter ORDER BY book_id, chapter').all() as { b: number; c: number; n: number }[]
    const out: VerseCounts = {}
    for (const { b, n } of rows) (out[b] ??= []).push(n)
    return out
  } finally {
    db.close()
  }
}
```

- [ ] **Step 8: The import** `data/import-harmony.ts`

```ts
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildHarmony, checkHarmony, readTitles } from './lib/harmony/buildHarmony'
import { readVerseCounts } from './lib/harmony/verseCounts'

const SOURCE = join(process.cwd(), 'data', 'source', 'harmony', 'pg36264.txt')
const DOWNLOAD = 'https://www.gutenberg.org/cache/epub/36264/pg36264.txt'
const TITLES = join(process.cwd(), 'data', 'harmony', 'titles.txt')
const OUT = join(process.cwd(), 'src', 'shared', 'harmony.json')

if (!existsSync(SOURCE)) {
  console.error(`Not found: ${SOURCE}\nDownload ${DOWNLOAD} into data/source/harmony/`)
  process.exit(1)
}
try {
  const counts = readVerseCounts(join(process.cwd(), 'resources', 'bible.db'))
  const periods = buildHarmony(readFileSync(SOURCE, 'utf8'), readTitles(readFileSync(TITLES, 'utf8')), counts)
  const problems = checkHarmony(periods, counts)
  if (problems.length > 0) throw new Error(problems.join('\n'))
  // One entry to a line, so a change of title is one changed line.
  const text = periods.map(p => `  {"title":${JSON.stringify(p.title)},"entries":[\n${p.entries.map(e => `    ${JSON.stringify(e)}`).join(',\n')}\n  ]}`).join(',\n')
  writeFileSync(OUT, `[\n${text}\n]\n`)
  console.log(`Wrote ${periods.flatMap(p => p.entries).length} entries to ${OUT}`)
} catch (e) {
  console.error((e as Error).message)
  process.exit(1)
}
```

and the check before an installer is built, `scripts/check-harmony.ts`

```ts
// Run before building an installer: the harmony must be whole and fit the Bible database.
import { join } from 'node:path'
import { checkHarmony } from '../data/lib/harmony/buildHarmony'
import { readVerseCounts } from '../data/lib/harmony/verseCounts'
import { HARMONY } from '../src/shared/harmony'

const problems = checkHarmony(HARMONY, readVerseCounts(join(process.cwd(), 'resources', 'bible.db')))
if (problems.length > 0) {
  for (const p of problems) console.error(p)
  process.exit(1)
}
console.log('The harmony is good.')
```

The source and its terms, in `HARMONY-SOURCE.txt`

```text
Harmony of the Gospels in Bible Display

The order of the events, their periods and their references come from:
A. T. Robertson, A Harmony of the Gospels for Students of the Life of Christ (Harper & Brothers, 1922),
as published by Project Gutenberg, eBook 36264, which lists it as public domain in the USA:
  https://www.gutenberg.org/ebooks/36264

The titles are Bible Display's own. The verses are the King James text of the app.
Matthew 17:21 and Mark 11:26, which the Revised Version printed by Robertson leaves out, were added to the events of the
verses before them.
```

```diff
--- a/package.json
+++ b/package.json
@@ -40,7 +40,9 @@
     "import-dictionaries": "esbuild data/import-dictionaries.ts --bundle --platform=node --format=cjs --external:better-sqlite3 --outfile=out/import-dictionaries.cjs && cross-env ELECTRON_RUN_AS_NODE=1 electron out/import-dictionaries.cjs",
     "check-dictionaries": "esbuild scripts/check-dictionaries.ts --bundle --platform=node --format=cjs --external:better-sqlite3 --outfile=out/check-dictionaries.cjs && cross-env ELECTRON_RUN_AS_NODE=1 electron out/check-dictionaries.cjs",
+    "import-harmony": "esbuild data/import-harmony.ts --bundle --platform=node --format=cjs --external:better-sqlite3 --outfile=out/import-harmony.cjs && cross-env ELECTRON_RUN_AS_NODE=1 electron out/import-harmony.cjs",
+    "check-harmony": "esbuild scripts/check-harmony.ts --bundle --platform=node --format=cjs --external:better-sqlite3 --outfile=out/check-harmony.cjs && cross-env ELECTRON_RUN_AS_NODE=1 electron out/check-harmony.cjs",
     "icons": "node scripts/make-icons.mjs",
     "postinstall": "electron-rebuild -f -w better-sqlite3",
-    "dist": "npm run check-release-notes && node scripts/check-maps.mjs && npm run check-audio && npm run check-crossrefs && npm run check-commentary && npm run check-dictionaries && npm run check-videos && npm version patch --no-git-tag-version && npm run build && electron-builder --win"
+    "dist": "npm run check-release-notes && node scripts/check-maps.mjs && npm run check-audio && npm run check-crossrefs && npm run check-commentary && npm run check-dictionaries && npm run check-harmony && npm run check-videos && npm version patch --no-git-tag-version && npm run build && electron-builder --win"
   },
   "dependencies": {
@@ -146,4 +148,8 @@
       },
       {
+        "from": "HARMONY-SOURCE.txt",
+        "to": "HARMONY-SOURCE.txt"
+      },
+      {
         "from": "resources/maps",
         "to": "maps",
```

- [ ] **Step 9:** Write `[]` to `src/shared/harmony.json` (the import needs the file to be there the first time), then `npm run import-harmony`. Expected: `Wrote 205 entries`. Then `npm run check-harmony`. Expected: `The harmony is good.`
- [ ] **Step 10:** Run both tests and `npm run typecheck`. Everything passes.
- [ ] **Step 11:** Commit: `feat(harmony): the life of Christ in order, and where each Gospel tells it`.

### Task 2: Side by side on the display

**Files:** Create `src/renderer/src/verse/ColumnsView.tsx`; modify `src/renderer/src/verse/{VerseView.tsx,verse.css,DisplayLayout.tsx}`, `src/renderer/src/display/DisplayScreen.tsx`, `src/renderer/src/control/{PreviewPanel.tsx,usePresenting.ts,useAudioDisplay.ts}`; test `tests/renderer/DisplayLayout.test.tsx`.

**Interfaces — Consumes:** `columnGroups`, `DisplayColumns`. **Produces:** `ColumnsView({ groups, columns, styles })`; `DisplayLayout` and `PreviewPanel` take `columns?`.

- [ ] **Step 1: Write the failing test**, and see it fail

```diff
--- a/tests/renderer/DisplayLayout.test.tsx
+++ b/tests/renderer/DisplayLayout.test.tsx
@@ -24,4 +24,19 @@
 
 describe('DisplayLayout', () => {
+  it('puts the accounts of an event side by side, with smaller text the more there are, and no band', () => {
+    const g = (label: string, text: string): DisplayGroup => ({ label, verses: [{ bookId: 42, chapter: 23, verse: 45, text, redLetter: [], highlights: [] }] })
+    const draw = (accounts: { label: string; count: number }[]) =>
+      renderToStaticMarkup(
+        <DisplayLayout groups={[g('a', 'one'), g('b', 'two'), g('c', 'three')]} styles={DEFAULT_STYLES} blank={false} strongs={STRONGS} map={null} columns={{ title: 'The veil rent', accounts }} />,
+      )
+    const out = draw([{ label: 'Mark 15:38', count: 1 }, { label: 'Luke 23:45, 47', count: 2 }])
+    expect(out).toContain('The veil rent')
+    expect(out).toContain('repeat(2, minmax(0, 1fr))')
+    expect(out.match(/columns-view__passage/g)).toHaveLength(3)
+    expect(out).not.toContain('strongs-band')
+    const size = (html: string) => Number(/verse-num|font-size:([\d.]+)px;color/.exec(html.slice(html.indexOf('</h3></div></div>')))![1])
+    expect(size(draw([{ label: 'x', count: 1 }, { label: 'y', count: 1 }, { label: 'z', count: 1 }]))).toBeLessThan(size(out))
+  })
+
   it('shows only the verses when there is no Strong\u2019s entry', () => {
     const out = render()
```

- [ ] **Step 2: Draw the columns** in `src/renderer/src/verse/ColumnsView.tsx`

```tsx
import type { CSSProperties } from 'react'
import { columnGroups } from '../../../shared/harmony'
import { fontStack, type Styles } from '../../../shared/styles'
import type { DisplayColumns, DisplayGroup } from '../../../shared/types'
import { Verse } from './VerseView'
import './verse.css'

interface Props {
  /** The verses of all the accounts, one after another. */
  groups: DisplayGroup[]
  columns: DisplayColumns
  styles: Styles
}

/** The text gets smaller as accounts are added, down to a size that can still be read from the back. */
const TEXT_SCALE = [1, 1, 0.85, 0.72, 0.62]
export const columnScale = (count: number) => TEXT_SCALE[Math.min(count, TEXT_SCALE.length - 1)]

/** An event as the Gospels tell it, side by side: on the display and in its preview. */
export function ColumnsView({ groups, columns, styles }: Props) {
  const accounts = columnGroups(groups, columns)
  const k = styles.scale * columnScale(accounts.length)
  const heading: CSSProperties = {
    fontFamily: fontStack(styles.heading.font),
    color: styles.heading.color,
    fontWeight: styles.heading.bold ? 700 : 400,
  }
  const grid = { gridTemplateColumns: `repeat(${accounts.length}, minmax(0, 1fr))` }
  return (
    <div className="columns-view" style={{ background: styles.background }}>
      <div className="columns-view__top" style={{ ...heading, background: styles.background }}>
        <h2 className="columns-view__title" style={{ fontSize: styles.heading.size * k }}>
          {columns.title}
        </h2>
        <div className="columns-view__grid" style={{ ...grid, fontSize: styles.heading.size * k * 0.75 }}>
          {accounts.map(a => (
            <h3 className="columns-view__label" key={a.label}>
              {a.label}
            </h3>
          ))}
        </div>
      </div>
      <div
        className="columns-view__grid"
        style={{ ...grid, fontFamily: fontStack(styles.verse.font), fontSize: styles.verse.size * k, color: styles.verse.color }}
      >
        {accounts.map(a => (
          <div className={`verse-body verse-body--${styles.layout}`} key={a.label}>
            {a.groups.map((g, gi) => (
              <div className="columns-view__passage" key={gi}>
                {g.verses.map((v, i) => (
                  <Verse
                    key={`${v.chapter}:${v.verse}`}
                    v={v}
                    styles={styles}
                    read={false}
                    hidden={null}
                    showChapter={i > 0 && v.chapter !== g.verses[i - 1].chapter}
                  />
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
```

```diff
--- a/src/renderer/src/verse/VerseView.tsx
+++ b/src/renderer/src/verse/VerseView.tsx
@@ -54,5 +54,5 @@
 }
 
-function Verse({ v, styles, showChapter, read, hidden }: VerseProps) {
+export function Verse({ v, styles, showChapter, read, hidden }: VerseProps) {
   return (
     <span className={read ? 'verse is-reading' : 'verse'}>
```

```diff
--- a/src/renderer/src/verse/verse.css
+++ b/src/renderer/src/verse/verse.css
@@ -97,4 +97,43 @@
 }
 
+.columns-view {
+  min-height: 100%;
+  box-sizing: border-box;
+  padding: 0 3% 2.5%;
+}
+
+/* The title and the references stay at the top while the accounts scroll. */
+.columns-view__top {
+  position: sticky;
+  top: 0;
+  z-index: 1;
+  padding: 1.5% 0 0.8%;
+}
+
+.columns-view__title,
+.columns-view__label {
+  margin: 0;
+  font-weight: inherit;
+  line-height: 1.2;
+}
+
+.columns-view__title {
+  margin-bottom: 0.25em;
+  text-align: center;
+}
+
+.columns-view__label {
+  font-size: inherit;
+}
+
+.columns-view__grid {
+  display: grid;
+  column-gap: 2.5%;
+}
+
+.columns-view__passage + .columns-view__passage {
+  margin-top: 0.8em;
+}
+
 .strongs-band {
   flex: none;
```

- [ ] **Step 3: On the display and in its preview**

```diff
--- a/src/renderer/src/verse/DisplayLayout.tsx
+++ b/src/renderer/src/verse/DisplayLayout.tsx
@@ -2,7 +2,8 @@
 import type { DisplayMap } from '../../../shared/maps'
 import { fontStack, type Styles } from '../../../shared/styles'
-import type { DisplayGroup, DisplayStrongs } from '../../../shared/types'
+import type { DisplayColumns, DisplayGroup, DisplayStrongs } from '../../../shared/types'
 import { observeSize } from '../control/panelWindow'
 import { StrongsEntryView } from '../control/StrongsEntryView'
+import { ColumnsView } from './ColumnsView'
 import { DisplayLogo } from './DisplayLogo'
 import { MapDisplay } from './MapDisplay'
@@ -20,4 +21,6 @@
   /** Practicing by heart: the words drawn as blanks. */
   hidden?: string[]
+  /** An event from the harmony: the groups side by side. */
+  columns?: DisplayColumns
   /** The scrolling verses element (scroll commands, scroll reports, the tint). */
   versesRef?: Ref<HTMLDivElement>
@@ -58,6 +61,6 @@
 
 /** What the projector shows (and the preview mirrors): the verses, and optionally a Strong's band under them; the logo (or only the background, if the user chose that) when there are none, or while blank; a map instead of the verses when one is sent. */
-export function DisplayLayout({ groups, styles, blank, strongs, map, reading = null, hidden, versesRef }: Props) {
-  const showBand = strongs !== null && !blank && !map && groups.length > 0
+export function DisplayLayout({ groups, styles, blank, strongs, map, reading = null, hidden, columns, versesRef }: Props) {
+  const showBand = strongs !== null && !blank && !map && !columns && groups.length > 0
   const empty = blank || (!map && groups.length === 0)
   return (
@@ -72,4 +75,6 @@
         ) : map ? (
           <MapDisplay key={map.id} map={map} styles={styles} />
+        ) : columns ? (
+          <ColumnsView groups={groups} columns={columns} styles={styles} />
         ) : (
           <VerseView groups={groups} styles={styles} blank={false} reading={reading} hidden={hidden} />
```

```diff
--- a/src/renderer/src/display/DisplayScreen.tsx
+++ b/src/renderer/src/display/DisplayScreen.tsx
@@ -70,5 +70,5 @@
 
   // New selection of verses → start at the top. (Re-sends with the same labels, e.g. after a highlight, keep the position.)
-  const contentKey = state.groups.map(g => g.label).join('|')
+  const contentKey = [state.columns?.title ?? '', ...state.groups.map(g => g.label)].join('|')
   useEffect(() => {
     scroller.current?.scrollTo({ top: 0 })
@@ -82,5 +82,5 @@
     const key = state.reading
     const last = lastRead.current
-    if (!el || !key || !loaded || state.blank || state.map) {
+    if (!el || !key || !loaded || state.blank || state.map || state.columns) {
       lastRead.current = null
       return
@@ -89,5 +89,5 @@
     const fresh = !last || last.content !== contentKey || last.styles !== styles
     if (fresh || verseInView(el, last.key) || verseInView(el, key)) goToVerse(el, key, AHEAD)
-  }, [state.reading, state.blank, state.map, contentKey, styles, loaded])
+  }, [state.reading, state.blank, state.map, state.columns, contentKey, styles, loaded])
 
   // Tint the looked-up word while its Strong's entry is shown.
@@ -104,5 +104,5 @@
     <div className="display" style={{ background: styles.background }}>
       <div className="display__content" style={loaded ? undefined : { visibility: 'hidden' }}>
-        <DisplayLayout groups={state.groups} styles={styles} blank={state.blank} strongs={state.strongs} map={state.map} reading={state.reading} hidden={state.hidden} versesRef={scroller} />
+        <DisplayLayout groups={state.groups} styles={styles} blank={state.blank} strongs={state.strongs} map={state.map} reading={state.reading} hidden={state.hidden} columns={state.columns} versesRef={scroller} />
       </div>
     </div>
```

```diff
--- a/src/renderer/src/control/PreviewPanel.tsx
+++ b/src/renderer/src/control/PreviewPanel.tsx
@@ -2,5 +2,5 @@
 import type { DisplayMap } from '../../../shared/maps'
 import type { Styles } from '../../../shared/styles'
-import type { DisplayGroup, DisplayInfo, DisplayStrongs, ScrollCommand } from '../../../shared/types'
+import type { DisplayColumns, DisplayGroup, DisplayInfo, DisplayStrongs, ScrollCommand } from '../../../shared/types'
 import { DisplayLayout } from '../verse/DisplayLayout'
 import { setHighlight } from '../verse/highlights'
@@ -33,4 +33,6 @@
   /** Practicing by heart with the class: the words drawn as blanks there. */
   hidden?: string[]
+  /** An event from the harmony, side by side there. */
+  columns?: DisplayColumns
 }
 
@@ -52,4 +54,5 @@
   reading,
   hidden,
+  columns,
 }: Props) {
   const outer = useRef<HTMLDivElement>(null)
@@ -75,5 +78,5 @@
   useEffect(() => {
     if (versesEl.current) versesEl.current.scrollTop = scrollTop
-  }, [scrollTop, groups, strongs, map])
+  }, [scrollTop, groups, strongs, map, columns])
 
   // Measure the verses area so the scrollbar beside the preview matches it.
@@ -90,5 +93,5 @@
     if (el.firstElementChild) ro.observe(el.firstElementChild)
     return () => ro.disconnect()
-  }, [groups, strongs, map, styles, blank, info])
+  }, [groups, strongs, map, columns, styles, blank, info])
 
   const k = previewScale({ width: Math.max(0, panel.width - BAR_SPACE), height: panel.height }, info)
@@ -143,5 +146,5 @@
             style={{ width: info.width, height: info.height, transform: `scale(${k})` }}
           >
-            <DisplayLayout groups={groups} styles={styles} blank={blank} strongs={strongs} map={map} reading={reading} hidden={hidden} versesRef={versesEl} />
+            <DisplayLayout groups={groups} styles={styles} blank={blank} strongs={strongs} map={map} reading={reading} hidden={hidden} columns={columns} versesRef={versesEl} />
           </div>
         </div>
```

- [ ] **Step 4: Follow, and Follow audio**

```diff
--- a/src/renderer/src/control/usePresenting.ts
+++ b/src/renderer/src/control/usePresenting.ts
@@ -104,5 +104,5 @@
     if (wait > 0) followTimer.current = setTimeout(go, wait)
     else go()
-  }, [follow, next.groups, next.strongs, next.map])
+  }, [follow, next.groups, next.strongs, next.map, next.columns])
   useEffect(
     () => () => {
```

```diff
--- a/src/renderer/src/control/useAudioDisplay.ts
+++ b/src/renderer/src/control/useAudioDisplay.ts
@@ -55,4 +55,5 @@
     const has = (n: number) =>
       p.shown.map === null &&
+      !p.shown.columns &&
       p.shown.groups.some(g => g.verses.some(x => x.bookId === c.bookId && x.chapter === c.chapter && x.verse === n))
     if (timed ? has(v ?? 1) : has(1) && has(passage.endVerse)) return
```

- [ ] **Step 5:** Run `npm test -- tests/renderer` and `npm run typecheck`. Everything passes.
- [ ] **Step 6:** Commit: `feat(harmony): accounts side by side on the display`.

### Task 3: The section and the tab

**Files:** Create in `src/renderer/src/control/`: `wordUnder.ts`, `useHarmonyTab.ts`, `HarmonyPanel.tsx`, `HarmonyView.tsx`, `harmony.css`. Modify `src/shared/{studyPrefs.ts,panels.ts,popouts.ts,studyOrder.ts}`, `src/main/userDb.ts`, and in the same folder `useMapTab.ts`, `ReadingPane.tsx`, `PreviewMenu.tsx`, `ControlScreen.tsx`. Tests: `tests/renderer/HarmonyStudy.test.tsx` and those below.

**Interfaces — Consumes:** Tasks 1 and 2. **Produces:** `StudyPrefs.harmony: string | null`, `ReadingFront` with `'harmony'`, `useHarmonyTab(prefs, update): HarmonyTab`, `wordUnder(root, verses, x, y)`.

- [ ] **Step 1: Write the failing test** `tests/renderer/HarmonyStudy.test.tsx`

```tsx
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import type { DisplayState, RefGroup } from '../../src/shared/types'
import { fakeGroups } from '../helpers/fakeControlApi'
import { settle } from '../helpers/renderHook'
import { all, button, click, clickWord, closeStudyWindow, find, openStudyWindow, press, show, title, type } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
afterEach(closeStudyWindow)

type Api = Awaited<ReturnType<typeof openStudyWindow>>
const lastSent = (api: Api) => (api.present.mock.lastCall as unknown as [DisplayState])[0]
const labels = (api: Api) => lastSent(api).columns?.accounts.map(a => a.label)
const section = () => find('section[aria-label="Harmony"]')!
const tabs = () => all('.reading-tabs [role="tab"]')
const accounts = () => all('.harmony-view__account').map(a => a.getAttribute('aria-label'))
const tick = (name: string) => [...document.querySelectorAll('.harmony-view__ticks label')].find(l => l.textContent === name)!.querySelector('input')!
const inList = (name: string) => all('.harmony .maps__all .maps__item').find(b => b.textContent?.startsWith(name))
const FOUR = ['Matthew 14:13-21', 'Mark 6:30-44', 'Luke 9:10-17', 'John 6:1-13']

async function open(overrides: Partial<ControlApi> = {}, follow = false) {
  const api = await openStudyWindow({ getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, follow }), ...overrides })
  if (!find('.harmony')) await click(section().querySelector<HTMLElement>('.section__head button'))
  return api
}
async function openEvent(name: string) {
  await click(inList(name))
  await click([...section().querySelectorAll('button')].find(b => b.textContent === 'Open'))
  await settle()
}

describe('the Harmony section', () => {
  it('lists the life of Christ in order, the open chapter first, and searches it', async () => {
    await open()
    expect(all('.harmony .maps__all .maps__heading').map(h => h.textContent)).toHaveLength(14)
    expect(find('.harmony__chapter')).toBeNull()
    await show('mk 6:38')
    expect(find('.harmony__chapter')!.textContent).toContain('For Mark 6')
    expect(find('.harmony__chapter')!.textContent).toContain('Feeding the five thousand Mt Mk Lk Jn')
    await type('.harmony input', 'jn 3:16')
    expect(all('.harmony .maps__all .harmony__name').map(n => n.textContent)).toEqual(['Nicodemus'])
    await type('.harmony input', 'zebra')
    expect(section().textContent).toContain('No events match “zebra”.')
    expect(section().textContent).toContain('A. T. Robertson')
  })
})

describe('the Harmony tab', () => {
  it('puts the accounts side by side, remembers the event, and goes on to the next', async () => {
    const api = await open()
    await openEvent('Feeding the five thousand')
    expect(tabs().map(t => [t.textContent, t.getAttribute('aria-selected')])).toEqual([['Genesis 1', 'false'], ['Harmony: Feeding the five thousand', 'true']])
    expect(accounts()).toEqual(FOUR)
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ harmony: '72', front: 'harmony' }))
    await click(button('Next event ›'))
    await settle()
    expect(find('.harmony-view__title')!.textContent).toBe('The people want to make Jesus a king')
    expect(find('.harmony .maps__all .is-selected')!.textContent).toContain('The people want to make Jesus a king')
    await click(find('[aria-label="Close harmony"]'))
    expect(tabs()).toEqual([])
    expect(title()).toBe('Genesis 1')
  })
  it('hides an account, but never the last, and shows them all again in another event', async () => {
    await open()
    await openEvent('Feeding the five thousand')
    for (const name of ['Matthew', 'Mark', 'Luke']) await click(tick(name))
    expect(accounts()).toEqual(['John 6:1-13'])
    expect(tick('John').disabled).toBe(true)
    await click(button('‹ Previous event'))
    await settle()
    expect(accounts()).toHaveLength(3)
  })
  it('opens from a verse, looks up a word, and opens an account in the text', async () => {
    const api = await open()
    await show('mk 6:38')
    await settle(() =>
      find('.reading [data-verse-key="41.6.38"]')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })),
    )
    await click(all('[role="menuitem"]').find(i => i.textContent === 'Show in harmony'))
    await settle()
    expect(accounts()).toEqual(FOUR)
    await clickWord('42.9.10')
    expect(api.getStrongsEntry).toHaveBeenCalledWith('G2316')
    await click(all('.harmony-view__account .link-btn').find(b => b.textContent === 'Luke 9:10-17'))
    expect(title()).toBe('Luke 9')
    expect(tabs()[0].getAttribute('aria-selected')).toBe('true')
  })
  it('has no Show in harmony for a verse outside it', async () => {
    await open()
    await settle(() =>
      find('.reading [data-verse-key="1.1.1"]')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })),
    )
    expect(all('[role="menuitem"]').map(i => i.textContent)).not.toContain('Show in harmony')
  })
  it('says so when the accounts cannot be loaded, and tries again', async () => {
    let bad = false
    const loadGroups = vi.fn(async (g: RefGroup[]) => {
      if (bad) throw new Error('no')
      return fakeGroups(g)
    })
    await open({ loadGroups })
    bad = true
    await openEvent('Feeding the five thousand')
    expect(find('.harmony-view [role="alert"]')!.textContent).toContain("Couldn't load the accounts.")
    bad = false
    await click(button('Retry'))
    await settle()
    expect(accounts()).toEqual(FOUR)
  })
  it('adds the ticked accounts to the lesson, in order, also after a step being taught', async () => {
    const api = await open()
    await openEvent('Feeding the five thousand')
    await click(tick('Mark'))
    await click(button('Add to lesson'))
    const texts = () => (api.setLesson.mock.lastCall as unknown as [{ lesson: { steps: { text: string }[] } }])[0].lesson.steps.map(s => s.text)
    const three = ['Mat 14:13-21', 'Luk 9:10-17', 'Joh 6:1-13']
    expect(texts()).toEqual(three)
    // The first step is being taught: more go in after it.
    await click(find('section[aria-label="Lists"] .section__head button'))
    await click(all('.lesson-step__open')[0])
    await click(tabs()[1])
    await click(button('Add to lesson'))
    expect(texts()).toEqual([three[0], ...three, three[1], three[2]])
    await press('Escape')
    expect(tabs()[0].getAttribute('aria-selected')).toBe('true')
  })
})

describe('the harmony on the display', () => {
  it('goes up only when it is sent, with the ticked accounts', async () => {
    const api = await open()
    await show('gen 1:1')
    await click(button('Present ▶'))
    api.present.mockClear()
    await openEvent('Feeding the five thousand')
    await click(tick('Luke'))
    expect(api.present).not.toHaveBeenCalled()
    await press('Enter', { ctrlKey: true })
    expect(labels(api)).toEqual(['Matthew 14:13-21', 'Mark 6:30-44', 'John 6:1-13'])
    expect(lastSent(api).groups).toHaveLength(3)
    expect(find('.present-bar__shown')!.title).toContain('Harmony: Feeding the five thousand')
  })
  it('with Follow goes at once, and nothing shows between two events', async () => {
    const waiting: (() => void)[] = []
    let slow = false
    const loadGroups = vi.fn(async (g: RefGroup[]) => {
      if (slow) await new Promise<void>(r => waiting.push(r))
      return fakeGroups(g)
    })
    const api = await open({ loadGroups }, true)
    await show('gen 1:1')
    await click(button('Present ▶'))
    await openEvent('Feeding the five thousand')
    expect(labels(api)).toEqual(FOUR)
    api.present.mockClear()
    slow = true
    await click(button('Next event ›'))
    expect(api.present).not.toHaveBeenCalled()
    await settle(() => waiting.forEach(r => r()))
    expect(lastSent(api).columns!.title).toBe('The people want to make Jesus a king')
    expect(api.present).toHaveBeenCalledTimes(1)
  })
  it('Show on display opens and sends it in one step', async () => {
    const api = await open()
    await click(button('Present ▶'))
    await click(inList('Nicodemus'))
    await click(button('Show on display'))
    await settle()
    expect(labels(api)).toEqual(['John 2:23-3:21'])
    expect(accounts()).toEqual(['John 2:23-3:21'])
  })
})
```

```diff
--- a/tests/renderer/AudioDisplay.test.tsx
+++ b/tests/renderer/AudioDisplay.test.tsx
@@ -83,4 +83,18 @@
   })
 
+  it('puts the chapter being read in place of the harmony, even when that has the verse', async () => {
+    const { last, labels } = await open()
+    await click(button('Present ▶'))
+    if (!find('.harmony')) await click(find('section[aria-label="Harmony"] .section__head button'))
+    await click(document.querySelector<HTMLElement>('[data-event="1"]'))
+    await click(button('Show on display'))
+    await settle()
+    expect(last().columns!.title).toBe('Why Luke wrote')
+    await play()
+    await settle()
+    expect(labels()).toEqual(['Genesis 1'])
+    expect(last().columns).toBeUndefined()
+  })
+
   it('shows the chapter being read with its verse marked; the mark stays on pause and goes at the end', async () => {
     const { last, labels } = await open()
```

- [ ] **Step 2: The tests that list every section or setting**

```diff
--- a/tests/shared/popouts.test.ts
+++ b/tests/shared/popouts.test.ts
@@ -14,5 +14,5 @@
 describe('pop-out panels', () => {
   it('lists every section of both side columns, all of them panel names', () => {
-    expect(POPOUT_PANELS).toEqual(['browse', 'search', 'lists', 'display', 'maps', 'strongs', 'crossrefs', 'notes', 'commentary', 'dictionary'])
+    expect(POPOUT_PANELS).toEqual(['browse', 'search', 'lists', 'display', 'maps', 'harmony', 'strongs', 'crossrefs', 'notes', 'commentary', 'dictionary'])
     for (const p of POPOUT_PANELS) expect(PANEL_NAMES).toContain(p)
   })
```

```diff
--- a/tests/shared/studyOrder.test.ts
+++ b/tests/shared/studyOrder.test.ts
@@ -3,5 +3,5 @@
 import { normalizeStudyPrefs } from '../../src/shared/studyPrefs'
 
-const USUAL = ['display', 'maps', 'strongs', 'crossrefs', 'notes', 'commentary', 'dictionary']
+const USUAL = ['display', 'maps', 'harmony', 'strongs', 'crossrefs', 'notes', 'commentary', 'dictionary']
 
 describe('the order of the Study sections', () => {
@@ -13,5 +13,5 @@
   it('keeps a saved order; sections it does not have go at the bottom, and unknown or repeated ones are dropped', () => {
     expect(normalizeStudyPrefs({ studyOrder: ['notes', 'maps', 'browse', 7, 'notes', 'strongs'] }).studyOrder).toEqual([
-      'notes', 'maps', 'strongs', 'display', 'crossrefs', 'commentary', 'dictionary',
+      'notes', 'maps', 'strongs', 'display', 'harmony', 'crossrefs', 'commentary', 'dictionary',
     ])
   })
@@ -19,12 +19,12 @@
     const order = normalizeStudyOrder(USUAL)
     expect(moveSection(order, 'dictionary', 'maps', 'before').slice(0, 3)).toEqual(['display', 'dictionary', 'maps'])
-    expect(moveSection(order, 'display', 'strongs', 'after').slice(0, 3)).toEqual(['maps', 'strongs', 'display'])
+    expect(moveSection(order, 'display', 'strongs', 'after').slice(0, 4)).toEqual(['maps', 'harmony', 'strongs', 'display'])
     expect(moveSection(order, 'notes', 'notes', 'after')).toEqual(USUAL)
   })
   it('steps past sections that are not in the column just now, and stops at the ends', () => {
     const order = normalizeStudyOrder(USUAL)
-    const shown = order.filter(p => p !== 'display' && p !== 'crossrefs')
-    expect(stepSection(order, shown, 'notes', -1)).toEqual(['display', 'maps', 'notes', 'strongs', 'crossrefs', 'commentary', 'dictionary'])
-    expect(stepSection(order, shown, 'strongs', 1)).toEqual(['display', 'maps', 'crossrefs', 'notes', 'strongs', 'commentary', 'dictionary'])
+    const shown = order.filter(p => p !== 'display' && p !== 'crossrefs' && p !== 'harmony')
+    expect(stepSection(order, shown, 'notes', -1)).toEqual(['display', 'maps', 'harmony', 'notes', 'strongs', 'crossrefs', 'commentary', 'dictionary'])
+    expect(stepSection(order, shown, 'strongs', 1)).toEqual(['display', 'maps', 'harmony', 'crossrefs', 'notes', 'strongs', 'commentary', 'dictionary'])
     expect(stepSection(order, shown, 'maps', -1)).toBeNull()
     expect(stepSection(order, shown, 'dictionary', 1)).toBeNull()
```

```diff
--- a/tests/shared/studyPrefs.test.ts
+++ b/tests/shared/studyPrefs.test.ts
@@ -13,10 +13,10 @@
   it('keeps good values', () => {
     const prefs = {
-      theme: 'dark', view: 'selected', text: { font: 'Arial', size: 24, numbers: false, layout: 'paragraph' }, chapter: { bookId: 43, chapter: 3 }, map: null, front: 'text', follow: false, lessonKeys: false, captions: false, markReading: false, followAudio: true,
+      theme: 'dark', view: 'selected', text: { font: 'Arial', size: 24, numbers: false, layout: 'paragraph' }, chapter: { bookId: 43, chapter: 3 }, map: null, harmony: '72', front: 'harmony', follow: false, lessonKeys: false, captions: false, markReading: false, followAudio: true,
       clicks: { crossRef: 'add', search: 'add', browse: 'add' },
       columns: DEFAULT_COLUMN_WIDTHS,
       commentary: 'jfb',
       dictionary: 'smith',
-      studyOrder: ['notes', 'maps', 'display', 'strongs', 'crossrefs', 'commentary', 'dictionary'],
+      studyOrder: ['notes', 'maps', 'display', 'harmony', 'strongs', 'crossrefs', 'commentary', 'dictionary'],
       planTitle: 'Our church',
     }
@@ -24,4 +24,9 @@
   })
 
+  it('forgets an event that is not in the harmony', () => {
+    const { harmony, front } = normalizeStudyPrefs({ harmony: '999', front: 'harmony' })
+    expect({ harmony, front }).toEqual({ harmony: null, front: 'text' })
+  })
+
   it('keeps the text size within limits', () => {
     expect(normalizeStudyPrefs({ text: { size: 500 } }).text.size).toBe(60)
```

```diff
--- a/tests/main/userDb.test.ts
+++ b/tests/main/userDb.test.ts
@@ -214,7 +214,7 @@
 
 describe('UserDb study window', () => {
-  it('folds only the Lists, Notes and Dictionary sections the first time', () => {
+  it('folds only the Lists, Notes, Dictionary and Harmony sections the first time', () => {
     const db = open(newPath())
-    expect(PANEL_NAMES.filter(p => db.getPanelCollapsed(p))).toEqual(['lists', 'notes', 'dictionary'])
+    expect(PANEL_NAMES.filter(p => db.getPanelCollapsed(p))).toEqual(['lists', 'notes', 'dictionary', 'harmony'])
     db.setPanelCollapsed('lists', false)
     expect(db.getPanelCollapsed('lists')).toBe(false)
```

```diff
--- a/tests/renderer/StudyOrder.test.tsx
+++ b/tests/renderer/StudyOrder.test.tsx
@@ -42,5 +42,5 @@
     expect(all('[class*="is-drop"]')).toEqual([])
     expect(api.setStudyPrefs).toHaveBeenLastCalledWith(
-      expect.objectContaining({ studyOrder: ['display', 'maps', 'dictionary', 'strongs', 'crossrefs', 'notes', 'commentary'] }),
+      expect.objectContaining({ studyOrder: ['display', 'maps', 'harmony', 'dictionary', 'strongs', 'crossrefs', 'notes', 'commentary'] }),
     )
   })
```

- [ ] **Step 3:** Run them. Expected: they fail, there is no Harmony section.
- [ ] **Step 4: A new section, and what is remembered**

```diff
--- a/src/shared/panels.ts
+++ b/src/shared/panels.ts
@@ -1,8 +1,8 @@
 /** Everything that folds: "find" and "study" are columns, the rest are sections. */
-export const PANEL_NAMES = ['find', 'study', 'browse', 'search', 'lists', 'strongs', 'crossrefs', 'notes', 'commentary', 'dictionary', 'display', 'maps'] as const
+export const PANEL_NAMES = ['find', 'study', 'browse', 'search', 'lists', 'strongs', 'crossrefs', 'notes', 'commentary', 'dictionary', 'display', 'maps', 'harmony'] as const
 export type PanelName = (typeof PANEL_NAMES)[number]
 
 export const isPanelName = (x: unknown): x is PanelName => (PANEL_NAMES as readonly unknown[]).includes(x)
 
-/** Folded the first time the app runs (Notes and Dictionary: the Study column is full already, and asking for one opens it). */
-export const FOLDED_AT_FIRST: readonly PanelName[] = ['lists', 'notes', 'dictionary']
+/** Folded the first time the app runs (Notes, Dictionary and Harmony: the Study column is full already, and asking for one opens it). */
+export const FOLDED_AT_FIRST: readonly PanelName[] = ['lists', 'notes', 'dictionary', 'harmony']
```

```diff
--- a/src/shared/popouts.ts
+++ b/src/shared/popouts.ts
@@ -8,4 +8,5 @@
   'display',
   'maps',
+  'harmony',
   'strongs',
   'crossrefs',
@@ -25,4 +26,5 @@
   display: 'Display',
   maps: 'Maps',
+  harmony: 'Harmony',
   strongs: "Strong's",
   crossrefs: 'Cross-references',
@@ -39,4 +41,5 @@
   display: { width: 640, height: 440 },
   maps: { width: 560, height: 620 },
+  harmony: { width: 420, height: 640 },
   strongs: { width: 420, height: 600 },
   crossrefs: { width: 420, height: 600 },
```

```diff
--- a/src/shared/studyOrder.ts
+++ b/src/shared/studyOrder.ts
@@ -2,5 +2,5 @@
 
 /** The Study column's sections in their usual order. */
-export const STUDY_SECTIONS = ['display', 'maps', 'strongs', 'crossrefs', 'notes', 'commentary', 'dictionary'] as const satisfies readonly PopoutPanel[]
+export const STUDY_SECTIONS = ['display', 'maps', 'harmony', 'strongs', 'crossrefs', 'notes', 'commentary', 'dictionary'] as const satisfies readonly PopoutPanel[]
 export type StudySection = (typeof STUDY_SECTIONS)[number]
 
```

```diff
--- a/src/main/userDb.ts
+++ b/src/main/userDb.ts
@@ -106,4 +106,5 @@
   display: 'displaySectionCollapsed',
   maps: 'mapsSectionCollapsed',
+  harmony: 'harmonySectionCollapsed',
 }
 
```

```diff
--- a/src/shared/studyPrefs.ts
+++ b/src/shared/studyPrefs.ts
@@ -4,4 +4,5 @@
 import { FIRST_CHAPTER, normalizeChapter, type ChapterRef } from './chapters'
 import { normalizeStudyOrder, type StudySection } from './studyOrder'
+import { entryById } from './harmony'
 import type { MapView } from './maps'
 import { DEFAULT_PLAN_TITLE, PLAN_TITLE_MAX } from './readingPlan'
@@ -11,6 +12,6 @@
 export type ReadingViewMode = 'chapter' | 'selected'
 
-/** What the reading pane shows: the text, or the open map. */
-export type ReadingFront = 'text' | 'map'
+/** What the reading pane shows: the text, the open map, or the open event of the harmony. */
+export type ReadingFront = 'text' | 'map' | 'harmony'
 
 /** The map open in the reading pane, and the part of it being looked at. */
@@ -42,4 +43,6 @@
   chapter: ChapterRef
   map: OpenMap | null
+  /** The event of the harmony of the Gospels that is open ("72"), or null. */
+  harmony: string | null
   front: ReadingFront
   /** Send every change to the display at once while presenting. */
@@ -77,4 +80,5 @@
   chapter: FIRST_CHAPTER,
   map: null,
+  harmony: null,
   front: 'text',
   follow: true,
@@ -106,4 +110,5 @@
   const view = normalizeMapView(m.view)
   const map = typeof m.id === 'string' && m.id !== '' && view ? { id: m.id, view } : null
+  const harmony = typeof r.harmony === 'string' && entryById(r.harmony) ? r.harmony : null
   return {
     theme: r.theme === 'dark' ? 'dark' : 'light',
@@ -117,5 +122,6 @@
     chapter: normalizeChapter(r.chapter),
     map,
-    front: map && r.front === 'map' ? 'map' : 'text',
+    harmony,
+    front: map && r.front === 'map' ? 'map' : harmony && r.front === 'harmony' ? 'harmony' : 'text',
     follow: typeof r.follow === 'boolean' ? r.follow : D.follow,
     clicks: {
```

- [ ] **Step 5: The word under the pointer**, now shared with the harmony: `src/renderer/src/control/wordUnder.ts`

```ts
import { lookupTarget, pointInRects, type VersePoint } from '../../../shared/strongs'
import type { BibleVerse } from '../../../shared/types'
import { pointToVerseOffset, verseTextRange } from './selection'

/** The text node and offset under a screen point. */
function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  const doc = document as Document & {
    caretPositionFromPoint?(x: number, y: number): { offsetNode: Node; offset: number } | null
    caretRangeFromPoint?(x: number, y: number): Range | null
  }
  const p = doc.caretPositionFromPoint?.(x, y)
  if (p) return { node: p.offsetNode, offset: p.offset }
  const r = doc.caretRangeFromPoint?.(x, y)
  return r ? { node: r.startContainer, offset: r.startOffset } : null
}

/** The word of `verses` under the pointer, only if the pointer is really over it (not nearby blank space). */
export function wordUnder(root: HTMLElement | null, verses: BibleVerse[], x: number, y: number): { p: VersePoint; tagged: boolean; range: Range } | null {
  const caret = root ? caretAt(x, y) : null
  const p = root && caret ? pointToVerseOffset(root, caret.node, caret.offset) : null
  const found = p ? lookupTarget(verses, p) : null
  if (!root || !p || !found) return null
  const { start, end } = found.kind === 'tagged' ? found.span : found
  const range = verseTextRange(root, `${p.bookId}.${p.chapter}.${p.verse}`, start, end)
  if (!range || !pointInRects(Array.from(range.getClientRects()), x, y)) return null
  return { p, tagged: found.kind === 'tagged', range }
}
```

- [ ] **Step 6: Which event is open**, `src/renderer/src/control/useHarmonyTab.ts`

```ts
import { useEffect, useMemo, useRef, useState } from 'react'
import { accountPassages, entryById, toColumns, type HarmonyColumns, type HarmonyEntry } from '../../../shared/harmony'
import type { StudyPrefs } from '../../../shared/studyPrefs'
import type { DisplayGroup } from '../../../shared/types'

export interface HarmonyTab {
  /** The open event, or null. */
  entry: HarmonyEntry | null
  /** The books whose accounts are unticked. */
  hidden: ReadonlySet<number>
  /** The ticked accounts with their verses; null until they have loaded. */
  shown: HarmonyColumns | null
  failed: boolean
  open(id: string): void
  toggle(bookId: number): void
  reload(): void
  close(): void
}

const NONE: ReadonlySet<number> = new Set()

/** The reading pane's harmony tab: which event is open (remembered), its verses, and which accounts are ticked. */
export function useHarmonyTab(prefs: StudyPrefs | null, update: (patch: Partial<StudyPrefs>) => void): HarmonyTab {
  const entry = entryById(prefs?.harmony ?? null)
  const id = entry?.id ?? null
  const [loaded, setLoaded] = useState<{ id: string; groups: DisplayGroup[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  const [ticks, setTicks] = useState<{ id: string | null; hidden: ReadonlySet<number> }>({ id: null, hidden: NONE })
  const hidden = ticks.id === id ? ticks.hidden : NONE
  const loads = useRef(0)

  useEffect(() => {
    const mine = ++loads.current
    setFailed(false)
    if (!entry) {
      setLoaded(null)
      return
    }
    window.bible.control.loadGroups(entry.accounts.flatMap(accountPassages)).then(
      groups => mine === loads.current && setLoaded({ id: entry.id, groups }),
      () => mine === loads.current && setFailed(true),
    )
  }, [id, tries])

  const shown = useMemo(() => (entry && loaded?.id === id ? toColumns(entry, loaded.groups, hidden) : null), [id, loaded, hidden])

  return {
    entry,
    hidden,
    shown,
    failed,
    open: next => update({ harmony: next, front: 'harmony' }),
    toggle: bookId => {
      if (!entry) return
      const next = new Set(hidden)
      if (!next.delete(bookId)) next.add(bookId)
      // The last one stays.
      if (next.size < entry.accounts.length) setTicks({ id, hidden: next })
    },
    reload: () => setTries(n => n + 1),
    close: () => update({ harmony: null, ...(prefs?.front === 'harmony' && { front: 'text' as const }) }),
  }
}
```

```diff
--- a/src/renderer/src/control/useMapTab.ts
+++ b/src/renderer/src/control/useMapTab.ts
@@ -12,5 +12,5 @@
   /** The part of the open map being looked at. */
   view: MapView
-  /** What the reading pane shows; always 'text' without a map. */
+  /** What the reading pane shows; never 'map' without one. */
   front: ReadingFront
   /** Opens a map and brings it forward: at the given view, else as last seen (the same map) or whole. */
@@ -45,5 +45,5 @@
   // A remembered map that is no longer in the catalog is forgotten.
   useEffect(() => {
-    if (catalog && saved && !entry) update({ map: null, front: 'text' })
+    if (catalog && saved && !entry) update({ map: null, front: savedFront === 'map' ? 'text' : savedFront })
   }, [catalog, saved?.id])
 
@@ -53,5 +53,5 @@
     entry,
     view,
-    front: entry ? savedFront : 'text',
+    front: savedFront === 'map' && !entry ? 'text' : savedFront,
     open: (id, at) => {
       cancelSave()
@@ -84,5 +84,5 @@
     close: () => {
       cancelSave()
-      update({ map: null, front: 'text' })
+      update({ map: null, front: savedFront === 'map' ? 'text' : savedFront })
     },
   }
```

- [ ] **Step 7: The section**, `src/renderer/src/control/HarmonyPanel.tsx`

```tsx
import { useEffect, useRef, useState } from 'react'
import { chapterLabel, type ChapterRef } from '../../../shared/chapters'
import { accountTags, entriesForChapter, entryById, searchHarmony, type HarmonyEntry } from '../../../shared/harmony'
import type { BibleIndex } from '../../../shared/types'
import './harmony.css'

interface Props {
  /** The chapter open in the reading pane (null in the selected-verses view): its events are listed first. */
  chapter: ChapterRef | null
  index: BibleIndex | null
  /** The event open in the reading pane. */
  open: string | null
  presenting: boolean
  onOpen(id: string): void
  onShow(id: string): void
}

/** The Harmony section: events for the chapter being read, then the life of Christ in order, with a search. */
export function HarmonyPanel({ chapter, index, open, presenting, onOpen, onShow }: Props) {
  const [text, setText] = useState('')
  const [selected, setSelected] = useState<string | null>(open)
  // Another event opened in the pane (Next event, or from a verse) is the one chosen here, and in view.
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    setSelected(open)
    const el = list.current
    const row = el?.querySelector(`[data-event="${open}"]`)
    if (!el || !row) return
    // Only the list moves, not the column it is in.
    const [box, at] = [el.getBoundingClientRect(), row.getBoundingClientRect()]
    if (at.top < box.top || at.bottom > box.bottom) el.scrollTop += at.top - box.top - box.height / 3
  }, [open])
  const here = chapter ? entriesForChapter(chapter) : []
  const periods = searchHarmony(text, index)
  const chosen = entryById(selected)

  const item = (e: HarmonyEntry) => (
    <li key={e.id}>
      <button
        type="button"
        className={`maps__item harmony__item${e.part ? ' harmony__item--part' : ''}${e.id === selected ? ' is-selected' : ''}`}
        aria-pressed={e.id === selected}
        data-event={e.id}
        onClick={() => setSelected(e.id)}
        onDoubleClick={() => onOpen(e.id)}
        onKeyDown={k => {
          if (k.key !== 'Enter') return
          k.preventDefault()
          onOpen(e.id)
        }}
      >
        <span className="harmony__name">{e.title}</span> <span className="maps__source">{accountTags(e)}</span>
      </button>
    </li>
  )

  return (
    <div className="maps harmony">
      {chapter && here.length > 0 && (
        <div className="maps__chapter harmony__chapter">
          <h4 className="maps__heading">For {chapterLabel(chapter)}</h4>
          <ul className="maps__list">{here.map(item)}</ul>
        </div>
      )}
      <input
        className="maps__filter"
        type="search"
        placeholder="Search events, or type a reference"
        aria-label="Search events"
        value={text}
        onChange={e => setText(e.target.value)}
      />
      <div className="maps__all" ref={list}>
        {periods.map(p => (
          <div key={p.title}>
            <h4 className="maps__heading">{p.title}</h4>
            <ul className="maps__list">{p.entries.map(item)}</ul>
          </div>
        ))}
        {periods.length === 0 && <p className="muted">No events match “{text.trim()}”.</p>}
      </div>
      {chosen && (
        <div className="harmony__chosen">
          <strong>{chosen.title}</strong>
          <div>{chosen.accounts.map(a => a.label).join(' · ')}</div>
          <div className="maps__actions">
            <button type="button" className="btn" onClick={() => onOpen(chosen.id)}>
              Open
            </button>
            {presenting && (
              <button type="button" className="btn" onClick={() => onShow(chosen.id)}>
                Show on display
              </button>
            )}
          </div>
        </div>
      )}
      <p className="harmony__credit">
        Order: A. T. Robertson, <i>A Harmony of the Gospels</i>, 1922 · public domain. Others put some events in a different order.
      </p>
    </div>
  )
}
```

- [ ] **Step 8: The tab**, `src/renderer/src/control/HarmonyView.tsx`

```tsx
import { useEffect, useRef, type MouseEvent, type RefObject } from 'react'
import { bookById } from '../../../shared/books'
import { columnGroups, stepEntry, type HarmonyAccount } from '../../../shared/harmony'
import type { ReadingText, Theme } from '../../../shared/studyPrefs'
import type { VersePoint } from '../../../shared/strongs'
import type { VerseRange } from '../../../shared/types'
import { setHighlight } from '../verse/highlights'
import { ReadingView } from './ReadingView'
import { verseTextRange } from './selection'
import type { HarmonyTab } from './useHarmonyTab'
import { wordUnder } from './wordUnder'
import './harmony.css'

interface Props {
  tab: HarmonyTab
  text: ReadingText
  theme: Theme
  scrollerRef: RefObject<HTMLDivElement | null>
  strongsEnabled: boolean
  strongsMark: VerseRange | null
  onLookup(p: VersePoint): void
  /** Opens an account's chapter in the text. */
  onAccount(account: HarmonyAccount): void
}

/** The open event in the reading pane: what each Gospel tells, side by side. */
export function HarmonyView({ tab, text, theme, scrollerRef, strongsEnabled, strongsMark, onLookup, onAccount }: Props) {
  const { entry, shown, hidden, failed } = tab
  const verses = shown?.groups.flatMap(g => g.verses) ?? []
  const lastId = useRef<string | null>(null)

  // Another event starts at the top; a tick does not move the text.
  useEffect(() => {
    if (!shown || lastId.current === entry?.id) return
    lastId.current = entry?.id ?? null
    scrollerRef.current?.scrollTo({ top: 0, left: 0 })
  }, [entry?.id, shown])

  useEffect(() => {
    const el = scrollerRef.current
    const m = strongsMark
    setHighlight('strongs-current', el && m ? verseTextRange(el, `${m.bookId}.${m.chapter}.${m.verse}`, m.start, m.end) : null)
  }, [strongsMark, shown, text, theme])
  useEffect(() => () => {
    setHighlight('strongs-hover', null)
    setHighlight('strongs-current', null)
  }, [])

  if (!entry) return null
  const before = stepEntry(entry, -1)
  const after = stepEntry(entry, 1)

  const move = (e: MouseEvent) => {
    const el = scrollerRef.current
    if (!strongsEnabled || !el) return
    const hit = wordUnder(el, verses, e.clientX, e.clientY)
    setHighlight('strongs-hover', hit?.tagged ? hit.range : null)
    el.style.cursor = hit?.tagged ? 'pointer' : ''
  }
  // A click (no text dragged) looks up the word under the pointer.
  const up = (e: MouseEvent) => {
    if (e.button !== 0 || !(window.getSelection()?.isCollapsed ?? true)) return
    const hit = wordUnder(scrollerRef.current, verses, e.clientX, e.clientY)
    if (hit) onLookup(hit.p)
  }

  return (
    <div className="harmony-view">
      <div className="harmony-view__bar">
        <button type="button" className="btn" title={before?.title} disabled={!before} onClick={() => before && tab.open(before.id)}>
          ‹ Previous event
        </button>
        <h2 className="harmony-view__title">{entry.title}</h2>
        <button type="button" className="btn" title={after?.title} disabled={!after} onClick={() => after && tab.open(after.id)}>
          Next event ›
        </button>
      </div>
      {entry.accounts.length > 1 && (
        <div className="harmony-view__ticks" role="group" aria-label="Accounts to show">
          {entry.accounts.map(a => {
            const on = !hidden.has(a.bookId)
            return (
              <label key={a.bookId}>
                <input type="checkbox" checked={on} disabled={on && hidden.size === entry.accounts.length - 1} onChange={() => tab.toggle(a.bookId)} />
                {bookById(a.bookId).name}
              </label>
            )
          })}
        </div>
      )}
      <div className="harmony-view__scroll" ref={scrollerRef} onMouseMove={move} onMouseUp={up} onMouseLeave={() => setHighlight('strongs-hover', null)}>
        {failed ? (
          <p className="error-text" role="alert">
            Couldn&apos;t load the accounts.{' '}
            <button type="button" className="btn" onClick={tab.reload}>
              Retry
            </button>
          </p>
        ) : (
          shown && (
            <div className="harmony-view__columns">
              {columnGroups(shown.groups, shown.columns).map(({ label, groups }) => (
                <section className="harmony-view__account" key={label} aria-label={label}>
                  <h3>
                    <button type="button" className="link-btn" title="Open this chapter" onClick={() => onAccount(entry.accounts.find(a => a.label === label)!)}>
                      {label}
                    </button>
                  </h3>
                  <ReadingView groups={groups} text={text} theme={theme} marked={[]} headings={false} onVerseNumber={v => onAccount({ bookId: v.bookId, label, verses: 1, spans: [[v.chapter, v.verse, v.chapter, v.verse]] })} />
                </section>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  )
}
```

and their looks, `src/renderer/src/control/harmony.css`

```css
/* Room for the chapter's events, the list and the chosen event. */
.section--harmony.section--open {
  min-height: 400px;
}

/* Its own window may be smaller than that. */
.popout > .section--harmony.section--open {
  min-height: 0;
}

.harmony__item {
  display: flex;
  gap: 6px;
  align-items: baseline;
}

.harmony__item--part {
  padding-left: 20px;
}

.harmony__name {
  flex: 1;
}

.harmony__chapter {
  flex: none;
  box-sizing: border-box;
  max-height: 30%;
  overflow-y: auto;
}

.harmony__chosen {
  padding: 6px;
  border: 1px solid var(--border);
  border-radius: 4px;
}

.harmony__credit {
  margin: 0;
  color: var(--muted);
  font-size: 11px;
}

.harmony-view {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  height: 100%;
  min-height: 0;
}

.harmony-view__bar {
  display: flex;
  gap: 8px;
  align-items: center;
}

.harmony-view__bar .btn {
  flex: none;
}

.harmony-view__title {
  flex: 1;
  margin: 0;
  font-size: 16px;
  text-align: center;
}

.harmony-view__ticks {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  justify-content: center;
}

.harmony-view__ticks label {
  display: flex;
  gap: 4px;
  align-items: center;
}

.harmony-view__scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

/* Side by side at a width that can be read; a narrow pane scrolls sideways. */
.harmony-view__columns {
  display: grid;
  grid-auto-columns: minmax(165px, 1fr);
  grid-auto-flow: column;
}

.harmony-view__account {
  padding: 0 6px;
}

.harmony-view__account + .harmony-view__account {
  border-left: 1px solid var(--border);
}

.harmony-view__account h3 {
  position: sticky;
  top: 0;
  z-index: 1;
  margin: 0;
  padding: 2px 0 6px;
  background: var(--panel);
  font-size: 14px;
}
```

- [ ] **Step 9: Join them to the study window**

```diff
--- a/src/renderer/src/control/ReadingPane.tsx
+++ b/src/renderer/src/control/ReadingPane.tsx
@@ -2,5 +2,5 @@
 import { chapterLabel, nextChapter, prevChapter, type ChapterRef } from '../../../shared/chapters'
 import type { ClickMods, VerseRef } from '../../../shared/pickerSelection'
-import { lookupTarget, pointInRects, type VersePoint } from '../../../shared/strongs'
+import type { VersePoint } from '../../../shared/strongs'
 import { toVerseText } from '../../../shared/exportVerses'
 import type { ReadingFront, ReadingText, ReadingViewMode, Theme } from '../../../shared/studyPrefs'
@@ -11,7 +11,8 @@
 import { PreviewMenu } from './PreviewMenu'
 import { ReadingView } from './ReadingView'
-import { pointToVerseOffset, selectionToRanges, verseTextRange } from './selection'
+import { selectionToRanges, verseTextRange } from './selection'
 import type { ScrollRequest } from './useReading'
 import type { VerseAudioActions } from './verseAudioMenu'
+import { wordUnder } from './wordUnder'
 
 interface Anchor {
@@ -23,5 +24,5 @@
 const TOOLBAR_HEIGHT = 40
 const MENU_WIDTH = 190
-const MENU_HEIGHT = 370
+const MENU_HEIGHT = 400
 /** The verse-audio items, at most five and a separator. */
 const AUDIO_MENU_HEIGHT = 170
@@ -88,20 +89,12 @@
   /** The map viewer, shown while the map tab is in front. */
   map: ReactNode
+  /** The open event of the harmony: its title and its view; null or missing when none is open. */
+  harmony?: { title: string; view: ReactNode; onClose(): void } | null
+  /** "Show in harmony" on a right-clicked verse; null when it is in no event. */
+  harmonyAction?(verse: VerseRef): (() => void) | null
   /** The audio bar, always at the bottom of the pane (also when a map is in front). */
   audio?: ReactNode
 }
 
-/** The text node and offset under a screen point. */
-function caretAt(x: number, y: number): { node: Node; offset: number } | null {
-  const doc = document as Document & {
-    caretPositionFromPoint?(x: number, y: number): { offsetNode: Node; offset: number } | null
-    caretRangeFromPoint?(x: number, y: number): Range | null
-  }
-  const p = doc.caretPositionFromPoint?.(x, y)
-  if (p) return { node: p.offsetNode, offset: p.offset }
-  const r = doc.caretRangeFromPoint?.(x, y)
-  return r ? { node: r.startContainer, offset: r.startOffset } : null
-}
-
 export function ReadingPane(props: Props) {
   const { chapter, group, view, passages, selected, text, theme, target, scrollerRef, strongsMark, playing = null } = props
@@ -115,4 +108,7 @@
   const after = nextChapter(chapter)
   const showMap = props.mapTitle !== null && props.front === 'map'
+  const harmony = props.harmony ?? null
+  const showHarmony = harmony !== null && props.front === 'harmony'
+  const showText = !showMap && !showHarmony
 
   useLayoutEffect(() => {
@@ -127,5 +123,5 @@
   const lastPlaying = useRef<string | null>(null)
   const scrollDue = useRef(false)
-  const busy = showMap || menu !== null || props.words.length > 0
+  const busy = !showText || menu !== null || props.words.length > 0
   useEffect(() => {
     const el = scrollerRef.current
@@ -152,6 +148,7 @@
   }, [menu])
 
-  // Tint the looked-up word.
+  // Tint the looked-up word. (In the harmony, its own view does.)
   useEffect(() => {
+    if (showHarmony) return
     const el = scrollerRef.current
     const m = strongsMark
@@ -160,5 +157,5 @@
       el && m ? verseTextRange(el, `${m.bookId}.${m.chapter}.${m.verse}`, m.start, m.end) : null,
     )
-  }, [strongsMark, group, selected, view, text, theme])
+  }, [strongsMark, group, selected, view, text, theme, showHarmony])
 
   useEffect(() => () => {
@@ -167,21 +164,10 @@
   }, [])
 
-  // The word under the pointer, only if the pointer is really over it (not nearby blank space).
-  const wordUnder = (x: number, y: number) => {
-    const root = scrollerRef.current
-    const caret = root ? caretAt(x, y) : null
-    const p = root && caret ? pointToVerseOffset(root, caret.node, caret.offset) : null
-    const found = p ? lookupTarget(verses, p) : null
-    if (!root || !p || !found) return null
-    const { start, end } = found.kind === 'tagged' ? found.span : found
-    const range = verseTextRange(root, `${p.bookId}.${p.chapter}.${p.verse}`, start, end)
-    if (!range || !pointInRects(Array.from(range.getClientRects()), x, y)) return null
-    return { p, tagged: found.kind === 'tagged', range }
-  }
+  const wordAt = (x: number, y: number) => wordUnder(scrollerRef.current, verses, x, y)
 
   const handleMouseMove = (e: ReactMouseEvent<HTMLDivElement>) => {
     const el = scrollerRef.current
     if (!props.strongsEnabled || !el) return
-    const hit = wordUnder(e.clientX, e.clientY)
+    const hit = wordAt(e.clientX, e.clientY)
     setHighlight('strongs-hover', hit?.tagged ? hit.range : null)
     el.style.cursor = hit?.tagged ? 'pointer' : ''
@@ -195,5 +181,5 @@
       setAnchor(null)
       // A click (no text dragged) looks up the word under the pointer.
-      const hit = e.button === 0 ? wordUnder(e.clientX, e.clientY) : null
+      const hit = e.button === 0 ? wordAt(e.clientX, e.clientY) : null
       if (hit) props.onLookup(hit.p)
       return
@@ -224,5 +210,5 @@
       y: Math.min(e.clientY, Math.max(0, window.innerHeight - height)),
       verse: at,
-      point: wordUnder(e.clientX, e.clientY)?.p ?? null,
+      point: wordAt(e.clientX, e.clientY)?.p ?? null,
       hasText: (window.getSelection()?.toString().trim() ?? '') !== '',
     })
@@ -253,5 +239,5 @@
   return (
     <main className="panel reading-pane">
-      {props.mapTitle !== null && (
+      {(props.mapTitle !== null || harmony) && (
         <div className="reading-tabs" role="tablist" aria-label="Reading pane">
           <button
@@ -259,9 +245,10 @@
             role="tab"
             className="reading-tabs__tab"
-            aria-selected={!showMap}
+            aria-selected={showText}
             onClick={() => props.onFront('text')}
           >
             {view === 'selected' ? 'Selected verses' : chapterLabel(chapter)}
           </button>
+          {props.mapTitle !== null && (
           <span className="reading-tabs__map">
             <button
@@ -278,11 +265,29 @@
             </button>
           </span>
-          {showMap && addToLesson}
+          )}
+          {harmony && (
+            <span className="reading-tabs__map">
+              <button
+                type="button"
+                role="tab"
+                className="reading-tabs__tab"
+                aria-selected={showHarmony}
+                onClick={() => props.onFront('harmony')}
+              >
+                Harmony: {harmony.title}
+              </button>
+              <button type="button" className="icon-btn" aria-label="Close harmony" title="Close harmony" onClick={harmony.onClose}>
+                ✕
+              </button>
+            </span>
+          )}
+          {!showText && addToLesson}
         </div>
       )}
       {props.lessonStrip}
       {showMap && <div className="reading-pane__map">{props.map}</div>}
+      {showHarmony && <div className="reading-pane__map">{harmony.view}</div>}
 
-      <div className="reading-pane__text" hidden={showMap}>
+      <div className="reading-pane__text" hidden={!showText}>
         <div className="reading-pane__bar">
           <div className="reading-pane__chapters">
@@ -390,4 +395,5 @@
           onAddMemory={menu.verse && props.onAddMemory ? () => props.onAddMemory!(menu.verse!) : null}
           lookUp={heading && menu.point ? { heading, onLookUp: () => props.onDictionary?.(menu.point!) } : null}
+          onHarmony={menu.verse ? (props.harmonyAction?.(menu.verse) ?? null) : null}
           verseAudio={menu.verse ? (props.verseAudioMenu?.(menu.verse) ?? null) : null}
         />
```

```diff
--- a/src/renderer/src/control/PreviewMenu.tsx
+++ b/src/renderer/src/control/PreviewMenu.tsx
@@ -32,4 +32,6 @@
   /** Adds the right-clicked verse, or its selected passage, to the memory verses; null when no verse was. */
   onAddMemory?: (() => void) | null
+  /** Opens the right-clicked verse's event in the harmony of the Gospels; null when it has none. */
+  onHarmony?: (() => void) | null
   /** The dictionary article on the right-clicked word; null when it has none. */
   lookUp?: { heading: string; onLookUp(): void } | null
@@ -53,4 +55,5 @@
   onAddNote,
   onAddMemory,
+  onHarmony,
   lookUp,
 }: Props) {
@@ -114,4 +117,5 @@
           {item('Add note…', onAddNote, { enabled: true })}
           {onAddMemory && item('Add to memory verses', onAddMemory, { enabled: true })}
+          {onHarmony && item('Show in harmony', onHarmony, { enabled: true })}
           <div className="context-menu__sep" role="separator" />
         </>
```

```diff
--- a/src/renderer/src/control/ControlScreen.tsx
+++ b/src/renderer/src/control/ControlScreen.tsx
@@ -9,4 +9,5 @@
 import { DEFAULT_LESSON_EXPORT_PREFS } from '../../../shared/lessonExport'
 import { findMap, stepLabel, stepProblem, withCatalogTitles } from '../../../shared/lessonCheck'
+import { accountPassages, entryById, entryForVerse, toColumns } from '../../../shared/harmony'
 import { toDisplayMap, type MapEntry } from '../../../shared/maps'
 import { WHOLE_VIEW } from '../../../shared/mapView'
@@ -71,4 +72,6 @@
 import { Section, type SectionPopout } from './Section'
 import { SidePanel } from './SidePanel'
+import { HarmonyPanel } from './HarmonyPanel'
+import { HarmonyView } from './HarmonyView'
 import { MapsPanel } from './MapsPanel'
 import { MapViewer } from './MapViewer'
@@ -100,4 +103,5 @@
 import { useSelection } from './useSelection'
 import { verseAudioItems, type VerseAudioActions } from './verseAudioMenu'
+import { useHarmonyTab } from './useHarmonyTab'
 import { useMapTab } from './useMapTab'
 import { usePopouts } from './usePopouts'
@@ -108,5 +112,5 @@
 const READING_LINE_HEIGHT = 1.6
 const subscribeExportProgress: ControlApi['onExportProgress'] = cb => api().onExportProgress(cb)
-const SECTION_CLASS: Partial<Record<PopoutPanel, string>> = { display: 'section--display', commentary: 'section--commentary', dictionary: 'section--commentary section--dictionary' }
+const SECTION_CLASS: Partial<Record<PopoutPanel, string>> = { display: 'section--display', harmony: 'section--harmony', commentary: 'section--commentary', dictionary: 'section--commentary section--dictionary' }
 /** The side column each section sits in. */
 const FIND_SECTIONS: readonly PopoutPanel[] = ['browse', 'search', 'lists']
@@ -159,4 +163,7 @@
   const mapTab = useMapTab(maps, savedPrefs, updatePrefs)
   const mapFront = mapTab.front === 'map' && mapTab.entry !== null
+  const harmony = useHarmonyTab(savedPrefs, updatePrefs)
+  const harmonyFront = mapTab.front === 'harmony' && harmony.entry !== null
+  const harmonyRef = useRef<HTMLDivElement>(null)
   // Choosing or reading verses shows the text.
   const toText = () => mapTab.setFront('text')
@@ -231,11 +238,17 @@
     [mapFront, mapTab.entry, mapTab.view],
   )
-  const inFront = useMemo<Shown>(
+  const chosenNow = useMemo<Shown>(
     () =>
       shownMap
         ? { ...NOTHING_SHOWN, map: shownMap }
+        : harmonyFront && harmony.shown
+        ? { ...NOTHING_SHOWN, ...harmony.shown }
         : { passages: selection.passages, groups: selection.groups, strongs: shownStrongs, map: null },
-    [shownMap, selection.passages, selection.groups, shownStrongs],
+    [shownMap, harmonyFront, harmony.shown, selection.passages, selection.groups, shownStrongs],
   )
+  // While an event's verses load, what was in front before stays, so nothing in between reaches the class.
+  const lastFront = useRef<Shown>(NOTHING_SHOWN)
+  const inFront = harmonyFront && !harmony.shown ? lastFront.current : chosenNow
+  lastFront.current = inFront
   const presenting = usePresenting(inFront, {
     follow: prefs.follow,
@@ -250,4 +263,17 @@
     presenting.showNow({ ...NOTHING_SHOWN, map: toDisplayMap(entry, view) })
   }
+  // The same for an event. A later choice wins if its verses are slow to load.
+  const eventsShown = useRef(0)
+  const showEventNow = (id: string) => {
+    const entry = entryById(id)
+    if (!entry) return
+    const n = ++eventsShown.current
+    const hidden = harmony.entry?.id === id ? harmony.hidden : new Set<number>()
+    harmony.open(id)
+    void api()
+      .loadGroups(entry.accounts.flatMap(accountPassages))
+      .then(groups => n === eventsShown.current && presenting.showNow({ ...NOTHING_SHOWN, ...toColumns(entry, groups, hidden) }))
+      .catch(() => {})
+  }
   const [scrollTop, setScrollTop] = useState(0)
   const [words, setWords] = useState<VerseRange[]>([])
@@ -490,5 +516,5 @@
   /** The dictionary keys for a word in the text. */
   const keysOf = (p: VersePoint) => {
-    const verse = [reading.group, ...selection.groups].flatMap(g => g?.verses ?? []).find(v => v.bookId === p.bookId && v.chapter === p.chapter && v.verse === p.verse)
+    const verse = [reading.group, ...selection.groups, ...(harmony.shown?.groups ?? [])].flatMap(g => g?.verses ?? []).find(v => v.bookId === p.bookId && v.chapter === p.chapter && v.verse === p.verse)
     return verse ? keysAt(verse.text, p.offset, strongsAt(verse.strongs ?? [], p.offset)?.id ?? null) : []
   }
@@ -592,4 +618,5 @@
     reading.reload()
     selection.reload()
+    harmony.reload()
     await presenting.refresh()
   }
@@ -730,5 +757,5 @@
   const onCopyKey = useRef<(e: ClipboardEvent) => void>(() => {})
   onCopyKey.current = e => {
-    if (e.defaultPrevented || !e.clipboardData || dialogOpen || helpOpen || mapFront || selection.groups.length === 0) return
+    if (e.defaultPrevented || !e.clipboardData || dialogOpen || helpOpen || mapFront || harmonyFront || selection.groups.length === 0) return
     if (isTextEntry(document.activeElement) || (window.getSelection()?.toString() ?? '') !== '') return
     e.preventDefault()
@@ -760,5 +787,5 @@
   const lookupWord = async (p: VersePoint) => {
     dictionary.lookUp(keysOf(p))
-    const verses = [reading.group, ...selection.groups].flatMap(g => g?.verses ?? [])
+    const verses = [reading.group, ...selection.groups, ...(harmony.shown?.groups ?? [])].flatMap(g => g?.verses ?? [])
     const target = lookupTarget(verses, p)
     if (!target) return
@@ -863,9 +890,16 @@
   }
 
+  // Each ticked account is a step of its own. Steps go in after the current one, so then the last goes in first.
+  const addAccounts = () => {
+    const steps = (harmony.entry?.accounts ?? []).filter(a => !harmony.hidden.has(a.bookId)).map(a => toReferenceText(accountPassages(a)))
+    if (lesson.current !== null) steps.reverse()
+    for (const text of steps) lesson.add({ kind: 'passage', text, note: '' })
+  }
   const addToLesson = () => {
     if (mapFront && mapTab.entry) lesson.add({ kind: 'map', name: mapTab.entry.title, view: mapTab.view, note: '' })
+    else if (harmonyFront) addAccounts()
     else if (selection.passages.length > 0) lesson.add({ kind: 'passage', text: toReferenceText(selection.passages), note: '' })
   }
-  const canAddToLesson = (mapFront && mapTab.entry !== null) || selection.passages.length > 0
+  const canAddToLesson = (mapFront && mapTab.entry !== null) || harmonyFront || selection.passages.length > 0
 
   const lessonStepNow = lesson.current !== null ? lessonSteps[lesson.current] : undefined
@@ -882,5 +916,5 @@
 
   const scrollPane = (cmd: ScrollCommand) => {
-    const el = paneRef.current
+    const el = harmonyFront ? harmonyRef.current : paneRef.current
     if (!el) return
     const top = scrollTarget(cmd, {
@@ -914,5 +948,5 @@
     words,
     dropWords,
-    mapFront,
+    textFront: !mapFront && !harmonyFront,
     toText,
     toggleAudio: togglePlay,
@@ -931,5 +965,5 @@
     words,
     dropWords,
-    mapFront,
+    textFront: !mapFront && !harmonyFront,
     toText,
     toggleAudio: togglePlay,
@@ -974,6 +1008,6 @@
       else if (action.type === 'scale') cur.stepText(action.dir)
       else if (action.type === 'clear') {
-        // Esc first brings the text forward from the map, then drops dragged words, then clears.
-        if (cur.mapFront) cur.toText()
+        // Esc first brings the text forward from the map or the harmony, then drops dragged words, then clears.
+        if (!cur.textFront) cur.toText()
         else if (cur.words.length > 0) cur.dropWords()
         else cur.clear()
@@ -1087,4 +1121,5 @@
           reading={presenting.reading}
           hidden={presenting.shown.hidden}
+          columns={presenting.shown.columns}
           styles={styles}
           blank={presenting.blank}
@@ -1104,4 +1139,14 @@
         />
       ) : null,
+    harmony: (
+      <HarmonyPanel
+        chapter={prefs.view === 'chapter' ? reading.chapter : null}
+        index={index}
+        open={harmony.entry?.id ?? null}
+        presenting={presenting.presenting}
+        onOpen={harmony.open}
+        onShow={showEventNow}
+      />
+    ),
     strongs: (
       <StrongsPanel
@@ -1345,4 +1390,26 @@
               mapTab.entry && <MapViewer key={mapTab.entry.id} map={mapTab.entry} view={mapTab.view} onView={mapTab.setView} />
             }
+            harmony={
+              harmony.entry && {
+                title: harmony.entry.title,
+                onClose: harmony.close,
+                view: (
+                  <HarmonyView
+                    tab={harmony}
+                    text={prefs.text}
+                    theme={prefs.theme}
+                    scrollerRef={harmonyRef}
+                    strongsEnabled={strongsAvailable}
+                    strongsMark={strongsMark}
+                    onLookup={p => void lookupWord(p)}
+                    onAccount={a => openForUser({ bookId: a.bookId, chapter: a.spans[0][0], verse: a.spans[0][1] })}
+                  />
+                ),
+              }
+            }
+            harmonyAction={v => {
+              const event = entryForVerse(v)
+              return event && (() => harmony.open(event.id))
+            }}
             audio={
               audioState && (
```

- [ ] **Step 10:** Run `npm test` and `npm run typecheck`. Everything passes.
- [ ] **Step 11:** Commit: `feat(harmony): the Harmony section and tab`.

### Task 4: The real app

**Files:** Create `e2e/harmony.spec.ts`; modify `e2e/study-order.spec.ts`.

- [ ] **Step 1: Write the test** `e2e/harmony.spec.ts`

```ts
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/* The harmony of the Gospels, driving the real app built by `npm run e2e`, with the real Bible and the real display window. */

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
const section = () => page.locator('section[aria-label="Harmony"]')
const view = () => page.locator('.harmony-view')
const accounts = () => view().locator('.harmony-view__account')
const columns = () => display.locator('.columns-view')
const picture = (p: Page, name: string) => p.screenshot({ path: test.info().outputPath(`${name}.png`) })
const show = async (reference: string) => {
  await page.locator('.ref-input__input').fill(reference)
  await button('Show').click()
}
const openEvent = async (search: string, title: string) => {
  await section().getByLabel('Search events').fill(search)
  await section().locator('.maps__all').getByRole('button', { name: title }).dblclick()
  await expect(view().locator('.harmony-view__title')).toHaveText(title)
}

test.describe.configure({ mode: 'serial', timeout: 25_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await launch()
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('an event is found by a reference, and its accounts open side by side', async () => {
  await section().getByRole('button', { name: /^\W*Harmony$/ }).click()
  await show('mk 6:41')
  await expect(section()).toContainText('For Mark 6')
  await section().scrollIntoViewIfNeeded()
  await picture(page, 'section')
  await openEvent('mk 6:41', 'Feeding the five thousand')
  await expect(accounts()).toHaveCount(4)
  await expect(accounts().nth(3)).toContainText('There is a lad here')
  for (const name of ['Next event ›', '‹ Previous event']) await expect(button(name)).toBeInViewport({ ratio: 1 })
  // The fourth account is in view, or a scroll away.
  await accounts().nth(3).scrollIntoViewIfNeeded()
  await expect(accounts().nth(3).getByRole('button', { name: 'John 6:1-13' })).toBeInViewport({ ratio: 1 })
  await expect(section().getByRole('button', { name: 'Open', exact: true })).toBeInViewport({ ratio: 1 })
  await picture(page, 'four')
  for (const name of ['Matthew', 'Luke']) await view().getByLabel(name, { exact: true }).uncheck()
  await expect(accounts()).toHaveCount(2)
  await picture(page, 'two')
})

test('the event is still open after a restart, and a verse opens its own', async () => {
  await app.close()
  await launch()
  await expect(accounts()).toHaveCount(4)
  await page.getByRole('tab', { name: 'Mark 6' }).click()
  await page.locator('.reading [data-verse-key="41.6.48"]').click({ button: 'right' })
  await picture(page, 'menu')
  await page.getByRole('menuitem', { name: 'Show in harmony' }).click()
  await expect(view().locator('.harmony-view__title')).toHaveText('Jesus walks on the sea')
  // The long list goes to it.
  await expect(section().locator('.maps__all').getByRole('button', { name: 'Jesus walks on the sea' })).toBeInViewport({ ratio: 1 })
})

test('the class sees the ticked accounts, which scroll to the end together', async () => {
  await show('jn 11:35')
  const opened = app.waitForEvent('window')
  await button('Present ▶').click()
  display = await opened
  await expect(display.getByText('Jesus wept.')).toBeVisible()
  await openEvent('five thousand', 'Feeding the five thousand')
  await expect(columns()).toContainText('There is a lad here')
  await expect(columns().locator('.columns-view__label')).toHaveText(['Matthew 14:13-21', 'Mark 6:30-44', 'Luke 9:10-17', 'John 6:1-13'])
  await picture(display, 'display-four')
  for (const name of ['Luke', 'John']) await view().getByLabel(name, { exact: true }).uncheck()
  await expect(columns().locator('.columns-view__label')).toHaveCount(2)
  await picture(display, 'display-two')
  await picture(page, 'presenting')
  // Titles and references stay in view while the end is reached.
  await display.locator('.display-layout__verses').evaluate(e => e.scrollTo(0, e.scrollHeight))
  await expect(columns().locator('.columns-view__label').first()).toBeInViewport()
  await expect(columns().locator('[data-verse-key="41.6.44"]')).toBeInViewport()
  await picture(display, 'display-end')
})

test('with Follow off the class keeps what it has until it is sent', async () => {
  await page.getByLabel('Follow', { exact: true }).uncheck()
  await openEvent('nicodemus', 'Nicodemus')
  await expect(columns()).toContainText('Feeding the five thousand')
  await button('Send to display').click()
  await expect(columns()).toContainText('Nicodemus')
  await expect(columns()).toContainText('Ye must be born again')
  await picture(display, 'display-one')
  await button('Stop').click()
})

test('the section works in its own window, and in the dark', async () => {
  const opened = app.waitForEvent('window')
  await button('Pop out Harmony').click()
  const own = await opened
  await own.getByLabel('Search events').fill('sermon')
  await own.getByRole('button', { name: /^The Sermon on the Mount/ }).dblclick()
  await expect(view().locator('.harmony-view__title')).toHaveText('The Sermon on the Mount')
  await own.getByLabel('Search events').fill('')
  await picture(own, 'own-window')
  await button('Dark').click()
  await expect(accounts()).toHaveCount(2)
  await picture(page, 'dark')
})
```

```diff
--- a/e2e/study-order.spec.ts
+++ b/e2e/study-order.spec.ts
@@ -15,5 +15,5 @@
   await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
 }
-const NAMES = ['Display', 'Maps', "Strong's", 'Cross-references', 'Notes', 'Commentary', 'Dictionary']
+const NAMES = ['Display', 'Maps', 'Harmony', "Strong's", 'Cross-references', 'Notes', 'Commentary', 'Dictionary']
 const order = async () =>
   (await page.locator('section').evaluateAll(all => all.map(s => s.getAttribute('aria-label')!))).filter(n => NAMES.includes(n))
```

- [ ] **Step 2:** `npx electron-vite build`, then `npx playwright test e2e/harmony.spec.ts`. All 5 pass. Look at every picture it takes.
- [ ] **Step 3: Prove the tests can fail.** Break each of these, see tests fail, and put it back: in `ControlScreen.tsx` use `chosenNow` for `inFront` while an event loads; in `useAudioDisplay.ts` leave out `!p.shown.columns`; in `harmony.css` take `min-width: 0` from `.harmony-view` and make its columns at least 200px wide; in `harmony.json` take a verse from an event.
- [ ] **Step 4:** Commit: `test(harmony): the harmony in the real app`.

### Task 5: Help and the full checks

**Files:** Modify `src/renderer/src/control/HelpPanel.tsx`, `tests/renderer/HelpPanel.test.tsx`, `README.md`, `src/shared/releaseNotes.ts`.

- [ ] **Step 1: Write the failing test**, and see it fail

```diff
--- a/tests/renderer/HelpPanel.test.tsx
+++ b/tests/renderer/HelpPanel.test.tsx
@@ -250,4 +250,9 @@
   })
 
+  it('explains the harmony of the Gospels', () => {
+    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
+    for (const text of ['Harmony of the Gospels', 'Show in harmony', 'Next event', 'A. T. Robertson']) expect(out).toContain(text)
+  })
+
   it('explains memory verses', () => {
     const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
```

- [ ] **Step 2: The help, the README and the release notes** (`date` is the day the installer is built)

```diff
--- a/src/renderer/src/control/HelpPanel.tsx
+++ b/src/renderer/src/control/HelpPanel.tsx
@@ -621,4 +621,35 @@
         <p className="muted">Easton, Smith and Hitchcock are in the public domain; see DICTIONARY-SOURCES.txt beside the program.</p>
 
+        <h3>Harmony of the Gospels</h3>
+        <p>
+          The <strong>Harmony</strong> section in Study lists the life of Christ in order, and shows what Matthew, Mark, Luke and John
+          each tell of an event, side by side.
+        </p>
+        <ul>
+          <li>
+            Click <strong>Harmony</strong> to open the section. The events of the chapter you are reading are at the top. Search for
+            words, such as <code>good samaritan</code>, or a reference, such as <code>mk 6:41</code>.
+          </li>
+          <li>
+            Double-click an event to open it. You can also right-click a verse in the Gospels and choose{' '}
+            <strong>Show in harmony</strong>.
+          </li>
+          <li>
+            Untick a Gospel to leave it out. <strong>Previous event</strong> and <strong>Next event</strong> go through the life of
+            Christ. Click a reference, or a verse number, to open its chapter.
+          </li>
+          <li>
+            While presenting, the class sees the ticked accounts side by side: at once with <strong>Follow</strong> ticked, or when you
+            click <strong>Send to display</strong>. Two accounts are easier to read from the back of the room than four.
+          </li>
+          <li>
+            <strong>Add to lesson</strong> adds each ticked account as a step of its own.
+          </li>
+        </ul>
+        <p>
+          The order is that of A. T. Robertson&apos;s <em>A Harmony of the Gospels</em> (1922). Others put some events in a different
+          order.
+        </p>
+
         <h3>Maps</h3>
         {watch('maps')}
```

```diff
--- a/README.md
+++ b/README.md
@@ -41,4 +41,5 @@
 - **Settings** (top row): choose whether clicking a cross-reference, a search result or a verse in Browse replaces the selection or adds to it (in Browse, Shift+click then adds the range too), whether the display shows the logo or a blank screen when it has no verses, whether the audio goes on to the next chapter, and which online resources appear in the Commentary section.
 - **Maps**: 81 Bible maps (Biblica Open Bible Maps and G. A. Smith's 1915 atlas). The maps for the chapter you are reading are listed first; open one in a tab, zoom and drag, and send it to the display. See `MAPS-LICENSE.txt` for their terms. To rebuild the map pictures: `npm run import-maps`.
+- **Harmony**: the life of Christ in order, with what each Gospel tells of an event side by side, for you or on the display. The order is that of A. T. Robertson's harmony of 1922, public domain (see `HARMONY-SOURCE.txt`); the titles are the app's own, in `data/harmony/titles.txt`. After changing one, or to rebuild it, put Project Gutenberg's `pg36264.txt` in `data/source/harmony/` and run `npm run import-harmony`.
 - Highlight: drag across words, then pick a color in the toolbar that pops up. **Remove highlight** clears the selected part.
 - Right-click the text to **Save verse list…** (re-importable), **Save verse text…** (full text), **Print…**, **Add to Recent**, or **Clear** the selected verses.
```

```diff
--- a/src/shared/releaseNotes.ts
+++ b/src/shared/releaseNotes.ts
@@ -9,4 +9,13 @@
 export const RELEASE_NOTES: ReleaseNote[] = [
   {
+    version: '0.1.38',
+    date: '2026-12-26',
+    changes: [
+      'Harmony of the Gospels: the new Harmony section lists the life of Christ in order. Open an event to compare what Matthew, Mark, Luke and John each tell, side by side.',
+      'Show the accounts side by side on the display, and choose which Gospels the class sees.',
+      'Right-click a verse in the Gospels and choose Show in harmony to open its event.',
+    ],
+  },
+  {
     version: '0.1.37',
     date: '2026-12-26',
```

- [ ] **Step 3: Full checks.** Side by side: `npm run typecheck`, `npm test`, `npx electron-vite build`. Then, each with its own `--output` folder and `--reporter=line`: side by side `lessons`, `verse-audio`, and `harmony memory-verses reading-plan handouts study-order dictionary notes copy-paste commentary empty-screen find-verse-times videos`; afterwards `popouts` alone. Everything passes.
- [ ] **Step 4:** Commit: `docs(harmony): help, README and release notes`.
- [ ] **Step 5:** Start the app for the user on a test profile and let them try it before any installer is built or anything is pushed.
