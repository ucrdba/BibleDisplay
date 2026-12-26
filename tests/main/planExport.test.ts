import Database from 'better-sqlite3'
import { strFromU8, unzipSync } from 'fflate'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { BibleDb } from '../../src/main/bibleDb'
import { exportPlan } from '../../src/main/planExport/exportPlan'
import { planDocx } from '../../src/main/planExport/planDocx'
import { planPdf } from '../../src/main/planExport/planPdf'
import { UserDb } from '../../src/main/userDb'
import { chapterWords, makePlan, planSections, tick, type ReadingPlan } from '../../src/shared/readingPlan'
import { pdfText } from '../helpers/pdfText'

const plans: ReadingPlan[] = []
beforeAll(() => {
  const db = BibleDb.open(resolve(__dirname, '../../resources/bible.db'))
  const bible = chapterWords(db.allVerses())
  db.close()
  for (const order of ['together', 'straight'] as const) for (const freeDay of [null, 0]) plans.push(makePlan({ order, freeDay, start: '2027-01-01' }, bible).plan)
})
const plain = (s: string) => s.replace(/\s+/g, '')
const wordText = (docx: Buffer) => strFromU8(unzipSync(new Uint8Array(docx))['word/document.xml']).replaceAll('<w:noBreakHyphen/>', '-').replace(/<[^>]+>/g, '')

describe('the printed plan', () => {
  it('has every reading once, in order, with a box each, on at most 5 pages', async () => {
    for (const plan of plans) {
      for (const numbers of [false, true]) {
        const sections = planSections(plan, numbers)
        const all = plain('Our church' + sections.map(s => s.heading + s.rows.map(r => r.when + r.passages.join(',')).join('')).join(''))
        const pdf = await planPdf('Our church', sections, false)
        expect(plain(pdfText(pdf).join(''))).toBe(all)
        const raw = pdf.toString('latin1')
        expect(raw.match(/\/Type \/Page\b/g)!.length).toBeLessThanOrEqual(5)
        expect(raw.match(/ re\b/g)).toHaveLength(plan.days.length)
        const word = wordText(await planDocx('Our church', sections))
        expect(plain(word).replaceAll('☐', '')).toBe(all)
        expect(word.match(/☐/g)).toHaveLength(plan.days.length)
      }
    }
  })
  it('is the same file whatever was read', async () => {
    const read = tick(plans[0], '2027-01-01', true)
    expect(planSections(read, false)).toEqual(planSections(plans[0], false))
  })
  it('is saved under its title', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'plan-'))
    for (const format of ['pdf', 'docx'] as const) {
      const r = await exportPlan(
        { plan: plans[0], title: 'Our church: 2027', numbers: false, format, open: false },
        { askPath: async name => join(dir, name), openPath: async () => '' },
      )
      expect(r).toEqual({ kind: 'saved', fileName: `Our church 2027.${format}`, openError: null })
      expect(readFileSync(join(dir, `Our church 2027.${format}`)).length).toBeGreaterThan(5000)
    }
  })
})

describe('the plan in the database', () => {
  it('is kept, and one that cannot be read is left alone', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'plan-')), 'user.db')
    const kept = () => {
      const db = new Database(path, { readonly: true })
      const row = db.prepare("SELECT value FROM settings WHERE key = 'readingPlan'").get() as { value: string }
      db.close()
      return row.value
    }
    let db = UserDb.open(path)
    expect(db.getPlan()).toBeNull()
    db.setPlan(plans[1])
    db.close()
    db = UserDb.open(path)
    expect(db.getPlan()).toEqual(plans[1])
    expect(() => db.setPlan({ start: 'x' })).toThrow()
    expect(db.getPlan()).toEqual(plans[1])
    db.close()
    const raw = new Database(path)
    raw.prepare("UPDATE settings SET value = '{broken' WHERE key = 'readingPlan'").run()
    raw.close()
    db = UserDb.open(path)
    expect(db.getPlan()).toBeNull()
    db.close()
    expect(kept()).toBe('{broken')
  })
})
