const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, e: string) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))
      return Number.isFinite(n) ? String.fromCodePoint(n) : whole
    }
    return ENTITIES[e.toLowerCase()] ?? whole
  })
}

const escape = (s: string) => s.replace(/[\\*]/g, c => `\\${c}`)

/** Elements that start a new paragraph (their start, end or empty form alike). */
const BREAKS = new Set(['div', 'p', 'lb', 'row', 'table', 'lg', 'l', 'list', 'item'])
const PARAGRAPH = '\u0000'

/**
 * A SWORD module's OSIS note as note text: paragraphs separated by a blank line, **bold** and *italic* kept (a title
 * becomes a bold paragraph), references and every other element reduced to their text.
 */
export function osisToNote(osis: string): string {
  let out = ''
  const open: { mark: string; at: number; title: boolean }[] = []
  for (const [token] of osis.matchAll(/<[^>]*>|[^<]+/g)) {
    if (token[0] !== '<') {
      out += escape(decode(token))
      continue
    }
    const m = /^<(\/?)([\w:]+)([^>]*?)(\/?)>$/.exec(token)
    if (!m) continue
    const [, closing, name, attrs, empty] = m
    const type = /\btype="([^"]*)"/.exec(attrs)?.[1] ?? ''
    if (name === 'hi' || name === 'title') {
      if (empty) continue
      if (closing) {
        const span = open.pop()
        if (!span) continue
        // Emphasis around nothing is dropped.
        if (out.slice(span.at).trim() === '') out = out.slice(0, span.at - span.mark.length)
        else out += span.mark
        if (span.title) out += PARAGRAPH
        continue
      }
      const title = name === 'title'
      const mark = title || type === 'bold' ? '**' : type === 'italic' ? '*' : ''
      if (title) out += PARAGRAPH
      out += mark
      open.push({ mark, at: out.length, title })
    } else if (BREAKS.has(name)) out += PARAGRAPH
    else if (name === 'cell') out += ' '
  }
  return out
    .split(PARAGRAPH)
    .map(p => p.replace(/\s+/g, ' ').trim())
    .filter(p => p !== '')
    .join('\n\n')
}
