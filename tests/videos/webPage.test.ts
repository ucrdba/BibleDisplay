import { describe, expect, it } from 'vitest'
import type { VideoEntry } from '../../src/shared/videos'
import { VIDEOS } from '../../videos/list'
import { toVtt } from '../../videos/tool/captions'
import { parseVtt, videoFileName, videoPage } from '../../videos/tool/webPage'

const entry = (number: number, title: string): VideoEntry => ({ id: `0${number}-x`, number, title, seconds: 65, topics: [] })

describe('the video web page', () => {
  it('names each video so it reads well and works on any computer', () => {
    expect(videoFileName(entry(6, 'Presenting on a monitor or projector'))).toBe('06 Presenting on a monitor or projector.mp4')
    expect(videoFileName(entry(2, 'Lessons 1: building a lesson'))).toBe('02 Lessons 1 - building a lesson.mp4')
    const names = VIDEOS.map(videoFileName)
    expect(new Set(names).size).toBe(VIDEOS.length)
    for (const n of names) expect(n).toMatch(/^[\w ,.-]+\.mp4$/)
  })

  it('reads back the captions the video tool writes', () => {
    const cues = [{ start: 2, end: 6.09, text: 'Bible Display is for showing the King\nJames Bible on a monitor or projector' }, { start: 61.5, end: 63, text: 'three' }]
    expect(parseVtt(toVtt(cues))).toEqual(cues)
  })

  it('links each video, and keeps titles and captions from breaking the page', () => {
    const html = videoPage([{ entry: entry(1, 'A & B'), cues: [{ start: 0, end: 1, text: '</script>' }] }])
    expect(html).toContain('href="Videos/01%20A%20%26%20B.mp4"')
    expect(html).toContain('<span>A &amp; B</span> <small>1:05</small>')
    expect(html.match(/<\/script>/g)).toHaveLength(1)
  })
})
