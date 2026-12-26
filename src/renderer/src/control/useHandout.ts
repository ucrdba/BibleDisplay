import { useEffect, useMemo, useRef, useState } from 'react'
import type { Lesson } from '../../../shared/lesson'
import { parseReferences } from '../../../shared/parser'
import type { BibleIndex, DisplayGroup, RefGroup } from '../../../shared/types'

export const UNDO_MAX = 20

export interface HandoutControl {
  /** Each step's passages; null for a map or a step that cannot be shown. */
  passages: 'loading' | 'error' | (DisplayGroup[] | null)[]
  retry(): void
  /** Changes the lesson. Changes with the same `typing` one after another are undone together. */
  change(change: (lesson: Lesson) => Lesson, typing?: string): void
  canUndo: boolean
  undo(): void
}

/** The handout window's verses, and its changes to the lesson with Undo. */
export function useHandout(lesson: Lesson, onChange: (change: (lesson: Lesson) => Lesson) => void, index: BibleIndex): HandoutControl {
  const [passages, setPassages] = useState<HandoutControl['passages']>('loading')
  const [attempt, setAttempt] = useState(0)
  const past = useRef<Lesson[]>([])
  const lastTyping = useRef<string | undefined>(undefined)
  const [canUndo, setCanUndo] = useState(false)

  const texts = lesson.steps.map(s => (s.kind === 'passage' ? s.text : null))
  const groups = useMemo(
    () =>
      texts.map((text): RefGroup[] | null => {
        const parsed = text === null ? null : parseReferences(text, index)
        return parsed && parsed.errors.length === 0 && parsed.groups.length > 0 ? parsed.groups : null
      }),
    [JSON.stringify(texts), index],
  )
  useEffect(() => {
    let live = true
    setPassages('loading')
    window.bible.control.loadGroups(groups.flatMap(g => g ?? [])).then(
      loaded => {
        if (!live) return
        let at = 0
        setPassages(groups.map(g => (g ? loaded.slice(at, (at += g.length)) : null)))
      },
      () => live && setPassages('error'),
    )
    return () => {
      live = false
    }
  }, [groups, attempt])

  return {
    passages,
    retry: () => setAttempt(n => n + 1),
    change: (change, typing) => {
      if (change(lesson) === lesson) return
      if (!typing || typing !== lastTyping.current) past.current = [...past.current, lesson].slice(-UNDO_MAX)
      lastTyping.current = typing
      setCanUndo(true)
      onChange(change)
    },
    canUndo,
    undo: () => {
      const before = past.current.pop()
      lastTyping.current = undefined
      setCanUndo(past.current.length > 0)
      if (before) onChange(() => before)
    },
  }
}
