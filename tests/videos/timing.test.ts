import { describe, expect, it } from 'vitest'
import { cutScene, estimateSeconds, holdUntil, narrationSeconds, wordCount } from '../../videos/tool/timing'

const words = (n: number) => Array(n).fill('word').join(' ')

describe('scene timing', () => {
  it('counts words, ignoring extra spaces', () => {
    expect(wordCount('  Click   Present, then press N. ')).toBe(5)
    expect(wordCount('')).toBe(0)
  })

  it('estimates 150 words a minute, at least 2 seconds, to a tenth of a second', () => {
    expect(estimateSeconds(words(150))).toBe(60)
    expect(estimateSeconds(words(25))).toBe(10)
    expect(estimateSeconds(words(3))).toBe(2)
    expect(estimateSeconds(words(26))).toBe(10.4)
  })

  it('uses the real audio length when there is one', () => {
    expect(narrationSeconds(words(25), 7.25)).toBe(7.25)
    expect(narrationSeconds(words(25), null)).toBe(10)
  })

  it('holds the screen until the narration ends, or a short tail after the actions when they run longer', () => {
    expect(holdUntil(10_000, 12_000, 5)).toEqual({ until: 15_000, overrun: false })
    expect(holdUntil(10_000, 16_000, 5)).toEqual({ until: 16_600, overrun: true })
  })

  it('cuts a scene from its recording, padding with the last frame when new audio is longer than what was recorded', () => {
    const scene = { id: '13-01', start: 11_000, actionsEnd: 12_000, end: 16_000, tv: false }
    expect(cutScene(scene, 10_000, 5)).toEqual({ from: 1, length: 5, recorded: 5, pad: 0, overrun: false })
    expect(cutScene(scene, 10_000, 3)).toEqual({ from: 1, length: 3, recorded: 3, pad: 0, overrun: false })
    expect(cutScene(scene, 10_000, 8)).toEqual({ from: 1, length: 8, recorded: 5, pad: 3, overrun: false })
    // Never cut into the actions: 1 s of actions plus the 0.6 s tail.
    expect(cutScene(scene, 10_000, 0.5)).toEqual({ from: 1, length: 1.6, recorded: 1.6, pad: 0, overrun: true })
  })
})
