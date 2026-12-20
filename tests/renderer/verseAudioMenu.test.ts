import { describe, expect, it } from 'vitest'
import { verseAudioItems } from '../../src/renderer/src/control/verseAudioMenu'

const JOHN_3 = { bookId: 43, chapter: 3 }
const audio = { verseStarts: [0.5, 4, 8], fixedVerses: [2] }
const at = (verse: number) => ({ bookId: 43, chapter: 3, verse })

describe('verseAudioItems', () => {
  it('offers a verse of the chapter in the audio bar that has verse starts', () => {
    expect(verseAudioItems({ verse: at(2), chapter: JOHN_3, audio, status: 'ready' })).toEqual({ verse: 2, fixed: true, canMark: false })
    expect(verseAudioItems({ verse: at(1), chapter: JOHN_3, audio, status: 'playing' })).toEqual({ verse: 1, fixed: false, canMark: true })
    expect(verseAudioItems({ verse: at(1), chapter: JOHN_3, audio, status: 'paused' })?.canMark).toBe(true)
  })

  it('offers nothing for another chapter, audio with no verse starts, or audio not ready', () => {
    expect(verseAudioItems({ verse: { bookId: 43, chapter: 4, verse: 1 }, chapter: JOHN_3, audio, status: 'ready' })).toBeNull()
    expect(verseAudioItems({ verse: at(1), chapter: null, audio, status: 'ready' })).toBeNull()
    expect(verseAudioItems({ verse: at(1), chapter: JOHN_3, audio: { verseStarts: null, fixedVerses: [] }, status: 'ready' })).toBeNull()
    expect(verseAudioItems({ verse: at(1), chapter: JOHN_3, audio, status: 'loading' })).toBeNull()
    expect(verseAudioItems({ verse: at(4), chapter: JOHN_3, audio, status: 'ready' })).toBeNull()
  })
})
