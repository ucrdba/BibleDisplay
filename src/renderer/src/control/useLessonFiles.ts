import { useRef, useState } from 'react'
import { lessonPrompt } from '../../../shared/aiPrompt'
import type { ControlApi } from '../../../shared/api'
import { extractLessonText, formatLesson, parseLesson, titleFromPath, type Lesson } from '../../../shared/lesson'
import { emptyLesson } from '../../../shared/lessonEdit'
import type { LessonControl } from './useLesson'

export type LessonFilesApi = Pick<ControlApi, 'openLessonFile' | 'saveLessonFile' | 'readClipboardText' | 'writeClipboardText'>

export interface LessonFiles {
  error: string | null
  notice: string | null
  asking: string | null
  newLesson(): void
  open(): void
  paste(): void
  save(): Promise<boolean>
  saveAs(): Promise<boolean>
  copyPrompt(): void
  answer(answer: 'save' | 'discard' | 'cancel'): void
}

const COPIED = 'Copied. Paste it into a chatbot, fill in the first line, and paste its answer back with Paste lesson.'

/** New, Open…, Save, Save As…, Paste lesson and Copy AI prompt, asking first before unsaved changes are replaced. */
export function useLessonFiles(api: LessonFilesApi, lesson: LessonControl, mapTitles: string[], forSave: (l: Lesson) => Lesson): LessonFiles {
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [asking, setAsking] = useState<string | null>(null)
  const pending = useRef<(() => Promise<void>) | null>(null)

  const write = async (path: string | null): Promise<boolean> => {
    const k = lesson.kept
    if (!k) return false
    const r = await api.saveLessonFile(path, k.lesson.title, formatLesson(forSave(k.lesson)))
    if (r.kind === 'saved') {
      lesson.markSaved(r.path)
      setError(null)
      return true
    }
    if (r.kind === 'error') setError(r.message)
    return false
  }

  // Replacing the open lesson: ask first when it has unsaved changes.
  const replaceWith = (action: () => Promise<void>) => {
    setNotice(null)
    if (lesson.kept?.dirty) {
      pending.current = action
      setAsking(lesson.kept.lesson.title)
      return
    }
    void action()
  }

  const openFile = async () => {
    const r = await api.openLessonFile()
    if (r.kind === 'canceled') return
    if (r.kind === 'error') {
      setError(r.message)
      return
    }
    setError(null)
    lesson.replace({ lesson: parseLesson(r.text, titleFromPath(r.path)), path: r.path, dirty: false })
  }

  const pasteText = async () => {
    const text = await api.readClipboardText()
    if (!text.trim()) {
      setError('The clipboard has no text to paste.')
      return
    }
    setError(null)
    lesson.replace({ lesson: parseLesson(extractLessonText(text)), path: null, dirty: true })
  }

  return {
    error,
    notice,
    asking,
    newLesson: () =>
      replaceWith(async () => {
        setError(null)
        lesson.replace({ lesson: emptyLesson(), path: null, dirty: false })
      }),
    open: () => replaceWith(openFile),
    paste: () => replaceWith(pasteText),
    save: () => write(lesson.kept?.path ?? null),
    saveAs: () => write(null),
    copyPrompt: () => {
      void api.writeClipboardText(lessonPrompt(mapTitles)).then(() => setNotice(COPIED))
    },
    answer: a => {
      const action = pending.current
      pending.current = null
      setAsking(null)
      if (!action || a === 'cancel') return
      if (a === 'discard') {
        void action()
        return
      }
      void write(lesson.kept?.path ?? null).then(ok => {
        if (ok) void action()
      })
    },
  }
}
