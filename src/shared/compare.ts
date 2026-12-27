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
  /** The ticked ones are shown; when off they stay ticked for the next time. */
  on: boolean
  /** The class sees them too. */
  classSees: boolean
}

export function normalizeCompare(raw: unknown): ComparePrefs {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const ids = Array.isArray(r.ids) ? r.ids.filter((id): id is string => typeof id === 'string' && id !== '') : []
  return { ids: [...new Set(ids)], on: r.on !== false, classSees: r.classSees !== false }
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
