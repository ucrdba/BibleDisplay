import { describe, expect, it } from 'vitest'
import { VIDEOS } from '../../videos/list'
import { markNewWords, renderVoiceover } from '../../videos/tool/voiceover'

const words = (n: number) => Array(n).fill('word').join(' ')

describe('the new words of a scene', () => {
  it('marks the words the recording does not have, joining neighbours', () => {
    expect(markNewWords('Open Lists on the left.', 'Open My Work on the left.')).toEqual([
      { text: 'Open', isNew: false },
      { text: 'My Work', isNew: true },
      { text: 'on the left.', isNew: false },
    ])
  })

  it('marks nothing when the words are the same, and everything with no recording', () => {
    expect(markNewWords('Click Present.', 'Click Present.')).toEqual([{ text: 'Click Present.', isNew: false }])
    expect(markNewWords(undefined, 'Click Present.')).toEqual([{ text: 'Click Present.', isNew: true }])
  })

  it('marks the words on both sides of a cut, so a line with words only taken out still shows where', () => {
    expect(markNewWords('Click the big blue button now.', 'Click the button now.')).toEqual([
      { text: 'Click', isNew: false },
      { text: 'the button', isNew: true },
      { text: 'now.', isNew: false },
    ])
  })
})

describe('the voice-over page', () => {
  const page = renderVoiceover(
    VIDEOS.slice(12, 14),
    {
      '13-lessons-teach': {
        scenes: [{ narration: 'Click Present.' }, { narration: 'Open My Work & go.' }, { narration: words(25), tv: true }],
      },
    },
    { '13-01': 'Click Present.', '13-02': 'Open Lists & go.' },
  )
  const scene = (id: string) => page.split('<section').find(s => s.includes(`id="s${id}"`)) ?? ''

  it('keeps the recording of a scene whose words did not change, all in black', () => {
    expect(scene('13-01')).toContain('Keep your recording')
    expect(scene('13-01')).not.toContain('class="new"')
    expect(scene('13-01')).toContain('Click Present.')
  })

  it('has a changed scene read again, with only its new words red', () => {
    expect(scene('13-02')).toContain('Record again')
    expect(scene('13-02')).toContain('Open <span class="new">My Work</span> &amp; go.')
    expect(scene('13-02')).toContain('13-02.mp3')
  })

  it('has a new scene recorded, all red', () => {
    expect(scene('13-03')).toContain('Record: new scene')
    expect(scene('13-03')).toContain(`<span class="new">${words(25)}</span>`)
    expect(scene('13-03')).toContain('about 10 s')
  })

  it('counts what to record and what to keep', () => {
    expect(page).toContain('2 scenes to record')
    expect(page).toContain('1 recording to keep')
  })

  it('says when a video has nothing to record', () => {
    const one = { '13-lessons-teach': { scenes: [{ narration: 'Click Present.' }] } }
    expect(renderVoiceover(VIDEOS.slice(13, 14), one, { '13-01': 'Click Present.' })).toContain('Nothing to record')
    expect(page).not.toContain('Nothing to record')
  })

  it('folds the videos and scenes with nothing to record, and leaves the rest open', () => {
    const one = { '13-lessons-teach': { scenes: [{ narration: 'Click Present.' }] } }
    expect(renderVoiceover(VIDEOS.slice(13, 14), one, { '13-01': 'Click Present.' })).toContain('<details class="video keep">')
    expect(page).toContain('<details class="video" open>')
    expect(scene('13-01')).toContain('<details>')
    expect(scene('13-02')).not.toContain('<details>')
  })

  it('says which videos have no script yet', () => {
    expect(page).toContain('12 · Lessons 2: saving a lesson as Word or PDF')
    expect(page).toContain('No script yet.')
  })
})
