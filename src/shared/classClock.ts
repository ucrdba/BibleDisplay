const MINUTE = 60_000
/** The end time is kept from week to week, so the time left shows only around it. */
const SHOWN_BEFORE = 180
const SHOWN_AFTER = 60
/** The last minutes of class stand out. */
const NEARLY_OVER = 5

/** "HH:MM", as a time box gives it. */
export const isClassEnd = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)

export interface ClassTime {
  text: string
  /** The last minutes, or past the end. */
  soon: boolean
}

export const clockText = (now: Date) => now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

const at = (ends: string, now: Date, day: number) => {
  const [h, m] = ends.split(':').map(Number)
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, h, m)
}

/** What to say of the time left until class ends. Worked out from the time each time, never counted down. */
export function classTime(ends: string, now: Date): ClassTime {
  // Yesterday's and tomorrow's too: a class can end after midnight.
  for (const day of [0, -1, 1]) {
    const left = at(ends, now, day).getTime() - now.getTime()
    if (left > SHOWN_BEFORE * MINUTE || left <= -(SHOWN_AFTER + 1) * MINUTE) continue
    if (left > 0) {
      const n = Math.ceil(left / MINUTE)
      return { text: `${n} ${n === 1 ? 'minute' : 'minutes'} left`, soon: n <= NEARLY_OVER }
    }
    const over = Math.floor(-left / MINUTE)
    return { text: over === 0 ? 'Class is over' : `${over} ${over === 1 ? 'minute' : 'minutes'} over`, soon: true }
  }
  return { text: `Class ends ${clockText(at(ends, now, 0))}`, soon: false }
}
