import { useEffect, useState } from 'react'
import { localDate, moveUnread, tick, type ReadingPlan } from '../../../shared/readingPlan'

export interface PlanControl {
  /** undefined while it is being fetched. */
  plan: ReadingPlan | null | undefined
  today: string
  /** The last change is not in the database. */
  failed: boolean
  start(plan: ReadingPlan): void
  tick(date: string, read: boolean): void
  moveUnread(): void
  /** Takes the move back; null once something else has changed. */
  undoMove: (() => void) | null
}

/** Today's date, also after midnight without a restart. */
function useToday(): string {
  const [today, setToday] = useState(() => localDate(new Date()))
  useEffect(() => {
    const timer = setInterval(() => setToday(localDate(new Date())), 30_000)
    return () => clearInterval(timer)
  }, [])
  return today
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
    undoMove: before && (() => keep(before)),
  }
}
