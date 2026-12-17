/** One caption on screen, in seconds from the start of the video (or scene). */
export interface Cue {
  start: number
  end: number
  text: string
}

/** Characters per caption line; a caption has at most two lines. */
export const LINE = 42

/** Breaks narration into captions: whole sentences, long ones broken at words, each at most two lines. */
export function splitCaption(narration: string): string[] {
  const out: string[] = []
  for (const sentence of narration.trim().split(/(?<=[.!?])\s+/)) {
    if (sentence === '') continue
    let cur = ''
    for (const word of sentence.split(/\s+/)) {
      const next = cur === '' ? word : `${cur} ${word}`
      if (cur !== '' && wrap(next).split('\n').length > 2) {
        out.push(cur)
        cur = word
      } else cur = next
    }
    if (cur !== '') out.push(cur)
  }
  return out
}

/** Wraps a caption at words into lines of at most LINE characters (two for anything splitCaption makes). */
export function wrap(text: string, width = LINE): string {
  const lines: string[] = []
  let cur = ''
  for (const word of text.split(/\s+/)) {
    const next = cur === '' ? word : `${cur} ${word}`
    if (next.length > width && cur !== '') {
      lines.push(cur)
      cur = word
    } else cur = next
  }
  if (cur !== '') lines.push(cur)
  return lines.join('\n')
}

/** A scene's captions, sharing its time by length; the last one ends exactly at start + seconds. */
export function sceneCues(narration: string, start: number, seconds: number): Cue[] {
  const parts = splitCaption(narration)
  const total = parts.reduce((n, p) => n + p.length, 0)
  let t = start
  return parts.map((text, i) => {
    const end = i === parts.length - 1 ? start + seconds : t + (seconds * text.length) / total
    const cue = { start: t, end, text }
    t = end
    return cue
  })
}

export function timestamp(seconds: number, sep: '.' | ','): string {
  const ms = Math.round(seconds * 1000)
  const p = (n: number, w = 2) => String(n).padStart(w, '0')
  return `${p(Math.floor(ms / 3_600_000))}:${p(Math.floor(ms / 60_000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${sep}${p(ms % 1000, 3)}`
}

export function toVtt(cues: Cue[]): string {
  const body = cues.map(c => `${timestamp(c.start, '.')} --> ${timestamp(c.end, '.')}\n${wrap(c.text)}`).join('\n\n')
  return `WEBVTT\n\n${body}\n`
}

export function toSrt(cues: Cue[]): string {
  return `${cues.map((c, i) => `${i + 1}\n${timestamp(c.start, ',')} --> ${timestamp(c.end, ',')}\n${wrap(c.text)}`).join('\n\n')}\n`
}
