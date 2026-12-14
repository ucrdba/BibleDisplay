import { toVerseText } from '../../shared/exportVerses'
import type { LayoutSection } from '../../shared/exportLayout'
import type { BibleVerse, DisplayGroup } from '../../shared/types'

const group = (label: string, verses: BibleVerse[]): DisplayGroup => ({
  label,
  verses: verses.map(v => ({ ...v, highlights: [] })),
})

/** One book or passage as plain text, in the same format as "Save verse text…". */
export function sectionText(section: LayoutSection): string {
  if (section.kind === 'passage') return toVerseText([group(section.title, section.verses)])
  const chapters = new Map<number, BibleVerse[]>()
  for (const v of section.verses) {
    const list = chapters.get(v.chapter)
    if (list) list.push(v)
    else chapters.set(v.chapter, [v])
  }
  const groups = [...chapters].map(([chapter, verses]) => group(`${section.title} ${chapter}`, verses))
  return `${section.title}\r\n\r\n${toVerseText(groups)}`
}
