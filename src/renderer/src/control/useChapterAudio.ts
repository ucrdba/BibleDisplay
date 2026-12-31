import { useEffect, useRef, useState } from 'react'
import { chapterKey, type AudioSpeed, type ChapterAudio } from '../../../shared/audio'
import { elapsed, locate, trackLength } from '../../../shared/audioTrack'
import { nextChapter, type ChapterRef } from '../../../shared/chapters'
import { playFromTime } from '../../../shared/verseStarts'
import { createAudioElement, type AudioLike } from './audioElement'

export type AudioStatus = 'unset' | 'none' | 'loading' | 'ready' | 'playing' | 'paused' | 'error'

/** A stretch of the chapter to play instead of all of it. */
export interface Clip {
  /** Another key is another stretch. */
  key: string
  from: number
  to: number
  /** All of the chapter after all: needs no verse times. */
  whole: boolean
}

/** Why a clip cannot be played: no recording, no verse times to find it by, or a recording that fails. */
export type ClipProblem = 'none' | 'untimed' | 'error'

/** What to start by itself once it is open: a clip's key, or a chapter's when there are no clips. */
export interface StartAt {
  key: string
  /** Wait a moment first, between two passages. */
  gap?: boolean
  /** Start at this verse of the clip. */
  verse?: number
}

export interface ChapterAudioOptions {
  /** The chapter to play; null when there is none (no verses selected in Selected verses view). */
  chapter: ChapterRef | null
  /** Play only these verses of it. Left out, the whole chapter plays, and auto-continue applies. */
  clip?: Clip | null
  /** The clip has been read, or cannot be played (`running`: it was being played, or about to be). The owner opens the
   * clip it gives back, which then starts by itself; null when that was the last. */
  onClipDone?(problem: ClipProblem | null, running: boolean): StartAt | null
  /** Something that was to start by itself could be opened, and starts now. */
  onStart?(into: StartAt): void
  speed: AudioSpeed
  /** Percent; 0 while muted. */
  volume: number
  autoContinue: boolean
  /** Some audio is set up: an own-recordings folder or downloaded LibriVox chapters. */
  configured: boolean
  /** Changes when the folders, the downloaded chapters or the voice choice change, so the chapter's audio is asked for
   * again. Speed, volume and auto-continue are not part of it: changing them must not restart the chapter. */
  libraryKey: string
  /** Auto-continue reached the end of the chapter: open this one. */
  onAdvance(next: ChapterRef): void
}

export interface ChapterAudioView {
  status: AudioStatus
  audio: ChapterAudio | null
  /** Seconds into the chapter. */
  position: number
  /** Where the stretch being played starts, in seconds into the chapter: 0 unless there is a clip. */
  from: number
  /** The length in seconds of the chapter or the clip; 0 until known. */
  length: number
  toggle(): void
  seek(t: number): void
  /** Plays from `t` seconds into the chapter (just before a verse's start). */
  playFrom(t: number): void
  /** Starts this clip when it opens, which the owner does next. */
  startWhenOpen(start: StartAt): void
  /** Saves (or, with null, removes) the user's start for a verse of this chapter's audio, and takes up the result.
   * Gives back the chapter's starts as they now are; null when nothing was saved or another chapter has been opened. */
  fixVerse(verse: number, seconds: number | null): Promise<number[] | null>
}

/** The same stretches of the same files. The voice's wording may differ (recordings renamed): that alone keeps playing. */
const sameAudio = (a: ChapterAudio, b: ChapterAudio) =>
  a.source === b.source &&
  a.parts.length === b.parts.length &&
  a.parts.every((p, i) => p.url === b.parts[i].url && p.start === b.parts[i].start && p.end === b.parts[i].end)

const TICK_MS = 50
/** A part counts as finished this close to its end. */
const END_SLACK = 0.02
/** The pause between two selected passages. */
const GAP_MS = 1000

/** Where the clip (or the whole chapter) starts and ends, in seconds into the chapter. */
function rangeOf(a: ChapterAudio | null, clip: Clip | null | undefined, lengths: (number | undefined)[]) {
  const length = a ? trackLength(a.parts, lengths) : 0
  const starts = a?.verseStarts
  if (!clip || clip.whole || !starts) return { from: 0, to: length, inside: false }
  // It ends where the next verse would be played from, so none of that verse is heard.
  const inside = clip.to < starts.length
  return { from: playFromTime(starts, Math.min(clip.from, starts.length)), to: inside ? playFromTime(starts, clip.to + 1) : length, inside }
}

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
  // load: counts loads, so a play() that fails after the element moved on to another file is not taken as an error.
  const s = useRef({ audio, status, position, lengths, index: 0, loadedIndex: -1, pendingTime: 0, load: 0, o })
  s.current.audio = audio
  s.current.status = status
  s.current.position = position
  s.current.lengths = lengths
  s.current.o = o

  /** The clip, or the chapter auto-continue moved to, that starts by itself once open. */
  const startInto = useRef<StartAt | null>(null)
  /** The same, open but waiting for its file's length, without which its place in the file is not known. */
  const whenLoaded = useRef<StartAt | null>(null)
  /** Between two passages: counts as playing, but nothing sounds. */
  const holding = useRef(false)
  const gapTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  /** The chapter and set-up the element holds audio for, so a library change alone can keep it playing. */
  const loadedFor = useRef('')

  /** Pauses only a playing element: pausing an idle one does nothing, and jsdom reports it as not implemented. */
  const stop = () => {
    endGap()
    if (!el.paused) el.pause()
  }

  const endGap = () => {
    clearTimeout(gapTimer.current)
    holding.current = false
  }

  const range = () => rangeOf(s.current.audio, s.current.o.clip, s.current.lengths)

  /** Moves to a time in the chapter without starting. */
  const goTo = (t: number) => {
    const a = s.current.audio
    if (!a) return
    setPosition(t)
    const { index, fileTime } = locate(a.parts, s.current.lengths, t)
    loadPart(index, fileTime)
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
    s.current.load++
    el.src = a.parts[index].url
    el.load()
    // Loading resets the rate to the default rate.
    applySpeed()
  }

  const applySpeed = () => {
    el.defaultPlaybackRate = s.current.o.speed
    el.playbackRate = s.current.o.speed
  }

  const resume = () => {
    const load = s.current.load
    void el.play().catch((e: unknown) => {
      // A pause or a new file interrupts a pending play(); that is not a fault in the file.
      if ((e as { name?: string } | null)?.name === 'AbortError' || load !== s.current.load) return
      fail('error', true)
    })
  }

  /** The clip (or the chapter) cannot be played. With clips, the owner may have another to go on to. */
  const fail = (problem: ClipProblem, running: boolean) => {
    stop()
    startInto.current = null
    whenLoaded.current = null
    setStatus(problem === 'error' ? 'error' : 'none')
    if (s.current.o.clip) startInto.current = s.current.o.onClipDone?.(problem, running) ?? null
  }

  const play = (t: number) => {
    const a = s.current.audio
    if (!a) return
    endGap()
    const { index, fileTime } = locate(a.parts, s.current.lengths, t)
    loadPart(index, fileTime)
    applySpeed()
    resume()
    setStatus('playing')
  }

  const start = (into: StartAt) => {
    const a = s.current.audio!
    s.current.o.onStart?.(into)
    // A clip's place in a file played to its end is not known until the file has loaded.
    if (s.current.o.clip && a.parts[0].end === null && s.current.lengths[0] === undefined) {
      whenLoaded.current = into
      loadPart(0, a.parts[0].start)
      setStatus('loading')
      return
    }
    const t = into.verse !== undefined && a.verseStarts ? playFromTime(a.verseStarts, into.verse) : range().from
    if (!into.gap) {
      setPosition(t)
      play(t)
      return
    }
    stop()
    goTo(t)
    setStatus('playing')
    holding.current = true
    gapTimer.current = setTimeout(() => {
      holding.current = false
      applySpeed()
      resume()
    }, GAP_MS)
  }

  const finish = () => {
    stop()
    const { o: opts, audio: a } = s.current
    if (opts.clip) {
      const into = opts.onClipDone?.(null, true) ?? null
      if (into) {
        // The next one opens with the coming render.
        startInto.current = into
        holding.current = true
        return
      }
      goTo(range().from)
      setStatus('ready')
      return
    }
    const next = opts.chapter ? nextChapter(opts.chapter) : null
    setPosition(0)
    setStatus('ready')
    if (a) loadPart(0, a.parts[0].start)
    if (opts.autoContinue && next) {
      startInto.current = { key: chapterKey(next) }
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
  const clipKey = o.clip?.key ?? ''
  useEffect(() => {
    const auto = startInto.current !== null && startInto.current.key === (clipKey || key) ? startInto.current : null
    const forKey = `${o.configured} ${key}`
    // Only the library changed and this chapter's audio is in hand: keep playing if the audio is the same.
    const keep = loadedFor.current === forKey && s.current.audio !== null && s.current.status !== 'error' && s.current.status !== 'none'
    loadedFor.current = forKey
    // A library change alone leaves a pending auto-continue for the chapter it is going to.
    if (!keep) startInto.current = null
    const reset = () => {
      stop()
      whenLoaded.current = null
      s.current.load++
      setPosition(0)
      setAudio(null)
      s.current.audio = null
      s.current.loadedIndex = -1
      s.current.index = 0
    }
    if (!keep) reset()
    if (!o.chapter) {
      setStatus('none')
      return
    }
    if (!o.configured) {
      setStatus('unset')
      return
    }
    if (!keep) setStatus('loading')
    let live = true
    void window.bible.control
      .getChapterAudio(o.chapter)
      .then(a => {
        if (!live) return
        const cur = s.current.audio
        const clip = s.current.o.clip
        const untimed = !!clip && !clip.whole && !a?.verseStarts
        // Another clip of the chapter may have been asked for while this was loading.
        const asked = startInto.current
        const into = asked && asked.key === (clip?.key ?? key) ? asked : auto
        if (keep && a && cur && sameAudio(a, cur) && !untimed) {
          s.current.audio = a
          setAudio(a)
          return
        }
        if (keep) reset()
        s.current.audio = a
        s.current.lengths = []
        setAudio(a)
        setLengths([])
        if (!a || untimed) {
          fail(a ? 'untimed' : 'none', into !== null)
          return
        }
        goTo(range().from)
        // A part with no end needs its file's length before the bar can show it.
        setStatus(a.parts.some(p => p.end === null) ? 'loading' : 'ready')
        // The selection may have changed while this was loading.
        if (into && into.key === (clip?.key ?? key)) {
          startInto.current = null
          start(into)
        }
      })
      .catch(() => {
        if (!live) return
        // On a library change the element may still be playing; the player cannot pause it once in 'error'.
        fail('error', auto !== null || startInto.current !== null || s.current.status === 'playing')
      })
    return () => {
      live = false
    }
  }, [key, o.configured, o.libraryKey])

  // Another stretch of the chapter already open. (For another chapter the audio is not here yet: see above.)
  useEffect(() => {
    const a = s.current.audio
    const now = s.current.status
    const clip = s.current.o.clip
    const into = startInto.current
    // A clip asked for in a chapter already known not to play: on to the next.
    if (clip && into?.key === clip.key && (now === 'error' || (now === 'none' && !a))) {
      fail(now, true)
      return
    }
    if (!a || now === 'error') return
    startInto.current = null
    whenLoaded.current = null
    if (clip && !clip.whole && !a.verseStarts) {
      fail('untimed', into?.key === clip.key)
      return
    }
    if (into && into.key === (clip?.key ?? key)) {
      start(into)
      return
    }
    // The verse being read is still in it: carry on.
    const r = range()
    const at = s.current.position
    if ((now === 'playing' || now === 'paused') && !holding.current && (!clip || (at >= r.from - END_SLACK && at <= r.to))) return
    stop()
    goTo(r.from)
    setStatus(a.parts[0].end === null && s.current.lengths[0] === undefined ? 'loading' : 'ready')
  }, [clipKey])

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
      if (s.current.status !== 'loading') return
      const into = whenLoaded.current
      whenLoaded.current = null
      if (into) {
        start(into)
        return
      }
      if (s.current.o.clip) goTo(range().from)
      setStatus('ready')
    }
    const onError = () => fail('error', s.current.status === 'playing' || whenLoaded.current !== null)
    const onEnded = () => {
      if (s.current.status === 'playing' && !holding.current) partDone()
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
      if (!a || holding.current) return
      const i = s.current.index
      const now = elapsed(a.parts, s.current.lengths, i, el.currentTime)
      const r = range()
      if (r.inside && now >= r.to - END_SLACK) {
        finish()
        return
      }
      const end = a.parts[i].end ?? el.duration
      if (Number.isFinite(end) && el.currentTime >= end - END_SLACK) {
        partDone()
        return
      }
      setPosition(now)
    }, TICK_MS)
    return () => clearInterval(id)
  }, [status])

  useEffect(() => {
    applySpeed()
    el.preservesPitch = true
  }, [o.speed])

  useEffect(() => {
    el.volume = o.volume / 100
  }, [o.volume])

  // Stop when the study window goes away.
  useEffect(() => () => stop(), [el])

  const { from, to } = rangeOf(audio, o.clip, lengths)

  return {
    status,
    audio,
    position,
    from,
    length: Math.max(0, to - from),
    toggle: () => {
      // Opening what auto-continue or the end of a passage asked for is the only thing that may start by itself.
      startInto.current = null
      whenLoaded.current = null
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
      const r = range()
      goTo(Math.min(Math.max(r.from, t), r.to))
      if (s.current.status === 'playing') {
        endGap()
        resume()
      }
    },
    playFrom: (t: number) => {
      const a = s.current.audio
      const cur = s.current.status
      if (!a || (cur !== 'ready' && cur !== 'playing' && cur !== 'paused')) return
      startInto.current = null
      const r = range()
      const target = Math.min(Math.max(r.from, t), r.to)
      setPosition(target)
      play(target)
    },
    startWhenOpen: (into: StartAt) => {
      startInto.current = into
    },
    fixVerse: async (verse: number, seconds: number | null) => {
      const a = s.current.audio
      const chapter = s.current.o.chapter
      if (!a?.fixKey || !chapter) return null
      await window.bible.control.setVerseFix(a.fixKey, verse, seconds)
      const fresh = await window.bible.control.getChapterAudio(chapter)
      const now = s.current.audio
      // Still the same chapter and recording: take up the corrected starts and keep playing.
      if (fresh && now && sameAudio(fresh, now)) {
        s.current.audio = fresh
        setAudio(fresh)
        return fresh.verseStarts
      }
      return null
    },
  }
}
