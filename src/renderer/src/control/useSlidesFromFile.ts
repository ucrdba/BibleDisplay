import { useRef, useState } from 'react'
import { IMPORT_LIMIT } from '../../../shared/importList'
import type { LessonStep } from '../../../shared/lesson'
import { emptySlide } from '../../../shared/slides'
import type { PdfPages } from './pdfPages'
import { preparePicture } from './slidePictures'

/** What Add slides from a file… offers. */
export const SLIDE_FILES = '.pdf,.png,.jpg,.jpeg,.webp'
export const PICTURE_FILES = '.png,.jpg,.jpeg,.webp'
const MB = 1024 * 1024
const PICTURE_MAX_MB = 100
const PDF_MAX_MB = 300

const isPdf = (f: File) => /\.pdf$/i.test(f.name)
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
  /** How many more steps the lesson can have. */
  room(): number
  addAll(steps: LessonStep[]): void
  openPdf?(data: Uint8Array): Promise<PdfPages>
}

/** Add slides from a file: every page or picture becomes a step. All are added together at the end, or none. */
export function useSlidesFromFile({ addPicture, room, addAll, openPdf = async d => (await import('./pdfPages')).openPdf(d) }: Deps): SlidesFromFile {
  const [progress, setProgress] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Counts the runs, so a canceled one adds nothing. */
  const run = useRef(0)

  const add = async (chosen: File[]) => {
    if (chosen.length === 0) return
    const mine = ++run.current
    const stopped = () => run.current !== mine
    setError(null)
    if (chosen.some(isPdf) && chosen.length > 1) return setError('Choose one PDF, or pictures only.')
    const files = inOrder(chosen)
    let pdf: PdfPages | null = null
    try {
      if (isPdf(files[0])) {
        const large = tooLarge(files[0], PDF_MAX_MB)
        if (large) return setError(large)
        setProgress('Opening the PDF…')
        pdf = await openPdf(await bytesOf(files[0]))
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
        steps.push({ ...emptySlide(), heading: pdf ? `${baseName(files[0].name)} – ${n}` : baseName(files[n - 1].name), layout: 'picture', picture })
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
