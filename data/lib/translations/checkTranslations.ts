import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { VerseRow } from '../../../src/shared/search'
import { Translations } from '../../../src/main/translations'
import { keyOf, SOURCES } from './sources'

/** What is wrong with the built translations, compared with the KJV and the differences known; [] when they are good. */
export function checkTranslations(dir: string, kjv: VerseRow[]): string[] {
  const problems: string[] = []
  for (const s of SOURCES) if (!existsSync(join(dir, `${s.id}.db`))) problems.push(`${s.id}.db is not there: run npm run import-translations`)
  if (problems.length > 0) return problems
  const translations = new Translations(dir)
  const ids = translations.list().map(t => t.id)
  if (ids.join() !== SOURCES.map(s => s.id).join()) problems.push(`The translations are ${ids.join(', ')}`)
  const all = kjv.map(([bookId, chapter, verse]) => keyOf({ bookId, chapter, verse }))
  for (const s of SOURCES.filter(x => ids.includes(x.id))) {
    const rows = translations.rows(s.id)
    const keys = new Set(rows.map(([bookId, chapter, verse]) => keyOf({ bookId, chapter, verse })))
    const missing = all.filter(k => !keys.has(k))
    if (missing.join() !== s.missing.join()) problems.push(`${s.short}: not there: ${missing.slice(0, 20).join(', ')}`)
    if (rows.length !== all.length - s.missing.length) problems.push(`${s.short}: ${rows.length} verses`)
    const moved = rows.filter(r => r[5] !== null).map(r => `${r[0]}.${r[1]}.${r[2]}>${r[0]}.${r[5]!.replace(':', '.')}`)
    if (moved.join() !== s.moved.map(m => m.join('>')).join()) problems.push(`${s.short}: numbered differently: ${moved.join(', ')}`)
    for (const [b, c, v, text, red] of rows) {
      const bad = text === '' || text !== text.trim() || /[\\|]| {2}| [.,;:!?]/.test(text) || (red ?? []).some(([a, z]) => a >= z || z > text.length)
      if (bad) problems.push(`${s.short}: ${b}.${c}.${v} is not clean: ${text}`)
    }
  }
  return problems
}
