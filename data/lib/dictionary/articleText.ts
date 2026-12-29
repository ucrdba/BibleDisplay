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
export function references(tag: string, text: string, index: BibleIndex): { refs: string | null; target: string } {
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
