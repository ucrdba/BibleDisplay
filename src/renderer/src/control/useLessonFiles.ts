import { useRef, useState } from 'react'
import type { ControlApi } from '../../../shared/api'
import { formatLesson, parseLesson, titleFromPath, type Lesson } from '../../../shared/lesson'
import { emptyLesson } from '../../../shared/lessonEdit'
import type { LessonControl } from './useLesson'

export type LessonFilesApi = Pick<ControlApi, 'openLessonFile' | 'saveLessonFile'>

export interface LessonFiles {
  error: string | null
  asking: string | null
  newLesson(): void
  open(): void
  save(): Promise<boolean>
  saveAs(): Promise<boolean>
  answer(answer: 'save' | 'discard' | 'cancel'): void
}

/** New, Open…, Save and Save As…, asking first before unsaved changes are replaced. */
export function useLessonFiles(api: LessonFilesApi, lesson: LessonControl, forSave: (l: Lesson) => Lesson): LessonFiles {
  const [error, setError] = useState<string | null>(null)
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

  return {
    error,
    asking,
    newLesson: () =>
      replaceWith(async () => {
        setError(null)
        lesson.replace({ lesson: emptyLesson(), path: null, dirty: false })
      }),
    open: () => replaceWith(openFile),
    save: () => write(lesson.kept?.path ?? null),
    saveAs: () => write(null),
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
