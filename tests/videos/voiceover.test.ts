import { describe, expect, it } from 'vitest'
import { VIDEOS } from '../../videos/list'
import { renderVoiceover } from '../../videos/tool/voiceover'

const words = (n: number) => Array(n).fill('word').join(' ')

describe('the voice-over document', () => {
  const doc = renderVoiceover(VIDEOS.slice(12, 14), {
    '13-lessons-teach': { scenes: [{ narration: 'Click Present.' }, { narration: words(25), tv: true }] },
  })

  it('lists each scene with the file to save and its narration', () => {
    expect(doc).toContain('## 13 · Lessons 3: teaching from a lesson (aim for 2 min)')
    expect(doc).toContain('### 13-01 · about 2 s\n\nSave as `videos/audio/13-01.wav` (or .mp3)\n\n> Click Present.')
    expect(doc).toContain('### 13-02 · about 10 s')
  })

  it('says which videos have no script yet', () => {
    expect(doc).toContain('## 12 · Lessons 2: saving a lesson as Word or PDF (aim for 1½ min)\n\nNo script yet.')
  })

  it('gives the totals and how to record', () => {
    expect(doc).toContain('2 scenes, about 12 s of narration')
    expect(doc).toMatch(/one file per scene/i)
  })
})
