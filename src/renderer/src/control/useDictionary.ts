import { useEffect, useMemo, useState } from 'react'
import { DictionaryIndex, type ArticleHead, type ArticleText, type DictionaryWork } from '../../../shared/dictionary'

export interface DictionaryView {
  status: 'loading' | 'missing' | 'error' | 'empty' | 'ready'
  head: ArticleHead | null
  also: ArticleHead[]
  asked: DictionaryWork
  article: ArticleText | null
  canGoBack: boolean
  find(groups: string[][]): string | null
  lookUp(groups: string[][]): void
  openKey(key: string): void
  follow(key: string): void
  back(): void
  choose(work: DictionaryWork): void
  retry(): void
  suggest(typed: string): { key: string; heading: string }[]
}

/** How many articles Back can return through. */
export const BACK_MAX = 20

interface Step {
  groups: string[][]
  /** The dictionary a link was in, which it stays in; null: the chosen one. */
  work: DictionaryWork | null
}

/** The Dictionary section's article, and the steps that led to it. */
export function useDictionary(chosen: DictionaryWork, onChosen: (work: DictionaryWork) => void): DictionaryView {
  const [loaded, setLoaded] = useState<DictionaryIndex | 'loading' | 'missing' | 'error'>('loading')
  const [steps, setSteps] = useState<Step[]>([])
  const [answer, setAnswer] = useState<{ id: string; article: ArticleText | null }>({ id: '', article: null })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    window.bible.control.getDictionaryRows().then(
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
  const found = useMemo(() => (index && step ? index.find(step.groups, asked) : null), [index, step, asked])
  const head = found?.head ?? null
  const id = head ? `${head.work}/${head.heading}` : ''

  useEffect(() => {
    if (!head) return
    let live = true
    setAnswer({ id: '', article: null })
    window.bible.control.getArticle(head.work, head.heading).then(
      article => live && setAnswer({ id, article }),
      () => live && setAnswer({ id, article: null }),
    )
    return () => {
      live = false
    }
    // The heading is read through the id, so a new object for the same article does not ask again.
  }, [id, attempt])

  const push = (next: Step) => {
    const to = index?.find(next.groups, next.work ?? chosen)?.head
    // A word with no article leaves the last one; the same article again is no step.
    if (!to || (to.work === head?.work && to.heading === head.heading)) return
    setSteps(s => [...s, next].slice(-(BACK_MAX + 1)))
  }

  const answered = answer.id === id
  let status: DictionaryView['status'] = 'ready'
  if (typeof loaded === 'string') status = loaded
  else if (!head) status = 'empty'
  else if (answered && !answer.article) status = 'error'

  return {
    status,
    head,
    also: found?.also ?? NONE,
    asked,
    article: answered ? answer.article : null,
    canGoBack: steps.length > 1,
    find: groups => index?.find(groups, chosen)?.head.heading ?? null,
    lookUp: groups => push({ groups, work: null }),
    openKey: key => push({ groups: [[key]], work: null }),
    follow: key => push({ groups: [[key]], work: head?.work ?? null }),
    back: () => setSteps(s => (s.length > 1 ? s.slice(0, -1) : s)),
    choose: work => {
      onChosen(work)
      setSteps(s => (step ? [...s.slice(0, -1), { ...step, work: null }] : s))
    },
    retry: () => setAttempt(n => n + 1),
    suggest: typed => index?.suggest(typed) ?? [],
  }
}

const NONE: ArticleHead[] = []
