import { describe, expect, it } from 'vitest'
import { NOT_RECORDED } from '../../src/shared/audio'
import { allChapterKeys, checkLibrivoxList, checkTimings, type LibrivoxList, type TimingTable } from '../../src/shared/audioTimings'

const KEYS = allChapterKeys()

/** A list shaped like the real one: one file per book, Deuteronomy and Acts in two files each, and no chapter the reading leaves out. */
function sampleList(): LibrivoxList {
  const files: LibrivoxList['files'] = []
  let current: string[] = []
  let book = ''
  for (const key of KEYS) {
    const b = key.split(' ')[0]
    if (b !== book && current.length) {
      files.push({ name: '', size: 1, title: '', chapters: current })
      current = []
    }
    book = b
    if (!NOT_RECORDED.includes(key)) current.push(key)
    if (key === 'Deut 25' || key === 'Acts 10') {
      files.push({ name: '', size: 1, title: '', chapters: current })
      current = []
    }
  }
  files.push({ name: '', size: 1, title: '', chapters: current })
  files.forEach((f, i) => (f.name = `bible_${String(i + 1).padStart(3, '0')}_kjv_64kb.mp3`))
  return { item: 'bible_kjv_complete_2001_librivox', files }
}

/** Timings that fit the list: every chapter 100 s long, back to back. */
function sampleTimings(list: LibrivoxList): TimingTable {
  const chapters: TimingTable['chapters'] = {}
  for (const f of list.files) f.chapters.forEach((key, i) => (chapters[key] ??= []).push({ file: f.name, start: i * 100, end: i * 100 + 100 }))
  return { source: 'librivox-10501', chapters }
}

describe('allChapterKeys', () => {
  it('lists the 1,189 chapters in Bible order', () => {
    expect(KEYS).toHaveLength(1189)
    expect(KEYS[0]).toBe('Gen 1')
    expect(KEYS.at(-1)).toBe('Rev 22')
  })
})

describe('checkLibrivoxList', () => {
  it('passes a complete list', () => {
    expect(checkLibrivoxList(sampleList())).toEqual([])
  })

  it('reports a chapter the reading leaves out when a file lists it', () => {
    const list = sampleList()
    const i = list.files.findIndex(f => f.chapters.includes('Job 13'))
    list.files[i].chapters.splice(list.files[i].chapters.indexOf('Job 13') + 1, 0, 'Job 14')
    expect(checkLibrivoxList(list)).toContain(`${list.files[i].name}: lists Job 14, which is not in the recording`)
  })

  it('reports a chapter listed in two files', () => {
    const list = sampleList()
    const i = list.files.findIndex(f => f.chapters[0] === 'Deut 26')
    list.files[i].chapters.unshift('Deut 25')
    expect(checkLibrivoxList(list)).toEqual(['Deut 25: split across files, which is not expected'])
  })

  it('finds a missing chapter, a bad name, a bad size and an unexpected split', () => {
    const list = sampleList()
    list.files[0].chapters = list.files[0].chapters.filter(k => k !== 'Gen 7')
    list.files[1].name = 'other.mp3'
    list.files[2].size = 0
    list.files[3].chapters.push('Num 1')
    const problems = checkLibrivoxList(list)
    expect(problems.some(p => p.includes('Gen 7'))).toBe(true)
    expect(problems.some(p => p.includes('other.mp3'))).toBe(true)
    expect(problems.some(p => p.includes('size'))).toBe(true)
    expect(problems.some(p => p.includes('Num 1'))).toBe(true)
  })
})

describe('checkTimings', () => {
  const list = sampleList()

  it('passes timings that fit the list', () => {
    expect(checkTimings(sampleTimings(list), list)).toEqual([])
  })

  it('finds a missing chapter', () => {
    const t = sampleTimings(list)
    delete t.chapters['Ruth 2']
    expect(checkTimings(t, list).join('\n')).toContain('Ruth 2')
  })

  it('finds parts out of order, overlapping, or ending before they start', () => {
    const t = sampleTimings(list)
    t.chapters['Gen 2'][0].start = 250
    t.chapters['Gen 3'][0].end = 150
    const out = checkTimings(t, list).join('\n')
    expect(out).toContain('Gen 2')
    expect(out).toContain('Gen 3')
  })

  it('finds a gap between two chapters of one file', () => {
    const t = sampleTimings(list)
    t.chapters['Gen 2'][0].start = 130
    expect(checkTimings(t, list)).toEqual([`Gen 2: starts at 130, but Gen 1 ends at 100 in ${list.files[0].name}`])
  })

  it('finds an unknown file, a wrong source, and a split that should not be', () => {
    const t = sampleTimings(list)
    t.source = 'other'
    t.chapters['Exod 1'] = [{ file: 'nope.mp3', start: 0, end: 10 }]
    t.chapters['Lev 1'].push({ file: list.files[2].name, start: 0, end: 1 })
    const out = checkTimings(t, list).join('\n')
    expect(out).toContain('source')
    expect(out).toContain('nope.mp3')
    expect(out).toContain('Lev 1')
  })

  it('passes with no timings for the chapters the reading leaves out, and reports any it is given', () => {
    const t = sampleTimings(list)
    expect(NOT_RECORDED.some(k => k in t.chapters)).toBe(false)
    t.chapters['Exod 22'] = [{ ...t.chapters['Exod 21'][0] }]
    expect(checkTimings(t, list)).toContain('Exod 22: has timings, but it is not in the recording')
  })

  it('wants each chapter in one part, as none is split across files', () => {
    const t = sampleTimings(list)
    t.chapters['Acts 10'].push({ ...t.chapters['Acts 10'][0] })
    expect(checkTimings(t, list).join('\n')).toContain('Acts 10: has 2 parts, expected 1')
  })
})
