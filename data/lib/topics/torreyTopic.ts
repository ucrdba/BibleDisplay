import { parseReferences } from '../../../src/shared/parser'
import { toReferenceText } from '../../../src/shared/pickerSelection'
import type { TopicPoint, TopicRun } from '../../../src/shared/topics'
import { DictionaryBuildError } from '../dictionary/swordLexicon'
import { PointWriter, unescape, type TopicOptions } from './pointText'

const PIECE = /^((?:[1-3] ?)?[A-Z][A-Za-z]*)? ?(\d.*)$/

/** "Joh 4:1,2; 14:14" as one reference for each piece. After a piece that cannot be read, those that lean on it are plain text too. */
export function torreyReferences(text: string, { index, onBadReference }: Pick<TopicOptions, 'index' | 'onBadReference'>): TopicRun[] {
  const out: TopicRun[] = []
  let book: string | null = null
  /** The chapter a bare number is a verse of; null: a bare number is a chapter. */
  let chapter: string | null = null
  for (const [piece] of text.matchAll(/[;,]\s*|[^;,]+/g)) {
    if (/^[;,]/.test(piece)) {
      if (piece.startsWith(';')) chapter = null
      out.push(piece)
      continue
    }
    const said = piece.trim()
    if (!said) continue
    const m = PIECE.exec(said)
    if (m?.[1]) {
      // His "Jud" is Judges; Jude is written out.
      book = m[1] === 'Jud' ? 'Judges' : m[1]
      chapter = null
    }
    const target: string = m && book ? `${book} ${chapter && !m[2].includes(':') ? `${chapter}:` : ''}${m[2]}` : ''
    const { groups, errors } = parseReferences(target, index)
    if (!m || errors.length > 0 || groups.length !== 1) {
      onBadReference?.(said, text)
      out.push(said)
      book = null
      chapter = null
      continue
    }
    const [g] = groups
    chapter = g.whole ? null : String(g.endChapter)
    out.push({ refs: toReferenceText(groups), text: said })
  }
  return out
}

/** Torrey's ThML: a line starting "-" is a point, one starting "." a point under it, and any other goes on with the last. */
export function torreyPoints(source: string, options: TopicOptions): TopicPoint[] {
  const out = new PointWriter()
  let inside: 'scripRef' | 'term' | null = null
  let held = ''
  let line = true
  for (const [token] of source.matchAll(/<[^>]*>|[^<]+/g)) {
    if (!token.startsWith('<')) {
      const text = unescape(token)
      if (inside) {
        held += text
        continue
      }
      const start = line ? /^\s*([-.])\s*/.exec(text) : null
      if (start) out.start(start[1] === '.')
      out.add(start ? text.slice(start[0].length) : text)
      if (text.trim() !== '') line = false
      continue
    }
    const name = /^<\/?(\w+)/.exec(token)?.[1]
    if (name === 'br') {
      if (inside) held += ' '
      else out.add(' ')
      line = true
    } else if (name === 'scripRef' || name === 'term') {
      if (!token.startsWith('</')) {
        inside = name
        held = ''
      } else {
        const text = held.replace(/\s+/g, ' ').trim()
        if (name === 'scripRef') for (const r of torreyReferences(text, options)) out.add(r)
        else {
          const see = options.topic(text)
          out.add(see ? { see, text } : text)
        }
        inside = null
        line = false
      }
    } else throw new DictionaryBuildError(`Unknown tag ${token}`)
  }
  return out.done()
}
