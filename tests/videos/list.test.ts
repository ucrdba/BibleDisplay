import { describe, expect, it } from 'vitest'
import { HELP_TOPICS } from '../../src/shared/videos'
import { findVideo, sceneId, VIDEOS, videoId } from '../../videos/list'

describe('the video list', () => {
  it('has the 29 videos, numbered 0 to 28 in order', () => {
    expect(VIDEOS.map(v => v.number)).toEqual([...Array(29).keys()])
    expect(VIDEOS.map(videoId)).toEqual([
      '00-overview', '01-first-start', '02-finding-verses', '03-searching', '04-browsing', '05-reading',
      '06-presenting', '07-maps', '08-audio', '09-cross-references', '10-highlights', '11-lessons-build',
      '12-lessons-export', '13-lessons-teach', '14-saving', '15-settings', '16-popouts', '17-verse-times',
      '18-following-audio', '19-word-study', '20-notes', '21-compare', '22-harmony', '23-reading-plan',
      '24-memory-verses', '25-handouts', '26-teacher-view', '27-topics', '28-slides',
    ])
  })

  it('links every video but the overview to Help topics that exist', () => {
    for (const v of VIDEOS.slice(1)) expect(v.topics.length).toBeGreaterThan(0)
    for (const v of VIDEOS) for (const t of v.topics) expect(HELP_TOPICS).toContain(t)
  })

  it('names scenes by video and scene number, counting scenes from 1', () => {
    expect(sceneId(VIDEOS[13], 0)).toBe('13-01')
    expect(sceneId(VIDEOS[2], 10)).toBe('02-11')
  })

  it('finds a video by number or by id', () => {
    expect(findVideo('13')?.slug).toBe('lessons-teach')
    expect(findVideo('7')?.slug).toBe('maps')
    expect(findVideo('13-lessons-teach')?.number).toBe(13)
    expect(findVideo('16')?.slug).toBe('popouts')
    expect(findVideo('17')?.slug).toBe('verse-times')
    expect(findVideo('26')?.slug).toBe('teacher-view')
    expect(findVideo('29')).toBeUndefined()
    expect(findVideo('lessons')).toBeUndefined()
  })
})
