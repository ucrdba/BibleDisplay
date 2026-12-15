import { useEffect, useRef, useState } from 'react'
import { chapterKey, type AudioSpeed, type ChapterAudio } from '../../../shared/audio'
import { elapsed, locate, trackLength } from '../../../shared/audioTrack'
import { nextChapter, type ChapterRef } from '../../../shared/chapters'
import { createAudioElement, type AudioLike } from './audioElement'

export type AudioStatus = 'unset' | 'none' | 'loading' | 'ready' | 'playing' | 'paused' | 'error'

export interface ChapterAudioOptions {
  /** The chapter to play; null when there is none (no verses selected in Selected verses view). */
  chapter: ChapterRef | null
  speed: AudioSpeed
  autoContinue: boolean
  /** Some audio is set up: an own-recordings folder or downloaded LibriVox chapters. */
  configured: boolean
  /** Changes when the folders, the downloaded chapters or the voice choice change, so the chapter's audio is asked for
   * again. Speed and auto-continue are not part of it: changing them must not restart the chapter. */
  libraryKey: string
  /** Auto-continue reached the end of the chapter: open this one. */
  onAdvance(next: ChapterRef): void
}

export interface ChapterAudioView {
  status: AudioStatus
  audio: ChapterAudio | null
  /** Seconds into the chapter. */
  position: number
  /** The chapter's length in seconds; 0 until known. */
  length: number
  toggle(): void
  seek(t: number): void
}

const TICK_MS = 50
/** A part counts as finished this close to its end. */
const END_SLACK = 0.02

/** Plays the chapter's parts in one <audio> element, as one stretch of time. */
export function useChapterAudio(o: ChapterAudioOptions): ChapterAudioView {
  const elRef = useRef<AudioLike | null>(null)
  if (!elRef.current) elRef.current = createAudioElement()
  const el = elRef.current

  const [audio, setAudio] = useState<ChapterAudio | null>(null)
  const [status, setStatus] = useState<AudioStatus>('loading')
  const [position, setPosition] = useState(0)
  const [lengths, setLengths] = useState<(number | undefined)[]>([])

  // What the clock and the element's events need, always current. index: the part playing; loadedIndex: the part
  // whose file is in the element; pendingTime: where to go in that file once it has loaded.
  const s = useRef({ audio, status, position, lengths, index: 0, loadedIndex: -1, pendingTime: 0, o })
  s.current.audio = audio
  s.current.status = status
  s.current.position = position
  s.current.lengths = lengths
  s.current.o = o

  /** The key of the chapter auto-continue moved to; it starts by itself. */
  const continueInto = useRef<string | null>(null)

  /** Pauses only a playing element: pausing an idle one does nothing, and jsdom reports it as not implemented. */
  const stop = () => {
    if (!el.paused) el.pause()
  }

  const loadPart = (index: number, fileTime: number) => {
    const a = s.current.audio!
    s.current.index = index
    s.current.pendingTime = fileTime
    if (s.current.loadedIndex === index) {
      el.currentTime = fileTime
      return
    }
    s.current.loadedIndex = index
    el.src = a.parts[index].url
    el.load()
  }

  const resume = () => {
    void el.play().catch(() => setStatus('error'))
  }

  const play = (t: number) => {
    const a = s.current.audio
    if (!a) return
    const { index, fileTime } = locate(a.parts, s.current.lengths, t)
    loadPart(index, fileTime)
    el.playbackRate = s.current.o.speed
    resume()
    setStatus('playing')
  }

  const finish = () => {
    stop()
    const { o: opts, audio: a } = s.current
    const next = opts.chapter ? nextChapter(opts.chapter) : null
    setPosition(0)
    setStatus('ready')
    if (a) loadPart(0, a.parts[0].start)
    if (opts.autoContinue && next) {
      continueInto.current = chapterKey(next)
      opts.onAdvance(next)
    }
  }

  /** The current part is done: on to the next part, or the chapter is over. */
  const partDone = () => {
    const a = s.current.audio
    if (!a) return
    const i = s.current.index
    if (i + 1 < a.parts.length) {
      loadPart(i + 1, a.parts[i + 1].start)
      resume()
    } else {
      finish()
    }
  }

  // Load the chapter's audio whenever the chapter or the library changes.
  const key = o.chapter ? chapterKey(o.chapter) : ''
  useEffect(() => {
    stop()
    const autoplay = continueInto.current !== null && continueInto.current === key
    continueInto.current = null
    setPosition(0)
    setAudio(null)
    s.current.audio = null
    s.current.loadedIndex = -1
    s.current.index = 0
    if (!o.chapter) {
      setStatus('none')
      return
    }
    if (!o.configured) {
      setStatus('unset')
      return
    }
    setStatus('loading')
    let live = true
    void window.bible.control.getChapterAudio(o.chapter).then(a => {
      if (!live) return
      s.current.audio = a
      s.current.lengths = []
      setAudio(a)
      setLengths([])
      if (!a) {
        setStatus('none')
        return
      }
      loadPart(0, a.parts[0].start)
      // A part with no end needs its file's length before the bar can show it.
      setStatus(a.parts.some(p => p.end === null) ? 'loading' : 'ready')
      if (autoplay) play(0)
    })
    return () => {
      live = false
    }
  }, [key, o.configured, o.libraryKey])

  // The element's events.
  useEffect(() => {
    const onMeta = () => {
      const i = s.current.loadedIndex
      if (i < 0) return
      const next = [...s.current.lengths]
      next[i] = el.duration
      s.current.lengths = next
      setLengths(next)
      el.currentTime = s.current.pendingTime
      if (s.current.status === 'loading') setStatus('ready')
    }
    const onError = () => {
      stop()
      setStatus('error')
    }
    const onEnded = () => {
      if (s.current.status === 'playing') partDone()
    }
    el.addEventListener('loadedmetadata', onMeta)
    el.addEventListener('error', onError)
    el.addEventListener('ended', onEnded)
    return () => {
      el.removeEventListener('loadedmetadata', onMeta)
      el.removeEventListener('error', onError)
      el.removeEventListener('ended', onEnded)
    }
  }, [el])

  // The clock: moves the bar along and notices the end of each part.
  useEffect(() => {
    if (status !== 'playing') return
    const id = setInterval(() => {
      const a = s.current.audio
      if (!a) return
      const i = s.current.index
      const end = a.parts[i].end ?? el.duration
      if (Number.isFinite(end) && el.currentTime >= end - END_SLACK) {
        partDone()
        return
      }
      setPosition(elapsed(a.parts, s.current.lengths, i, el.currentTime))
    }, TICK_MS)
    return () => clearInterval(id)
  }, [status])

  useEffect(() => {
    el.playbackRate = o.speed
    el.preservesPitch = true
  }, [o.speed])

  // Stop when the study window goes away.
  useEffect(() => () => stop(), [el])

  const length = audio ? trackLength(audio.parts, lengths) : 0

  return {
    status,
    audio,
    position,
    length,
    toggle: () => {
      const cur = s.current.status
      if (cur === 'playing') {
        stop()
        setStatus('paused')
      } else if (cur === 'paused') {
        resume()
        setStatus('playing')
      } else if (cur === 'ready') {
        play(s.current.position)
      }
    },
    seek: (t: number) => {
      const a = s.current.audio
      if (!a) return
      const target = Math.min(Math.max(0, t), trackLength(a.parts, s.current.lengths))
      setPosition(target)
      const { index, fileTime } = locate(a.parts, s.current.lengths, target)
      loadPart(index, fileTime)
      if (s.current.status === 'playing') resume()
    },
  }
}
