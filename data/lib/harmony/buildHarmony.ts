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
