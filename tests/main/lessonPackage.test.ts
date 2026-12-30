import { existsSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { packLesson, unpackLesson } from '../../src/main/lessonPackage'
import { LessonPictures, pictureFromUrl, pictureName } from '../../src/main/lessonPictures'

const png = (n: number) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, n])
const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1])
const newStore = () => {
  const dir = join(mkdtempSync(join(tmpdir(), 'pictures-')), 'Lesson pictures')
  return { dir, store: new LessonPictures(dir) }
}
const TEXT = 'Lesson: Mercy\r\n'

describe('LessonPictures', () => {
  it('keeps a picture once, under a name made from its contents', () => {
    const { dir, store } = newStore()
    const name = store.add(png(1))!
    expect(name).toMatch(/^[0-9a-f]{64}\.png$/)
    expect(store.add(png(1))).toBe(name)
    expect(store.add(jpg)).toMatch(/\.jpg$/)
    expect(readdirSync(dir)).toHaveLength(2)
    expect(store.read(name)).toEqual(Buffer.from(png(1)))
  })
  it('refuses what is not a PNG or JPEG', () => {
    const { dir, store } = newStore()
    expect(store.add(strToU8('MZ not a picture'))).toBeNull()
    expect(existsSync(dir)).toBe(false)
  })
  it('cleans away only its own files that are not in use', () => {
    const { dir, store } = newStore()
    const used = store.add(png(1))!
    store.add(png(2))
    writeFileSync(join(dir, 'My holiday.png'), 'mine')
    store.clean([used])
    expect(readdirSync(dir).sort()).toEqual([used, 'My holiday.png'].sort())
  })
  it('answers only for its own names', () => {
    const { store } = newStore()
    const name = store.add(png(1))!
    expect(pictureFromUrl(`lesson-picture://store/${name}`)).toBe(name)
    for (const bad of ['lesson-picture://store/../user.db', `lesson-picture://other/${name}`, 'lesson-picture://store/%2e%2e%2fuser.db']) expect(pictureFromUrl(bad)).toBeNull()
    expect(store.path('../../user.db')).toBeNull()
  })
})

describe('a .lesson file', () => {
  it('brings its pictures along', () => {
    const from = newStore().store
    const names = [from.add(png(1))!, from.add(jpg)!]
    const to = newStore()
    expect(unpackLesson(packLesson(TEXT, names, from), to.store)).toEqual({ kind: 'ok', text: TEXT })
    expect(readdirSync(to.dir).sort()).toEqual([...names].sort())
  })
  it('leaves out pictures it cannot trust, and writes nothing elsewhere', () => {
    const { dir, store } = newStore()
    const wrong = pictureName(png(3))!
    const file = zipSync({ 'lesson.txt': strToU8(TEXT), [`pictures/${wrong}`]: png(4), 'pictures/../../evil.png': png(5), 'run.exe': strToU8('MZ') })
    expect(unpackLesson(file, store)).toEqual({ kind: 'ok', text: TEXT })
    expect(existsSync(dir)).toBe(false)
  })
  it('refuses what is not a lesson, or is cut short', () => {
    const { dir, store } = newStore()
    const from = newStore().store
    const whole = packLesson(TEXT, [from.add(png(1))!], from)
    for (const bad of [strToU8('hello'), new Uint8Array(), whole.slice(0, whole.length - 30), zipSync({ 'other.txt': strToU8('x') })]) expect(unpackLesson(bad, store)).toMatchObject({ kind: 'error' })
    expect(existsSync(dir)).toBe(false)
  })
  it('refuses one that would unpack to too much', () => {
    const { store } = newStore()
    expect(unpackLesson(zipSync({ 'lesson.txt': new Uint8Array(1_048_577) }), store)).toEqual({ kind: 'error', message: 'That lesson file is too large.' })
  })
})
