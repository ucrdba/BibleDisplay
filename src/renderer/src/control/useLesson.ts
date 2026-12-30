import { useEffect, useRef, useState } from 'react'
import type { KeptLesson, Lesson, LessonStep } from '../../../shared/lesson'
import { addStep, addSteps, emptyLesson, moveStep, removeSteps, setNote } from '../../../shared/lessonEdit'
import { clickSelection, contextSelection, EMPTY_SELECTION, type ListSelection } from '../../../shared/listSelection'
import { nextPlace, type SlideStep } from '../../../shared/slides'
import type { ClickMods } from './SelectableList'

export interface LessonControl {
  /** The open lesson; null when there is none (or it has not loaded yet). */
  kept: KeptLesson | null
  /** The step being taught, or null. */
  current: number | null
  /** How many points are out, of a slide that shows one at a time. */
  out: number
  /** The same, up to date within an event too. */
  outNow(): number
  selection: ListSelection
  replace(kept: KeptLesson | null): void
  add(step: LessonStep): void
  /** Several steps, in order, after the one being taught. */
  addAll(steps: LessonStep[]): void
  setSlide(index: number, slide: SlideStep): void
  removeSelected(): void
  move(from: number, to: number): void
  setNote(index: number | null, note: string): void
  rename(title: string): void
  /** Any other change, such as to the handout. */
  change(change: (lesson: Lesson) => Lesson): void
  markSaved(path: string): void
  /** A plain click returns the step to go to; Ctrl/Shift+click only select and return null. */
  click(index: number, mods: ClickMods): number | null
  context(index: number): void
  /** N (1) / P (-1): the step to go to, or null when it stays. */
  step(dir: 1 | -1): number | null
}

const only = (i: number): ListSelection => ({ selected: [i], anchor: i })

/** The open lesson, the step being taught and the selected steps. Every change to the lesson is saved at once. */
export function useLesson(load: () => Promise<KeptLesson | null>, save: (kept: KeptLesson | null) => void): LessonControl {
  const [kept, setKept] = useState<KeptLesson | null>(null)
  const [current, setCurrent] = useState<number | null>(null)
  const [out, setOut] = useState(0)
  const [selection, setSelection] = useState<ListSelection>(EMPTY_SELECTION)
  // The latest values, so several calls in one event see each other's changes.
  const live = useRef({ kept, current, out, selection })
  live.current = { kept, current, out, selection }
  const touched = useRef(false)

  useEffect(() => {
    void load().then(k => {
      if (!touched.current) setKept(k)
    })
  }, [])

  const keep = (next: KeptLesson | null) => {
    touched.current = true
    live.current.kept = next
    setKept(next)
    save(next)
  }
  const edit = (change: (lesson: Lesson) => Lesson) => {
    const k = live.current.kept ?? { lesson: emptyLesson(), path: null, dirty: false }
    keep({ ...k, lesson: change(k.lesson), dirty: true })
  }
  const setCur = (c: number | null, points = 0) => {
    live.current.current = c
    live.current.out = points
    setCurrent(c)
    setOut(points)
  }
  const setSel = (s: ListSelection) => {
    live.current.selection = s
    setSelection(s)
  }

  return {
    kept,
    current,
    out,
    outNow: () => live.current.out,
    selection,
    replace: next => {
      keep(next)
      setCur(null)
      setSel(EMPTY_SELECTION)
    },
    add: step => {
      const k = live.current.kept ?? { lesson: emptyLesson(), path: null, dirty: false }
      const r = addStep(k.lesson, step, live.current.current)
      if (r.at < 0) return
      keep({ ...k, lesson: r.lesson, dirty: true })
      setSel(only(r.at))
    },
    addAll: added => {
      const k = live.current.kept ?? { lesson: emptyLesson(), path: null, dirty: false }
      const r = addSteps(k.lesson, added, live.current.current)
      if (r.at < 0) return
      keep({ ...k, lesson: r.lesson, dirty: true })
      setSel(only(r.at))
    },
    setSlide: (index, slide) => edit(lesson => ({ ...lesson, steps: lesson.steps.map((s, i) => (i === index ? slide : s)) })),
    removeSelected: () => {
      const sel = live.current.selection.selected
      if (sel.length === 0 || !live.current.kept) return
      const r = removeSteps(live.current.kept.lesson, sel, live.current.current)
      edit(() => r.lesson)
      setCur(r.current, live.current.out)
      setSel(EMPTY_SELECTION)
    },
    move: (from, to) => {
      if (!live.current.kept) return
      const r = moveStep(live.current.kept.lesson, from, to, live.current.current)
      if (r.lesson === live.current.kept.lesson) return
      edit(() => r.lesson)
      setCur(r.current, live.current.out)
      setSel(only(to))
    },
    setNote: (index, note) => edit(lesson => setNote(lesson, index, note)),
    rename: title => {
      const t = title.trim()
      if (t) edit(lesson => ({ ...lesson, title: t }))
    },
    change: edit,
    markSaved: path => {
      const k = live.current.kept
      if (k) keep({ ...k, path, dirty: false })
    },
    click: (index, mods) => {
      setSel(clickSelection(live.current.selection, index, mods))
      if (mods.ctrl || mods.shift) return null
      setCur(index)
      return index
    },
    context: index => setSel(contextSelection(live.current.selection, index)),
    step: dir => {
      const { kept: k, current: step, out: points } = live.current
      const place = nextPlace(k?.lesson.steps ?? [], step === null ? null : { step, out: points }, dir)
      if (!place) return null
      setCur(place.step, place.out)
      setSel(only(place.step))
      return place.step
    },
  }
}
