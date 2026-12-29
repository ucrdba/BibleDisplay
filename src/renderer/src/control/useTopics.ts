import { useEffect, useMemo, useRef, useState } from 'react'
import { DictionaryIndex, dictionaryKey } from '../../../shared/dictionary'
import type { VerseRef } from '../../../shared/pickerSelection'
import type { TopicHead, TopicPoint, TopicWork, VerseTopic } from '../../../shared/topics'

/** How many subjects Back can return through. */
export const TOPICS_BACK = 20

interface Step {
  /** Different each time a subject is opened, so opening it again starts it fresh. */
  id: number
  key: string
  /** The book a link was in, or the one picked for a verse; null: the chosen one. */
  work: TopicWork | null
  /** The point that cites the verse it was opened from. */
  point: number | null
}

export interface TopicsView {
  status: 'loading' | 'missing' | 'error' | 'empty' | 'ready'
  head: TopicHead | null
  asked: TopicWork
  /** Null while they load. */
  points: TopicPoint[] | null
  /** Changes whenever a subject is opened. */
  visit: number
  /** The point to mark and show, or null. */
  mark: number | null
  canGoBack: boolean
  openKey(key: string): void
  /** A link to another subject, which stays in its book. */
  follow(key: string): void
  openCited(topic: VerseTopic): void
  back(): void
  choose(work: TopicWork): void
  retry(): void
  suggest(typed: string): { key: string; heading: string }[]
}

/** The Topics section's subject, and the steps that led to it. */
export function useTopics(chosen: TopicWork, onChosen: (work: TopicWork) => void): TopicsView {
  const [loaded, setLoaded] = useState<DictionaryIndex<TopicWork> | 'loading' | 'missing' | 'error'>('loading')
  const [steps, setSteps] = useState<Step[]>([])
  const [answer, setAnswer] = useState<{ id: string; points: TopicPoint[] | null }>({ id: '', points: null })
  const [attempt, setAttempt] = useState(0)
  const lastId = useRef(0)

  useEffect(() => {
    let live = true
    window.bible.control.getTopicRows().then(
      rows => live && setLoaded(rows ? new DictionaryIndex(rows) : 'missing'),
      () => live && setLoaded('error'),
    )
    return () => {
      live = false
    }
  }, [attempt])

  const index = typeof loaded === 'string' ? null : loaded
  const step = steps.at(-1)
  const asked = step?.work ?? chosen
  const head = useMemo(() => (index && step ? (index.find([[step.key]], asked)?.head ?? null) : null), [index, step, asked])
  const id = head ? `${head.work}/${head.heading}` : ''

  useEffect(() => {
    if (!head) return
    let live = true
    setAnswer({ id: '', points: null })
    window.bible.control.getTopic(head.work, head.heading).then(
      points => live && setAnswer({ id, points }),
      () => live && setAnswer({ id, points: null }),
    )
    return () => {
      live = false
    }
    // The heading is read through the id, so a new object for the same subject does not ask again.
  }, [id, attempt])

  const open = (key: string, work: TopicWork | null, point: number | null) => {
    const to = index?.find([[key]], work ?? chosen)?.head
    if (!to) return
    const next = { id: ++lastId.current, key, work, point }
    // The same subject again is no step for Back, but its marked point may be another.
    const same = to.work === head?.work && to.heading === head.heading
    setSteps(s => [...(same ? s.slice(0, -1) : s), next].slice(-(TOPICS_BACK + 1)))
  }

  const answered = answer.id === id
  let status: TopicsView['status'] = 'ready'
  if (typeof loaded === 'string') status = loaded
  else if (!head) status = 'empty'
  else if (answered && !answer.points) status = 'error'

  return {
    status,
    head,
    asked,
    points: answered ? answer.points : null,
    visit: step?.id ?? 0,
    // Only in the book it was opened in.
    mark: step && head?.work === step.work ? step.point : null,
    canGoBack: steps.length > 1,
    openKey: key => open(key, null, null),
    follow: key => open(key, head?.work ?? null, null),
    openCited: t => open(dictionaryKey(t.heading), t.work, t.point),
    back: () => setSteps(s => (s.length > 1 ? s.slice(0, -1) : s)),
    choose: work => {
      onChosen(work)
      setSteps(s => (step ? [...s.slice(0, -1), { ...step, work: null, point: null }] : s))
    },
    retry: () => setAttempt(n => n + 1),
    suggest: typed => index?.suggest(typed) ?? [],
  }
}

export interface VerseTopicsView {
  status: 'none' | 'loading' | 'ready' | 'missing' | 'error'
  topics: VerseTopic[]
  retry(): void
}

const NONE: VerseTopic[] = []

/** The subjects that cite the chosen verse. A late answer for an earlier verse is ignored. */
export function useVerseTopics(verse: VerseRef | null): VerseTopicsView {
  const [state, setState] = useState<{ key: string; status: VerseTopicsView['status']; topics: VerseTopic[] }>({ key: '', status: 'none', topics: NONE })
  const [attempt, setAttempt] = useState(0)
  const key = verse ? `${verse.bookId}.${verse.chapter}.${verse.verse}` : ''

  useEffect(() => {
    if (!verse) return
    let live = true
    setState({ key, status: 'loading', topics: NONE })
    window.bible.control.getVerseTopics(verse).then(
      topics => live && setState(topics ? { key, status: 'ready', topics } : { key, status: 'missing', topics: NONE }),
      () => live && setState({ key, status: 'error', topics: NONE }),
    )
    return () => {
      live = false
    }
    // The verse is read through its key, so a new object for the same verse does not ask again.
  }, [key, attempt])

  const current = !verse ? { status: 'none' as const, topics: NONE } : state.key === key ? state : { status: 'loading' as const, topics: NONE }
  return { status: current.status, topics: current.topics, retry: () => setAttempt(n => n + 1) }
}
