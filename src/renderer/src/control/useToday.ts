import { useEffect, useState } from 'react'
import { localDate } from '../../../shared/readingPlan'

/** Today's date, also after midnight without a restart. */
export function useToday(): string {
  const [today, setToday] = useState(() => localDate(new Date()))
  useEffect(() => {
    const timer = setInterval(() => setToday(localDate(new Date())), 30_000)
    return () => clearInterval(timer)
  }, [])
  return today
}
