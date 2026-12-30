import type { StepHandout } from './handout'
import type { LessonStep } from './lesson'

export const SLIDE_LAYOUTS = ['words', 'picture', 'left', 'right', 'below'] as const
export type SlideLayout = (typeof SLIDE_LAYOUTS)[number]

/** A slide the teacher made, or a page of one made elsewhere (a picture alone). */
export interface SlideStep {
  kind: 'slide'
  heading: string
  points: string[]
  bullets: boolean
  /** One point at a time. */
  reveal: boolean
  layout: SlideLayout
  /** Its name in the picture store, or null. */
  picture: string | null
  note: string
  handout?: StepHandout
}

/** What the display needs to draw a slide. */
export interface DisplaySlide {
  /** What the study window calls it; the class never sees it. */
  name: string
  heading: string
  points: string[]
  bullets: boolean
  layout: SlideLayout
  picture: string | null
  /** How many points are to be seen; the others keep their places. */
  out: number
}

export const HEADING_MAX = 300
export const POINT_MAX = 1000
export const POINTS_MAX = 50
/** Pictures are kept no longer than this on a side. */
export const PICTURE_SIDE = 2560

const PICTURE = /^[0-9a-f]{64}\.(?:png|jpg)$/
/** A name of the picture store: the SHA-256 of the contents, and what kind it is. */
export const isPictureName = (v: unknown): v is string => typeof v === 'string' && PICTURE.test(v)
export const pictureUrl = (name: string) => `lesson-picture://store/${name}`

export const emptySlide = (): SlideStep => ({
  kind: 'slide', heading: '', points: [], bullets: true, reveal: false, layout: 'words', picture: null, note: '',
})

type Obj = Record<string, unknown>
const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** Checks a slide. A layout it does not know, or one its picture does not suit, becomes one that shows everything. */
export function normalizeSlide(raw: Obj): SlideStep {
  const picture = isPictureName(raw.picture) ? raw.picture : null
  const known = SLIDE_LAYOUTS.find(l => l === raw.layout)
  return {
    kind: 'slide',
    heading: line(raw.heading, HEADING_MAX),
    points: (Array.isArray(raw.points) ? raw.points : []).map(p => line(p, POINT_MAX)).filter(p => p !== '').slice(0, POINTS_MAX),
    bullets: raw.bullets !== false,
    reveal: raw.reveal === true,
    layout: picture === null ? 'words' : known && known !== 'words' ? known : 'right',
    picture,
    note: typeof raw.note === 'string' ? raw.note : '',
  }
}

export const hasContent = (s: SlideStep) => s.heading !== '' || s.points.length > 0 || s.picture !== null
export const slideLabel = (s: SlideStep) => s.heading || s.points[0] || 'Slide'

// ---- One point at a time

/** How many points come out one by one; 0 when the slide is shown whole. */
export const revealCount = (s: LessonStep | undefined) => (s?.kind === 'slide' && s.reveal && s.layout !== 'picture' ? s.points.length : 0)

/** Where the lesson is: the step being taught, and how many of its points are out. */
export interface Place {
  step: number
  out: number
}

/** Where N (1) or P (-1) goes: the next point, or the next step. Null when it stays. */
export function nextPlace(steps: LessonStep[], at: Place | null, dir: 1 | -1): Place | null {
  if (!at) return dir === 1 && steps.length > 0 ? { step: 0, out: 0 } : null
  const count = revealCount(steps[at.step])
  const out = Math.min(at.out, count)
  if (dir === 1 && out < count) return { step: at.step, out: out + 1 }
  if (dir === -1 && out > 0) return { step: at.step, out: out - 1 }
  const step = at.step + dir
  if (step < 0 || step >= steps.length) return null
  return { step, out: dir === 1 ? 0 : revealCount(steps[step]) }
}

export function toDisplaySlide(s: SlideStep, out: number): DisplaySlide {
  const { heading, points, bullets, layout, picture } = s
  const count = revealCount(s)
  const name = heading || points[0] || ''
  return layout === 'picture'
    ? { name, heading: '', points: [], bullets, layout, picture, out: 0 }
    : { name, heading, points, bullets, layout, picture, out: count ? Math.min(out, count) : points.length }
}

// ---- The lesson file

const onOff = (on: boolean) => (on ? 'on' : 'off')

/** The lines of a lesson file for a slide, without its note. */
export const slideLines = (s: SlideStep): string[] => [
  s.heading ? `slide: ${s.heading}` : 'slide:',
  `# slide: layout=${s.layout} bullets=${onOff(s.bullets)} reveal=${onOff(s.reveal)}${s.picture ? ` picture=${s.picture}` : ''}`,
  ...s.points.map(p => `- ${p}`),
]

/** The step of a "slide:" line, before the lines under it are read. */
export const slideStart = (heading: string): SlideStep => ({ ...emptySlide(), heading: line(heading, HEADING_MAX) })

/** Takes a line under a "slide:" line; null when it is not one of a slide's own. */
export function readSlideLine(slide: SlideStep, text: string): SlideStep | null {
  if (/^-\s/.test(text)) return normalizeSlide({ ...slide, points: [...slide.points, text.slice(1)] })
  const m = /^#\s*slide:(.*)$/i.exec(text)
  if (!m) return null
  const o = Object.fromEntries([...m[1].matchAll(/(\w+)=(\S+)/g)].map(x => [x[1], x[2]]))
  return normalizeSlide({ ...slide, layout: o.layout, bullets: o.bullets !== 'off', reveal: o.reveal === 'on', picture: o.picture ?? null })
}

/** The pictures a lesson uses, each once. */
export const picturesIn = (steps: LessonStep[]): string[] => [...new Set(steps.flatMap(s => (s.kind === 'slide' && s.picture ? [s.picture] : [])))]
