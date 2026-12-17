// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { useLesson } from '../../src/renderer/src/control/useLesson'
import { useLessonFiles, type LessonFilesApi } from '../../src/renderer/src/control/useLessonFiles'
import type { KeptLesson } from '../../src/shared/lesson'
import { renderHook, settle } from '../helpers/renderHook'

const SAVED: KeptLesson = { lesson: { title: 'Ruth', opening: '', steps: [{ kind: 'passage', text: 'ruth 1:16', note: '' }] }, path: 'C:\\Ruth.txt', dirty: false }

function fakeApi(over: Partial<LessonFilesApi> = {}): LessonFilesApi {
  return {
    openLessonFile: vi.fn(async () => ({ kind: 'ok' as const, path: 'C:\\L\\Jonah.txt', text: 'jonah 1:1\n> Ask where Tarshish is.' })),
    saveLessonFile: vi.fn(async (path: string | null) => ({ kind: 'saved' as const, path: path ?? 'C:\\L\\New.txt' })),
    readClipboardText: vi.fn(async () => 'Sure!\n```\nLesson: Esther\nesther 4:14\n```'),
    writeClipboardText: vi.fn(async () => {}),
    ...over,
  }
}

async function setup(kept: KeptLesson | null, api = fakeApi()) {
  const hook = renderHook(() => {
    const lesson = useLesson(async () => kept, () => {})
    const files = useLessonFiles(api, lesson, ['The Exodus and Conquest of Canaan'], l => l)
    return { lesson, files }
  })
  await settle()
  return { hook, api }
}

describe('useLessonFiles', () => {
  it('opens a file, titled by its name, saved and with no question when nothing is unsaved', async () => {
    const { hook } = await setup(SAVED)
    await settle(() => hook.current.files.open())
    expect(hook.current.lesson.kept).toEqual({
      lesson: { title: 'Jonah', opening: '', steps: [{ kind: 'passage', text: 'jonah 1:1', note: 'Ask where Tarshish is.' }] },
      path: 'C:\\L\\Jonah.txt',
      dirty: false,
    })
  })

  it('asks before replacing unsaved changes; Cancel keeps them', async () => {
    const { hook, api } = await setup({ ...SAVED, dirty: true })
    await settle(() => hook.current.files.open())
    expect(hook.current.files.asking).toBe('Ruth')
    expect(api.openLessonFile).not.toHaveBeenCalled()
    await settle(() => hook.current.files.answer('cancel'))
    expect(hook.current.files.asking).toBeNull()
    expect(hook.current.lesson.kept!.lesson.title).toBe('Ruth')
  })

  it("Don't save goes on; Save saves first, then goes on", async () => {
    const { hook, api } = await setup({ ...SAVED, dirty: true })
    await settle(() => hook.current.files.newLesson())
    await settle(() => hook.current.files.answer('save'))
    expect(api.saveLessonFile).toHaveBeenCalledWith('C:\\Ruth.txt', 'Ruth', expect.stringContaining('ruth 1:16'))
    expect(hook.current.lesson.kept).toEqual({ lesson: { title: 'Untitled lesson', opening: '', steps: [] }, path: null, dirty: false })
  })

  it('a failed save keeps the lesson and says why', async () => {
    const api = fakeApi({ saveLessonFile: vi.fn(async () => ({ kind: 'error' as const, message: 'Could not save the file: disk full' })) })
    const { hook } = await setup({ ...SAVED, dirty: true }, api)
    await settle(() => hook.current.files.newLesson())
    await settle(() => hook.current.files.answer('save'))
    expect(hook.current.lesson.kept!.lesson.title).toBe('Ruth')
    expect(hook.current.files.error).toBe('Could not save the file: disk full')
  })

  it('pastes the code block of a chatbot answer as a new unsaved lesson', async () => {
    const { hook } = await setup(null)
    await settle(() => hook.current.files.paste())
    expect(hook.current.lesson.kept).toEqual({ lesson: { title: 'Esther', opening: '', steps: [{ kind: 'passage', text: 'esther 4:14', note: '' }] }, path: null, dirty: true })
  })

  it('says when the clipboard has no text', async () => {
    const { hook } = await setup(null, fakeApi({ readClipboardText: vi.fn(async () => '  ') }))
    await settle(() => hook.current.files.paste())
    expect(hook.current.files.error).toBe('The clipboard has no text to paste.')
    expect(hook.current.lesson.kept).toBeNull()
  })

  it('Save As asks even when the lesson has a file, and marks it saved', async () => {
    const { hook, api } = await setup({ ...SAVED, dirty: true })
    let ok = false
    await settle(async () => (ok = await hook.current.files.saveAs()))
    expect(ok).toBe(true)
    expect(api.saveLessonFile).toHaveBeenCalledWith(null, 'Ruth', expect.any(String))
    expect(hook.current.lesson.kept).toMatchObject({ path: 'C:\\L\\New.txt', dirty: false })
  })

  it('copies the AI prompt and says what to do next', async () => {
    const { hook, api } = await setup(null)
    await settle(() => hook.current.files.copyPrompt())
    expect(api.writeClipboardText).toHaveBeenCalledWith(expect.stringContaining('- The Exodus and Conquest of Canaan'))
    expect(hook.current.files.notice).toBe('Copied. Paste it into a chatbot, fill in the first line, and paste its answer back with Paste lesson.')
  })
})
