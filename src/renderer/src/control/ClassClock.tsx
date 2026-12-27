import { useEffect, useRef, useState } from 'react'
import { classTime, clockText, isClassEnd } from '../../../shared/classClock'

interface Props {
  /** When class ends ("10:45"), or null. */
  ends: string | null
  onEnds(ends: string | null): void
}

/** The time of day, and the time left until class ends. The class never sees it. */
export function ClassClock({ ends, onEnds }: Props) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => {
      const next = new Date()
      setNow(was => (Math.floor(was.getTime() / 60_000) === Math.floor(next.getTime() / 60_000) ? was : next))
    }, 1000)
    return () => clearInterval(timer)
  }, [])
  /** What is in the time box, while it is open. */
  const [draft, setDraft] = useState<string | null>(null)
  const box = useRef<HTMLSpanElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (draft !== null) input.current?.focus()
  }, [draft !== null])

  const keep = () => {
    if (isClassEnd(draft) && draft !== ends) onEnds(draft)
    setDraft(null)
  }
  const left = ends === null ? null : classTime(ends, now)
  return (
    <div className="class-clock">
      <span className="class-clock__time">{clockText(now)}</span>
      {draft === null ? (
        <button
          type="button"
          className={`class-clock__left${left?.soon ? ' is-soon' : ''}`}
          title="Set when class ends"
          onClick={() => {
            setNow(new Date())
            setDraft(ends ?? '')
          }}
        >
          {left?.text ?? 'Set when class ends'}
        </button>
      ) : (
        <span
          className="class-clock__set"
          ref={box}
          onBlur={e => !box.current?.contains(e.relatedTarget) && keep()}
          onKeyDown={e => {
            if (e.key !== 'Enter' && e.key !== 'Escape') return
            if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'BUTTON') return
            // Esc closes only this box, not the teacher view.
            e.preventDefault()
            if (e.key === 'Enter') keep()
            else setDraft(null)
          }}
        >
          <label>
            Class ends <input ref={input} type="time" value={draft} onChange={e => setDraft(e.target.value)} />
          </label>
          <button
            type="button"
            className="btn"
            onClick={() => {
              onEnds(null)
              setDraft(null)
            }}
          >
            Clear
          </button>
        </span>
      )}
    </div>
  )
}
