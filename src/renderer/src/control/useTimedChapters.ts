import { useEffect, useState } from 'react'
import { chapterKey } from '../../../shared/audio'
import type { ChapterRef } from '../../../shared/chapters'

/** Which of these chapters have a recording with verse times, so that a verse in them can be played. */
export function useTimedChapters(chapters: ChapterRef[], libraryKey: string): ReadonlySet<string> {
  const [timed, setTimed] = useState<ReadonlySet<string>>(new Set())
  useEffect(() => {
    let live = true
    setTimed(new Set())
    void Promise.all(
      chapters.map(c =>
        window.bible.control.getChapterAudio(c).then(
          a => (a?.verseStarts ? chapterKey(c) : null),
          () => null,
        ),
      ),
    ).then(keys => live && setTimed(new Set(keys.filter(k => k !== null))))
    return () => {
      live = false
    }
  }, [chapters.map(chapterKey).join(' '), libraryKey])
  return timed
}
