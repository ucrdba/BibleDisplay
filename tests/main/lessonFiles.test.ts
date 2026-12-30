import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LessonPaths, readLessonFile, safeFileName, writeLessonFile } from '../../src/main/lessonFiles'
import { LessonPictures } from '../../src/main/lessonPictures'
import type { KeptLesson } from '../../src/shared/lesson'

const store = new LessonPictures(join(tmpdir(), 'no-pictures'))
const dir = () => mkdtempSync(join(tmpdir(), 'lesson-'))

describe('readLessonFile', () => {
  it('reads UTF-8 and UTF-16 text', async () => {
    const d = dir()
    writeFileSync(join(d, 'a.txt'), 'Lesson: A\r\njn 3:16', 'utf8')
    expect(await readLessonFile(join(d, 'a.txt'), store)).toEqual({ kind: 'ok', path: join(d, 'a.txt'), text: 'Lesson: A\r\njn 3:16' })
    writeFileSync(join(d, 'b.txt'), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('ps 23', 'utf16le')]))
    expect(await readLessonFile(join(d, 'b.txt'), store)).toMatchObject({ kind: 'ok', text: 'ps 23' })
  })

  it('refuses a file over 1 MB', async () => {
    const d = dir()
    writeFileSync(join(d, 'big.txt'), 'x'.repeat(1_048_577))
    expect(await readLessonFile(join(d, 'big.txt'), store)).toEqual({
      kind: 'error',
      message: 'That file is too large (over 1 MB). A lesson should be a small text file.',
    })
  })

  it('says why a file cannot be read', async () => {
    const r = await readLessonFile(join(dir(), 'missing.txt'), store)
    expect(r.kind).toBe('error')
    expect(r.kind === 'error' && r.message.startsWith('Could not read the file: ')).toBe(true)
  })
})

describe('writeLessonFile', () => {
  it('writes the text as UTF-8', async () => {
    const path = join(dir(), 'out.txt')
    expect(await writeLessonFile(path, 'Lesson: Ruth\r\n', store)).toEqual({ kind: 'saved', path })
    expect(readFileSync(path, 'utf8')).toBe('Lesson: Ruth\r\n')
  })

  it('says why a file cannot be written', async () => {
    const r = await writeLessonFile(join(dir(), 'no', 'such', 'folder', 'x.txt'), 'x', store)
    expect(r.kind === 'error' && r.message.startsWith('Could not save the file: ')).toBe(true)
  })
})

describe('safeFileName', () => {
  it('removes characters Windows does not allow, and falls back to Untitled lesson', () => {
    expect(safeFileName('Ruth: a <story>?')).toBe('Ruth a story')
    expect(safeFileName(' ?? ')).toBe('Untitled lesson')
  })
})

describe('LessonPaths', () => {
  const kept = (path: string | null): KeptLesson => ({ lesson: { title: 'A', opening: '', steps: [] }, path, dirty: false })

  it('keeps an allowed path, nulls an unknown one, and leaves null alone', () => {
    const paths = new LessonPaths()
    paths.allow('C:\\Lessons\\A.txt')
    expect(paths.has('C:\\Lessons\\A.txt')).toBe(true)
    expect(paths.has('C:\\Other.txt')).toBe(false)
    expect(paths.keep(kept('C:\\Lessons\\A.txt'))?.path).toBe('C:\\Lessons\\A.txt')
    expect(paths.keep(kept('C:\\Other.txt'))?.path).toBeNull()
    expect(paths.keep(kept(null))?.path).toBeNull()
    expect(paths.keep(null)).toBeNull()
  })
})
