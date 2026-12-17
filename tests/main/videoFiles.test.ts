import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadVideoCatalog, videoFilePath } from '../../src/main/videoFiles'

function folder(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'videos-'))
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
  return dir
}

const catalog = (ids: string[]) =>
  JSON.stringify({ videos: ids.map((id, i) => ({ id, number: Number(id.slice(0, 2)), title: `V${i}`, seconds: 60, topics: [] })) })

describe('the bundled videos', () => {
  it('lists only catalog videos whose MP4 is there', () => {
    const dir = folder({ 'catalog.json': catalog(['00-overview', '13-lessons-teach']), '13-lessons-teach.mp4': 'x' })
    expect(loadVideoCatalog(dir).map(v => v.id)).toEqual(['13-lessons-teach'])
  })

  it('has no videos when the folder or catalog is missing or broken', () => {
    expect(loadVideoCatalog(join(tmpdir(), 'no-such-videos-folder'))).toEqual([])
    expect(loadVideoCatalog(folder({ 'catalog.json': '{oops' }))).toEqual([])
  })

  it('maps an address to a known video\'s MP4 or captions, and refuses anything else', () => {
    const dir = 'C:\\videos'
    const ids = new Set(['13-lessons-teach'])
    expect(videoFilePath('app-video://local/13-lessons-teach.mp4', dir, ids)).toEqual({
      path: join(dir, '13-lessons-teach.mp4'),
      type: 'video/mp4',
    })
    expect(videoFilePath('app-video://local/13-lessons-teach.vtt', dir, ids)?.type).toBe('text/vtt')
    for (const url of [
      'app-video://local/00-overview.mp4',
      'app-video://local/13-lessons-teach.srt',
      'app-video://local/..%2F..%2Fuser.db',
      'app-video://local/sub/13-lessons-teach.mp4',
      'app-video://other/13-lessons-teach.mp4',
      'app-video://local/catalog.json',
      'not a url',
    ]) {
      expect(videoFilePath(url, dir, ids)).toBeNull()
    }
  })
})
