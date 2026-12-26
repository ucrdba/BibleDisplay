import { useEffect, useRef, useState } from 'react'
import { chapterKey } from '../../../shared/audio'
import type { VerseRef } from '../../../shared/pickerSelection'
import { hasVerse, type Piece } from '../../../shared/playlist'
import type { ClipProblem, StartAt } from './useChapterAudio'

const WHY: Record<ClipProblem, string> = {
  none: 'no recording',
  untimed: 'no verse times',
  error: "can't play the recording",
}

export interface PlaylistOptions {
  /** The selected passages; null in Chapter view. */
  pieces: Piece[] | null
  /** Changes with the recordings: what could not be played may be playable now. */
  libraryKey: string
  /** The verse being read as of the last render, or null. A changed selection that still has it keeps playing. */
  reading: { current: VerseRef | null }
  notify(message: string): void
}

/** Which of the selected passages is played, and which comes next. Passages that cannot be played are skipped. */
export function usePlaylist(o: PlaylistOptions) {
  const [at, setAt] = useState<string | null>(null)
  /** Chapters found not to be playable, and why. */
  const [bad, setBad] = useState<Partial<Record<string, ClipProblem>>>({})
  const list = o.pieces ?? []
  const problemOf = (p: Piece, known = bad) => {
    const why = known[chapterKey(p.chapter)]
    return why === 'untimed' && p.whole ? undefined : why
  }
  const reading = o.reading.current
  const current =
    list.find(p => p.key === at) ??
    (reading && list.find(p => hasVerse(p, reading))) ??
    list.find(p => !problemOf(p)) ??
    list[0] ??
    null

  /** Passages skipped since something last played, for the notice. */
  const skipped = useRef<string[]>([])
  const tell = (pieces: Piece[], known = bad) => {
    for (const p of pieces) {
      const text = `${p.label} (${WHY[problemOf(p, known)!]})`
      if (!skipped.current.includes(text)) skipped.current.push(text)
    }
    if (pieces.length > 0) o.notify(`Skipped ${skipped.current.join(', ')}`)
  }

  const off = o.pieces === null
  useEffect(() => setBad({}), [off, o.libraryKey])

  return {
    current,
    /** While the audio is on, holds on to the passage it is in, however the list changes around it. */
    hold: (active: boolean) =>
      setAt(was => (active && current ? current.key : list.some(p => p.key === was) ? was : null)),
    /** Play was pressed at the start: names the passages before this one that cannot be played. */
    starting: () => {
      skipped.current = []
      if (current) tell(list.slice(0, list.indexOf(current)).filter(p => problemOf(p)))
    },
    /** The passage to play from for a verse the user picked, or null when it cannot be played. */
    pieceFor: (v: VerseRef): Piece | null =>
      current && hasVerse(current, v) ? current : (list.find(p => hasVerse(p, v) && !bad[chapterKey(p.chapter)]) ?? null),
    goTo: (p: Piece) => {
      skipped.current = []
      setAt(p.key)
    },
    /** The player is done with the current passage, or cannot play it. Gives back what to play next, null at the end. */
    onDone: (problem: ClipProblem | null, running: boolean): StartAt | null => {
      if (!current) return null
      const known = problem ? { ...bad, [chapterKey(current.chapter)]: problem } : bad
      if (problem) setBad(known)
      o.reading.current = null
      if (!running) {
        setAt(null)
        return null
      }
      if (!problem) skipped.current = []
      const i = list.indexOf(current)
      const rest = list.slice(i + 1)
      const next = rest.find(p => !problemOf(p, known))
      const passed = next ? rest.slice(0, rest.indexOf(next)) : rest
      tell((problem ? [current, ...passed] : passed).filter(p => problemOf(p, known)), known)
      setAt(next?.key ?? null)
      return next ? { key: next.key, gap: next.passage !== current.passage } : null
    },
  }
}
