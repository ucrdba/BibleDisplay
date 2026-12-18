import { describe, expect, it } from 'vitest'
import { sceneCues, splitCaption, timestamp, toSrt, toVtt, wrap } from '../../videos/tool/captions'

describe('captions', () => {
  it('keeps short sentences whole and breaks long ones at words, at most two lines of 42 characters', () => {
    expect(splitCaption('Click Present. Press N for the next step!')).toEqual(['Click Present.', 'Press N for the next step!'])
    const long = 'The note strip above the text shows where you are in the lesson and the note you wrote for this step of it.'
    const parts = splitCaption(long)
    expect(parts.length).toBe(2)
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(84)
    expect(parts.join(' ')).toBe(long)
  })

  it('never makes a caption that wraps to more than two lines', () => {
    // 40 + 1 + 40 + 1 + 2 = 84 characters: within the old limit, but 40- and 40-character words need a line each.
    const tight = `${'a'.repeat(40)} ${'b'.repeat(40)} cc`
    const parts = splitCaption(tight)
    expect(parts.join(' ')).toBe(tight)
    for (const p of parts) expect(wrap(p).split('\n').length).toBeLessThanOrEqual(2)
  })

  it('never leaves a few trailing words of a long sentence as their own caption', () => {
    const long = 'There are more examples there, such as ps 23.1.3.4 for verses 1, 3 and 4 of Psalm 23.'
    const parts = splitCaption(long)
    expect(parts.join(' ')).toBe(long)
    expect(parts.length).toBe(2)
    for (const p of parts) {
      expect(p.length).toBeGreaterThanOrEqual(15)
      expect(wrap(p).split('\n').length).toBeLessThanOrEqual(2)
    }
  })

  it('rebalances the last two captions when the short end cannot join the one before', () => {
    const tight = `${'a'.repeat(40)} ${'b'.repeat(40)} cc`
    expect(splitCaption(tight)).toEqual(['a'.repeat(40), `${'b'.repeat(40)} cc`])
  })

  it('keeps a short sentence whole as its own caption', () => {
    expect(splitCaption('Or browse. Click a book.')).toEqual(['Or browse.', 'Click a book.'])
  })

  it('wraps a caption into at most two lines', () => {
    expect(wrap('Short one.')).toBe('Short one.')
    const w = wrap('The note strip above the text shows where you are in the lesson.')
    expect(w.split('\n').length).toBe(2)
    for (const line of w.split('\n')) expect(line.length).toBeLessThanOrEqual(42)
  })

  it('shares a scene\'s time among its captions by length, ending exactly with the scene', () => {
    const cues = sceneCues('Click Present. Press N for the next step!', 2, 8)
    expect(cues.map(c => c.text)).toEqual(['Click Present.', 'Press N for the next step!'])
    expect(cues[0].start).toBe(2)
    expect(cues[0].end).toBeCloseTo(2 + (8 * 14) / 40, 3)
    expect(cues[1].start).toBe(cues[0].end)
    expect(cues[1].end).toBe(10)
  })

  it('writes timestamps with milliseconds', () => {
    expect(timestamp(3723.5, '.')).toBe('01:02:03.500')
    expect(timestamp(0.0004, ',')).toBe('00:00:00,000')
  })

  it('writes WebVTT and SRT', () => {
    const cues = [{ start: 0, end: 1.5, text: 'Click Present.' }, { start: 1.5, end: 3, text: 'Press N.' }]
    expect(toVtt(cues)).toBe('WEBVTT\n\n00:00:00.000 --> 00:00:01.500\nClick Present.\n\n00:00:01.500 --> 00:00:03.000\nPress N.\n')
    expect(toSrt(cues)).toBe('1\n00:00:00,000 --> 00:00:01,500\nClick Present.\n\n2\n00:00:01,500 --> 00:00:03,000\nPress N.\n')
  })
})
