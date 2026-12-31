import { useEffect, useState } from 'react'
import { moveUnread, tick, type ReadingPlan } from '../../../shared/readingPlan'
import { useToday } from './useToday'

export interface PlanControl {
  /** undefined while it is being fetched. */
  plan: ReadingPlan | null | undefined
  today: string
  /** The last change is not in the database. */
  failed: boolean
  start(plan: ReadingPlan): void
  tick(date: string, read: boolean): void
  moveUnread(): void
  /** Puts a changed plan in place of this one; undoMove takes it back. */
  change(plan: ReadingPlan): void
  /** Takes the move back; null once something else has changed. */
  undoMove: (() => void) | null
}

/** The reading plan being followed. Every change is kept at once. */
export function usePlan(): PlanControl {
  const today = useToday()
  const [plan, setPlan] = useState<ReadingPlan | null>()
  const [before, setBefore] = useState<ReadingPlan | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    window.bible.control.getPlan().then(
      p => live && setPlan(p),
      () => live && setPlan(null),
    )
    return () => {
      live = false
    }
  }, [])

  const keep = (next: ReadingPlan, undo: ReadingPlan | null = null) => {
    setPlan(next)
    setBefore(undo)
    window.bible.control.setPlan(next).then(
      () => setFailed(false),
      () => setFailed(true),
    )
  }
  return {
    plan,
    today,
    failed,
    start: keep,
    tick: (date, read) => plan && keep(tick(plan, date, read)),
    moveUnread: () => plan && keep(moveUnread(plan, today), plan),
    change: next => plan && keep(next, plan),
    undoMove: before && (() => keep(before)),
  }
}
