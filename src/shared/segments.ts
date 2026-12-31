import type { Highlight, Span, WordMark } from './types'

export type SegmentKind = 'normal' | 'jesus' | 'highlight'

export interface Segment {
  start: number
  end: number
  text: string
  kind: SegmentKind
  color?: string
  bold?: true
  underline?: true
}

export function buildSegments(text: string, redLetter: Span[], highlights: Highlight[], marks: WordMark[] = []): Segment[] {
  const n = text.length
  if (n === 0) return []
  const kind: SegmentKind[] = new Array(n).fill('normal')
  const color: (string | undefined)[] = new Array(n).fill(undefined)
  const bold: boolean[] = new Array(n).fill(false)
  const underline: boolean[] = new Array(n).fill(false)
  const fits = (s: Span) => s.start >= 0 && s.end <= n && s.start < s.end

  for (const s of redLetter) {
    if (!fits(s)) continue
    for (let i = s.start; i < s.end; i++) kind[i] = 'jesus'
  }
  for (const h of highlights) {
    if (!fits(h)) continue
    for (let i = h.start; i < h.end; i++) {
      kind[i] = 'highlight'
      color[i] = h.color
    }
  }

  for (const m of marks) {
    if (!fits(m)) continue
    ;(m.kind === 'bold' ? bold : underline).fill(true, m.start, m.end)
  }

  const same = (i: number, j: number) => kind[i] === kind[j] && color[i] === color[j] && bold[i] === bold[j] && underline[i] === underline[j]
  const out: Segment[] = []
  let start = 0
  for (let i = 1; i <= n; i++) {
    if (i === n || !same(i, start)) {
      const seg: Segment = { start, end: i, text: text.slice(start, i), kind: kind[start] }
      if (color[start] !== undefined) seg.color = color[start]
      if (bold[start]) seg.bold = true
      if (underline[start]) seg.underline = true
      out.push(seg)
      start = i
    }
  }
  return out
}

/** A run of text that still knows it is red-letter where it is highlighted. */
export interface MarkedSegment {
  start: number
  text: string
  jesus: boolean
  /** The highlight color, if highlighted. */
  color?: string
  bold?: true
  underline?: true
}

/** Like buildSegments, for the reading pane, where a highlight is also drawn behind the words. */
export function buildMarkedSegments(text: string, redLetter: Span[], highlights: Highlight[], marks: WordMark[] = []): MarkedSegment[] {
  const reds = buildSegments(text, redLetter, [])
  return buildSegments(text, [], highlights, marks).flatMap(h =>
    reds
      .filter(r => r.start < h.end && h.start < r.end)
      .map(r => {
        const start = Math.max(r.start, h.start)
        const seg: MarkedSegment = { start, text: text.slice(start, Math.min(r.end, h.end)), jesus: r.kind === 'jesus' }
        if (h.color !== undefined) seg.color = h.color
        if (h.bold) seg.bold = true
        if (h.underline) seg.underline = true
        return seg
      }),
  )
}
