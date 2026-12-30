import { IMPORT_LIMIT } from './importList'
import { HandoutLines, lessonHandoutLines, normalizeLessonHandout, normalizeStepHandout, stepHandoutLines, type LessonHandout, type StepHandout } from './handout'
import type { MapView } from './maps'
import { normalizeMapView } from './mapView'
import { hasContent, normalizeSlide, readSlideLine, slideLines, slideStart, type SlideStep } from './slides'

/** One step of a lesson: verses to show, a map, or a slide. The note is private to the teacher. */
export type LessonStep =
  | { kind: 'passage'; text: string; note: string; handout?: StepHandout }
  | { kind: 'map'; name: string; view: MapView | null; note: string; handout?: StepHandout }
  | SlideStep

export interface Lesson {
  title: string
  /** The note written before the first step, about the whole lesson. */
  opening: string
  steps: LessonStep[]
  /** The student handout's choices and closing questions; missing while they are as they start. */
  handout?: LessonHandout
}

/** The lesson the app keeps between sessions: its file (if saved) and whether it has unsaved changes. */
export interface KeptLesson {
  lesson: Lesson
  path: string | null
  dirty: boolean
}

export type LessonFileResult = { kind: 'ok'; path: string; text: string } | { kind: 'canceled' } | { kind: 'error'; message: string }
export type SaveLessonResult = { kind: 'saved'; path: string } | { kind: 'canceled' } | { kind: 'error'; message: string }

export const UNTITLED = 'Untitled lesson'

const TITLE = /^lesson:(.*)$/i
const MAP = /^map:(.*)$/i
const SLIDE = /^slide:(.*)$/i
const WITH_VIEW = /^(.*?)\s*@\s*(\S+)\s+(\S+)\s+(\S+)\s+(\S+)$/

function mapStep(rest: string): LessonStep {
  const v = WITH_VIEW.exec(rest.trim())
  if (!v) return { kind: 'map', name: rest.trim(), view: null, note: '' }
  const [cx, cy, w, h] = v.slice(2, 6).map(Number)
  return { kind: 'map', name: v[1].trim(), view: normalizeMapView({ cx, cy, w, h }), note: '' }
}

// Only a lesson that has a handout gets the property, so one without is the same as before.
const handoutOf = <T>(handout: T | undefined) => (handout ? { handout } : {})
const withHandout = (step: LessonStep, handout: StepHandout | undefined): LessonStep => ({ ...step, ...handoutOf(handout) })

/** Reads lesson text. Never fails: lines it cannot use become passage steps, which are checked later. */
export function parseLesson(text: string, fallbackTitle: string = UNTITLED): Lesson {
  let title = ''
  let started = false
  let full = false
  const opening: string[] = []
  const steps: LessonStep[] = []
  const notes: string[][] = []
  const whole = new HandoutLines()
  const handouts: HandoutLines[] = []
  for (const raw of text.replace(/^﻿/, '').split(/\r\n|\r|\n/)) {
    const line = raw.trim()
    if (line === '') continue
    // A slide's own lines, right under it.
    const last = steps.at(-1)
    const slide = !full && last?.kind === 'slide' ? readSlideLine(last, line) : null
    if (slide) {
      steps[steps.length - 1] = slide
      continue
    }
    if (line.startsWith('#')) {
      // Comments, except the handout's lines.
      if (!full) (handouts.at(-1) ?? whole).add(line)
      continue
    }
    if (!started) {
      started = true
      const t = TITLE.exec(line)
      if (t) {
        title = t[1].trim()
        continue
      }
    }
    if (line.startsWith('>')) {
      if (full) continue
      const note = line.slice(1).replace(/^ /, '')
      if (steps.length === 0) opening.push(note)
      else notes[steps.length - 1].push(note)
      continue
    }
    if (steps.length >= IMPORT_LIMIT) {
      full = true
      continue
    }
    const m = MAP.exec(line)
    const s = SLIDE.exec(line)
    steps.push(m ? mapStep(m[1]) : s ? slideStart(s[1]) : { kind: 'passage', text: line, note: '' })
    notes.push([])
    handouts.push(new HandoutLines())
  }
  return {
    title: title || fallbackTitle,
    opening: opening.join('\n'),
    steps: steps.map((s, i) => withHandout({ ...s, note: notes[i].join('\n') }, handouts[i].step())),
    ...handoutOf(whole.lesson()),
  }
}

const round = (n: number) => String(Math.round(n * 10000) / 10000)
const noteLines = (note: string) => (note === '' ? [] : note.split('\n').map(l => (l === '' ? '>' : `> ${l}`)))

/** Writes a lesson in the file format, with Windows line endings. Comments and blank lines are not kept. */
export function formatLesson(lesson: Lesson): string {
  const out = [`Lesson: ${lesson.title}`, ...noteLines(lesson.opening), ...lessonHandoutLines(lesson.handout)]
  for (const s of lesson.steps) {
    if (s.kind === 'passage') out.push(s.text)
    else if (s.kind === 'slide') out.push(...slideLines(s))
    else out.push(`map: ${s.name}${s.view ? ` @ ${[s.view.cx, s.view.cy, s.view.w, s.view.h].map(round).join(' ')}` : ''}`)
    out.push(...noteLines(s.note), ...stepHandoutLines(s.handout))
  }
  return out.join('\r\n') + '\r\n'
}

/** The file name without its folder or a .txt extension. */
export function titleFromPath(path: string): string {
  const name = path.split(/[\\/]/).pop() ?? path
  return name.replace(/\.txt$/i, '')
}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null
const str = (v: unknown) => (typeof v === 'string' ? v : '')

function normalizeStep(raw: unknown): LessonStep | null {
  if (!isObj(raw)) return null
  const note = str(raw.note)
  const handout = normalizeStepHandout(raw.handout)
  if (raw.kind === 'passage' && typeof raw.text === 'string' && raw.text.trim()) return withHandout({ kind: 'passage', text: raw.text.trim(), note }, handout)
  if (raw.kind === 'map' && typeof raw.name === 'string' && raw.name.trim()) {
    return withHandout({ kind: 'map', name: raw.name.trim(), view: normalizeMapView(raw.view), note }, handout)
  }
  if (raw.kind === 'slide') {
    const slide = normalizeSlide(raw)
    return hasContent(slide) ? withHandout(slide, handout) : null
  }
  return null
}

/** Checks a kept lesson read from the database or sent by the window; null when it is not one. */
export function normalizeKeptLesson(raw: unknown): KeptLesson | null {
  if (!isObj(raw) || !isObj(raw.lesson) || !Array.isArray(raw.lesson.steps)) return null
  const l = raw.lesson
  const steps = (l.steps as unknown[]).map(normalizeStep).filter((s): s is LessonStep => s !== null).slice(0, IMPORT_LIMIT)
  return {
    lesson: { title: typeof l.title === 'string' && l.title.trim() ? l.title.trim() : UNTITLED, opening: str(l.opening), steps, ...handoutOf(normalizeLessonHandout(l.handout)) },
    path: typeof raw.path === 'string' && raw.path !== '' ? raw.path : null,
    dirty: raw.dirty === true,
  }
}
