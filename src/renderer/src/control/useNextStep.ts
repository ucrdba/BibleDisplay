import { useEffect, useState } from 'react'
import type { BibleIndex } from '../../../shared/types'
import type { LessonStep } from '../../../shared/lesson'
import { findMap } from '../../../shared/lessonCheck'
import type { MapEntry } from '../../../shared/maps'
import { parseReferences } from '../../../shared/parser'
import type { DisplayGroup } from '../../../shared/types'

export interface NextStep {
  /** Its verses, once they are loaded. */
  groups: DisplayGroup[]
  map: MapEntry | null
}

/** What the next step of the lesson will show. */
export function useNextStep(step: LessonStep | undefined, index: BibleIndex | null, maps: MapEntry[]): NextStep {
  const text = step?.kind === 'passage' ? step.text : null
  const [loaded, setLoaded] = useState<{ text: string; groups: DisplayGroup[] } | null>(null)
  useEffect(() => {
    if (text === null || !index) return
    const refs = parseReferences(text, index).groups
    if (refs.length === 0) return
    let wanted = true
    window.bible.control
      .loadGroups(refs)
      .then(groups => wanted && setLoaded({ text, groups }))
      // Its reference still shows.
      .catch(() => {})
    return () => {
      wanted = false
    }
  }, [text, index])
  return {
    // Never the verses of another step.
    groups: loaded && loaded.text === text ? loaded.groups : [],
    map: step?.kind === 'map' ? (findMap(step.name, maps) ?? null) : null,
  }
}
