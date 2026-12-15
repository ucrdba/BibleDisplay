import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { audioFilePath, serveAudio } from '../../src/main/audio/audioProtocol'

const folders = { own: 'C:\\Own', librivox: 'D:\\Lv' }

describe('audioFilePath', () => {
  it('gives a plain .mp3 file directly inside the right folder', () => {
    expect(audioFilePath('bible-audio://own/Genesis%2001.mp3', folders)).toBe(join('C:\\Own', 'Genesis 01.mp3'))
    expect(audioFilePath('bible-audio://librivox/bible_001_kjv_64kb.mp3', folders)).toBe(join('D:\\Lv', 'bible_001_kjv_64kb.mp3'))
  })

  it('refuses anything else', () => {
    for (const url of [
      'bible-audio://own/..%2Fsecret.mp3',
      'bible-audio://own/sub%5Ca.mp3',
      'bible-audio://own/sub/a.mp3',
      'bible-audio://own/notes.txt',
      'bible-audio://own/x:y.mp3',
      'bible-audio://own/x%3Ay.mp3',
      'bible-audio://own/a*.mp3',
      'bible-audio://own/a%3F.mp3',
      'bible-audio://own/a%22.mp3',
      'bible-audio://own/a%3C.mp3',
      'bible-audio://own/a%3E.mp3',
      'bible-audio://own/a%7C.mp3',
      'bible-audio://other/a.mp3',
      'bible-audio://own/',
      'not a url',
    ]) {
      expect(audioFilePath(url, folders)).toBeNull()
    }
    expect(audioFilePath('bible-audio://own/a.mp3', { own: null, librivox: 'D:\\Lv' })).toBeNull()
  })
})

describe('serveAudio', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'serve-')), 'a.mp3')
  writeFileSync(file, '0123456789')

  it('serves the whole file', async () => {
    const res = await serveAudio(file, null)
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('audio/mpeg')
    expect(res.headers.get('Accept-Ranges')).toBe('bytes')
    expect(await res.text()).toBe('0123456789')
  })

  it('serves a range', async () => {
    const res = await serveAudio(file, 'bytes=2-5')
    expect(res.status).toBe(206)
    expect(res.headers.get('Content-Range')).toBe('bytes 2-5/10')
    expect(await res.text()).toBe('2345')
    expect(await (await serveAudio(file, 'bytes=7-')).text()).toBe('789')
    expect(await (await serveAudio(file, 'bytes=-3')).text()).toBe('789')
  })

  it('refuses a range past the end, and a missing file', async () => {
    expect((await serveAudio(file, 'bytes=20-')).status).toBe(416)
    expect((await serveAudio(join(tmpdir(), 'missing-audio.mp3'), null)).status).toBe(404)
  })
})
