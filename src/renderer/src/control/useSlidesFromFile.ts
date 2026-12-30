import { useRef, useState } from 'react'
import { IMPORT_LIMIT } from '../../../shared/importList'
import type { LessonStep } from '../../../shared/lesson'
import { emptySlide } from '../../../shared/slides'
import type { Presentation } from '../../../shared/types'
import type { PdfPages } from './pdfPages'
import { preparePicture } from './slidePictures'

/** What Add slides from a file… offers. */
export const SLIDE_FILES = '.pdf,.pptx,.ppt,.ppsx,.png,.jpg,.jpeg,.webp'
export const PICTURE_FILES = '.png,.jpg,.jpeg,.webp'
const MB = 1024 * 1024
const PICTURE_MAX_MB = 100
const PDF_MAX_MB = 300

const isPdf = (f: File) => /\.pdf$/i.test(f.name)
const isPowerPoint = (f: File) => /\.(?:pptx?|ppsx)$/i.test(f.name)
const baseName = (name: string) => name.replace(/\.[^.]+$/, '')
const bytesOf = async (f: File) => new Uint8Array(await f.arrayBuffer())
const tooLarge = (f: File, max: number) => (f.size > max * MB ? `"${f.name}" is too large (over ${max} MB).` : null)

/** Slide2 before Slide10. */
export const inOrder = (files: File[]) => [...files].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))

/** Puts a chosen, pasted or dropped picture in the store; its name there, or why not. */
export async function keepPicture(file: File, addPicture: (bytes: Uint8Array) => Promise<string | null>): Promise<{ picture: string } | { error: string }> {
  const large = tooLarge(file, PICTURE_MAX_MB)
  if (large) return { error: large }
  try {
    const picture = await addPicture(await preparePicture(await bytesOf(file)))
    if (picture) return { picture }
  } catch {
    // Said below.
  }
  return { error: `"${file.name}" could not be read as a picture.` }
}

export interface SlidesFromFile {
  /** What is being done ("Adding page 4 of 20…"), or null. */
  progress: string | null
  error: string | null
  add(files: File[]): Promise<void>
  cancel(): void
}

interface Deps {
  addPicture(bytes: Uint8Array): Promise<string | null>
  openPresentation(bytes: Uint8Array, name: string): Promise<Presentation>
  /** How many more steps the lesson can have. */
  room(): number
  addAll(steps: LessonStep[]): void
  openPdf?(data: Uint8Array): Promise<PdfPages>
}

/** Add slides from a file: every page or picture becomes a step. All are added together at the end, or none. */
export function useSlidesFromFile({ addPicture, openPresentation, room, addAll, openPdf = async d => (await import('./pdfPages')).openPdf(d) }: Deps): SlidesFromFile {
  const [progress, setProgress] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Counts the runs, so a canceled one adds nothing. */
  const run = useRef(0)

  const add = async (chosen: File[]) => {
    if (chosen.length === 0) return
    const mine = ++run.current
    const stopped = () => run.current !== mine
    setError(null)
    if (chosen.length > 1 && chosen.some(f => isPdf(f) || isPowerPoint(f))) return setError('Choose one PDF or PowerPoint file, or pictures only.')
    const files = inOrder(chosen)
    let pdf: PdfPages | null = null
    /** Of a PowerPoint file: each page's own number and notes. */
    let slides: { number: number; note: string }[] = []
    try {
      if (isPdf(files[0]) || isPowerPoint(files[0])) {
        const large = tooLarge(files[0], PDF_MAX_MB)
        if (large) return setError(large)
        setProgress(isPdf(files[0]) ? 'Opening the PDF…' : 'Opening in PowerPoint…')
        let data: Uint8Array = await bytesOf(files[0])
        if (isPowerPoint(files[0])) {
          const made = await openPresentation(data, files[0].name)
          if (stopped()) return
          if (made.kind === 'error') return setError(made.message)
          data = made.pdf
          slides = made.slides
        }
        pdf = await openPdf(data)
        if (slides.length !== pdf.count) slides = []
      }
      const count = pdf?.count ?? files.length
      const left = room()
      if (count > left) {
        return setError(`That is ${count} slides, but only ${left} more will fit: a lesson can have ${IMPORT_LIMIT} steps. Nothing was added.`)
      }
      const steps: LessonStep[] = []
      for (let n = 1; n <= count && !stopped(); n++) {
        setProgress(`Adding ${pdf ? 'page' : 'picture'} ${n} of ${count}…`)
        let picture: string
        if (pdf) {
          const kept = await addPicture(await pdf.page(n))
          if (!kept) throw new Error('The page was not kept')
          picture = kept
        } else {
          const kept = await keepPicture(files[n - 1], addPicture)
          if ('error' in kept) {
            if (!stopped()) setError(`${kept.error} Nothing was added.`)
            return
          }
          picture = kept.picture
        }
        steps.push({ ...emptySlide(), heading: pdf ? `${baseName(files[0].name)} – ${slides[n - 1]?.number ?? n}` : baseName(files[n - 1].name), layout: 'picture', picture, note: slides[n - 1]?.note ?? '' })
      }
      if (!stopped()) addAll(steps)
    } catch (e) {
      if (!stopped()) setError((e as Error).name === 'PdfProblem' ? (e as Error).message : 'A page could not be read. Nothing was added.')
    } finally {
      pdf?.close()
      if (!stopped()) setProgress(null)
    }
  }

  return {
    progress,
    error,
    add,
    cancel: () => {
      run.current++
      setProgress(null)
    },
  }
}
