import type { VerseSpan } from './types'

export type CommentaryWork = 'jfb' | 'mhc'

export interface CommentaryInfo {
  id: CommentaryWork
  /** The switch's label. */
  short: string
  name: string
  /** The line under the notes. */
  credit: string
}

export const COMMENTARIES: readonly CommentaryInfo[] = [
  { id: 'jfb', short: 'JFB', name: 'Jamieson, Fausset and Brown', credit: 'Jamieson, Fausset and Brown, 1871 · public domain' },
  {
    id: 'mhc',
    short: 'Matthew Henry',
    name: "Matthew Henry's Concise Commentary",
    credit: 'Matthew Henry, Concise Commentary, 1706–1721 · public domain',
  },
]

export const isCommentaryWork = (x: unknown): x is CommentaryWork => x === 'jfb' || x === 'mhc'

/**
 * One note and the verses it covers. Its text is paragraphs separated by a blank line, with **bold** and *italic* spans;
 * a literal * or \ is written \* or \\.
 */
export interface CommentaryNote {
  range: VerseSpan
  text: string
}

export interface NoteRun {
  text: string
  bold: boolean
  italic: boolean
}

/** A note's paragraphs, each as runs of plain, bold and italic text. */
export function noteParagraphs(note: string): NoteRun[][] {
  const paragraphs: NoteRun[][] = []
  for (const p of note.split(/\n{2,}/)) {
    const runs: NoteRun[] = []
    let bold = false
    let italic = false
    let text = ''
    const flush = () => {
      if (text) runs.push({ text, bold, italic })
      text = ''
    }
    for (let i = 0; i < p.length; i++) {
      const c = p[i]
      if (c === '\\' && i + 1 < p.length) {
        text += p[++i]
      } else if (c === '*') {
        flush()
        if (p[i + 1] === '*') {
          bold = !bold
          i++
        } else italic = !italic
      } else text += c
    }
    flush()
    if (runs.length > 0) paragraphs.push(runs)
  }
  return paragraphs
}
