import { describe, expect, it } from 'vitest'
import { formatLength, validateVideoCatalog, videosForTopic, videoUrl } from '../../src/shared/videos'

const entry = (id: string, number: number, topics: string[] = ['lessons']) => ({ id, number, title: `Video ${number}`, seconds: 95, topics })

describe('the video catalog', () => {
  it('keeps good entries in number order and drops bad ones', () => {
    const raw = {
      videos: [
        entry('13-lessons-teach', 13),
        entry('00-overview', 0, []),
        { ...entry('../evil', 1) },
        { ...entry('02-finding', 2), seconds: -1 },
        { ...entry('03-x', 3), topics: ['nope'] },
        'junk',
      ],
    }
    expect(validateVideoCatalog(raw).map(v => v.id)).toEqual(['00-overview', '13-lessons-teach'])
  })

  it('treats anything that is not a catalog as no videos', () => {
    expect(validateVideoCatalog(null)).toEqual([])
    expect(validateVideoCatalog({ videos: 'x' })).toEqual([])
  })

  it('formats lengths as minutes and seconds', () => {
    expect(formatLength(95)).toBe('1:35')
    expect(formatLength(59.6)).toBe('1:00')
    expect(formatLength(5)).toBe('0:05')
  })

  it('finds the videos for a Help topic', () => {
    const list = [entry('11-a', 11), entry('07-maps', 7, ['maps']), entry('13-b', 13)]
    expect(videosForTopic(list as never, 'lessons').map(v => v.id)).toEqual(['11-a', '13-b'])
    expect(videosForTopic(list as never, 'audio')).toEqual([])
  })

  it('builds app-video addresses', () => {
    expect(videoUrl('13-lessons-teach', 'mp4')).toBe('app-video://local/13-lessons-teach.mp4')
    expect(videoUrl('13-lessons-teach', 'vtt')).toBe('app-video://local/13-lessons-teach.vtt')
  })
})
