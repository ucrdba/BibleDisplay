import { describe, expect, it } from 'vitest'
import { missingVideos } from '../../videos/tool/checkVideos'

const catalog = (ids: string[]) =>
  JSON.stringify({ videos: ids.map(id => ({ id, number: Number(id.slice(0, 2)), title: id, seconds: 60, topics: [] })) })

describe('the release check for videos', () => {
  it('passes when every expected video, its captions and its catalog entry are there', () => {
    expect(missingVideos(catalog(['00-a', '01-b']), ['00-a.mp4', '00-a.vtt', '01-b.mp4', '01-b.vtt', 'catalog.json'], ['00-a', '01-b'])).toEqual([])
  })

  it('names what is missing', () => {
    expect(missingVideos(catalog(['00-a']), ['00-a.mp4', '01-b.mp4', '01-b.vtt'], ['00-a', '01-b'])).toEqual([
      '00-a.vtt',
      '01-b (not in catalog.json)',
    ])
    expect(missingVideos(null, [], ['00-a'])).toEqual(['catalog.json'])
  })
})
