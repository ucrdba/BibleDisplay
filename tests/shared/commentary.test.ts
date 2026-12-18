import { describe, expect, it } from 'vitest'
import { COMMENTARIES, isCommentaryWork, noteParagraphs } from '../../src/shared/commentary'

const run = (text: string, bold = false, italic = false) => ({ text, bold, italic })

describe('COMMENTARIES', () => {
  it('lists JFB, then Matthew Henry, with their credits', () => {
    expect(COMMENTARIES.map(c => [c.id, c.short, c.credit])).toEqual([
      ['jfb', 'JFB', 'Jamieson, Fausset and Brown, 1871 · public domain'],
      ['mhc', 'Matthew Henry', 'Matthew Henry, Concise Commentary, 1706–1721 · public domain'],
    ])
    expect(isCommentaryWork('mhc')).toBe(true)
    expect(isCommentaryWork('gill')).toBe(false)
  })
})

describe('noteParagraphs', () => {
  it('splits paragraphs and reads bold and italic', () => {
    expect(noteParagraphs('**Verses 1-8**\n\nNicodemus came *by night*.')).toEqual([
      [run('Verses 1-8', true)],
      [run('Nicodemus came '), run('by night', false, true), run('.')],
    ])
  })

  it('reads escaped asterisks and backslashes as text', () => {
    expect(noteParagraphs('2 \\* 3 \\\\ x')).toEqual([[run('2 * 3 \\ x')]])
  })

  it('drops empty paragraphs', () => {
    expect(noteParagraphs('One\n\n\n\nTwo\n\n')).toEqual([[run('One')], [run('Two')]])
  })
})
