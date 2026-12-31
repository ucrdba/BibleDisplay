import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { parseReferences } from '../../../shared/parser'
import {
  behind, byMonth, dateText, moveUnread, passageText, passagesText, placeText, readCount, suggestedStart, weekday, WEEKDAYS, isPlanDate,
  type MadePlan, type PlanChoices, type PlanDay, type PlanPassage, type PlanPlace, type ReadingPlan,
} from '../../../shared/readingPlan'
import type { BibleIndex } from '../../../shared/types'
import { SectionMenu } from './SectionMenu'
import { WorkChoices } from './WorkChoices'
import type { PlanControl } from './usePlan'
import { zoomOf } from './ctrlWheel'
import './plan.css'

const MENU_HEIGHT = 100

interface Props {
  control: PlanControl
  /** Knows the chapters and verses, for the place to begin at. */
  index: BibleIndex | null
  onOpen(passage: PlanPassage): void
  /** Opens the first and plays them all in turn. Left out while no audio is set up. */
  onPlay?(passages: PlanPassage[]): void
  onPrint(plan: ReadingPlan): void
}

/** The Plan tab: choosing a yearly plan, or following it. */
export function PlanPanel({ control, index, onOpen, onPlay, onPrint }: Props) {
  const [asking, setAsking] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [editing, setEditing] = useState(false)
  const { plan } = control
  if (plan === undefined) return <p className="muted">Loading…</p>
  return (
    <section className="list plan">
      <h3 className="panel__title">Yearly reading plan</h3>
      {control.failed && (
        <p className="error-text" role="alert">
          Couldn&apos;t save your plan.
        </p>
      )}
      {!plan || choosing ? (
        <PlanChooser
          index={index}
          today={control.today}
          onStart={p => {
            control.start(p)
            setChoosing(false)
          }}
          onPrint={onPrint}
          onCancel={plan ? () => setChoosing(false) : null}
        />
      ) : editing ? (
        <PlanEditor
          plan={plan}
          today={control.today}
          onSave={p => {
            control.change(p)
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <>
          <Following plan={plan} control={control} onOpen={onOpen} onPlay={onPlay}>
            {asking ? (
              <div className="button-row confirm-row">
                <span>{`Start a new plan? Your ${readCount(plan)} ${readCount(plan) === 1 ? 'tick' : 'ticks'} will be cleared.`}</span>
                <button
                  type="button"
                  className="btn btn--danger"
                  onClick={() => {
                    setAsking(false)
                    setChoosing(true)
                  }}
                >
                  New plan
                </button>
                <button type="button" className="btn" onClick={() => setAsking(false)}>
                  Cancel
                </button>
              </div>
            ) : (
              <WorkChoices
                groups={[
                  [
                    { label: 'Print plan…', onClick: () => onPrint(plan) },
                    { label: 'Edit plan…', title: 'Change the free day, or the day to carry on from', disabled: plan.days.every(d => d.read), onClick: () => setEditing(true) },
                    { label: 'New plan…', onClick: () => setAsking(true) },
                  ],
                ]}
                main="New plan…"
                more="Print or edit the plan, or start a new one"
                menuHeight={MENU_HEIGHT}
              />
            )}
          </Following>
        </>
      )}
    </section>
  )
}

/** The place typed to begin at: none, a place, or what is wrong with it. */
function readPlace(text: string, index: BibleIndex | null): { place?: PlanPlace; problem?: string } {
  if (!index || !text.trim()) return {}
  const { groups, errors } = parseReferences(text, index)
  if (errors.length > 0) return { problem: errors[0].message }
  if (groups.length !== 1) return { problem: 'Type one place, e.g. ex 12:14.' }
  const [g] = groups
  return { place: { bookId: g.bookId, chapter: g.startChapter, verse: g.startVerse } }
}

interface ChooserProps {
  index: BibleIndex | null
  today: string
  onStart(plan: ReadingPlan): void
  onPrint(plan: ReadingPlan): void
  onCancel: (() => void) | null
}

function PlanChooser({ index, today, onStart, onPrint, onCancel }: ChooserProps) {
  const [placeTyped, setPlaceTyped] = useState('')
  const [chosen, setChoices] = useState<PlanChoices>({ order: 'together', start: suggestedStart(today), freeDay: null })
  const [made, setMade] = useState<MadePlan | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const change = (patch: Partial<PlanChoices>) => setChoices(c => ({ ...c, ...patch }))
  const straight = chosen.order === 'straight'
  const { place, problem } = useMemo(() => (straight ? readPlace(placeTyped, index) : {}), [straight, placeTyped, index])
  const choices = useMemo<PlanChoices>(() => ({ ...chosen, ...(place && { begin: place }) }), [chosen, place])
  const valid = isPlanDate(choices.start) && !problem

  useEffect(() => {
    setMade(null)
    setError(false)
    if (!valid) return
    let live = true
    window.bible.control.makePlan(choices).then(
      m => live && setMade(m),
      () => live && setError(true),
    )
    return () => {
      live = false
    }
  }, [choices, valid, attempt])

  const days = made?.plan.days
  return (
    <div className="plan-choices">
      <label>
        Order
        <select value={choices.order} onChange={e => change({ order: e.target.value as PlanChoices['order'] })}>
          <option value="together">Old and New together</option>
          <option value="straight">Genesis to Revelation</option>
        </select>
      </label>
      <label title={straight ? 'The first reading starts here. Leave it empty to begin at Genesis 1.' : 'For Genesis to Revelation only'}>
        Begin at
        <input
          type="text"
          value={straight ? placeTyped : ''}
          disabled={!straight}
          placeholder={straight ? 'Genesis 1, or e.g. ex 12:14' : 'Genesis to Revelation only'}
          spellCheck={false}
          onChange={e => setPlaceTyped(e.target.value)}
        />
      </label>
      {problem && (
        <p className="error-text" role="alert">
          {problem}
        </p>
      )}
      <label>
        Start on
        <input type="date" value={choices.start} onChange={e => change({ start: e.target.value })} />
      </label>
      <FreeDay value={choices.freeDay} onChange={freeDay => change({ freeDay })} />
      <div className="button-row">
        <button type="button" className="btn btn--primary" disabled={!made} onClick={() => onStart(made!.plan)}>
          Start plan
        </button>
        <button type="button" className="btn" disabled={!made} onClick={() => onPrint(made!.plan)}>
          Print plan…
        </button>
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      {problem ? null : error ? (
        <p className="error-text" role="alert">
          Couldn&apos;t make the plan.{' '}
          <button type="button" className="link-btn" onClick={() => setAttempt(n => n + 1)}>
            Retry
          </button>
        </p>
      ) : (
        <p className="muted" role="status">
          {days
            ? `${days.length} ${days.length === 1 ? 'reading' : 'readings'}${place ? ` from ${placeText(place)}` : ''}, ${dateText(days[0].date, true)} to ${dateText(days.at(-1)!.date, true)}. About ${made.minutes} minutes a day.`
            : valid
              ? 'Making the plan…'
              : 'Choose a date to start on.'}
        </p>
      )}
    </div>
  )
}

function FreeDay({ value, onChange }: { value: number | null; onChange(day: number | null): void }) {
  return (
    <label>
      Free day
      <select value={value ?? ''} onChange={e => onChange(e.target.value === '' ? null : Number(e.target.value))}>
        <option value="">None</option>
        {WEEKDAYS.map((d, i) => (
          <option key={d} value={i}>
            {d}
          </option>
        ))}
      </select>
    </label>
  )
}

interface EditorProps {
  plan: ReadingPlan
  today: string
  onSave(plan: ReadingPlan): void
  onCancel(): void
}

/** New dates for the readings still to do. The readings and the ticks stay as they are. */
function PlanEditor({ plan, today, onSave, onCancel }: EditorProps) {
  const next = plan.days.find(d => !d.read)!.date
  const [from, setFrom] = useState(next > today ? next : today)
  const [freeDay, setFreeDay] = useState(plan.freeDay)
  const left = plan.days.length - readCount(plan)
  const early = isPlanDate(from) && from < today
  const changed = isPlanDate(from) && !early ? moveUnread(plan, from, freeDay) : null
  const last = changed?.days.at(-1)!.date
  // A date past what a plan can hold would lose the plan.
  const valid = isPlanDate(last)
  return (
    <div className="plan-choices">
      <label title="The first reading you have not done yet gets this day">
        Go on from
        <input type="date" min={today} value={from} onChange={e => setFrom(e.target.value)} />
      </label>
      <FreeDay value={freeDay} onChange={setFreeDay} />
      <div className="button-row">
        <button type="button" className="btn btn--primary" disabled={!valid} onClick={() => onSave(changed!)}>
          Save changes
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
      {early ? (
        <p className="error-text" role="alert">
          Choose today or a later day.
        </p>
      ) : (
        <p className="muted" role="status">
          {valid
            ? `Your ticks are kept. ${left} ${left === 1 ? 'reading' : 'readings'} left, the last on ${dateText(last, true)}.`
            : 'Choose a day to go on from.'}
        </p>
      )}
    </div>
  )
}

const longDate = (date: string) => `${WEEKDAYS[weekday(date)]}, ${dateText(date)}`
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

interface FollowingProps {
  plan: ReadingPlan
  control: PlanControl
  onOpen(p: PlanPassage): void
  onPlay?(passages: PlanPassage[]): void
  /** The plan's buttons, between today's reading and the year. */
  children: ReactNode
}

function Following({ plan, control, onOpen, onPlay, children }: FollowingProps) {
  const { today } = control
  const months = byMonth(plan.days)
  const monthOf = (date: string) => months.find(m => m.days.some(d => d.date.slice(0, 7) === date.slice(0, 7)))?.month
  const [open, setOpen] = useState(() => new Set([monthOf(today) ?? months[0].month]))
  const yearRef = useRef<HTMLDivElement>(null)
  // The day to bring into view once its month is open. Not today's: its reading is at the top.
  const goTo = useRef<string | null>(null)
  useEffect(() => {
    if (goTo.current) yearRef.current?.querySelector(`[data-date="${goTo.current}"]`)?.scrollIntoView?.({ block: 'center' })
    goTo.current = null
  }, [open])
  const show = (date: string) => {
    goTo.current = date
    setOpen(o => new Set([...o, monthOf(date)!]))
  }

  const late = behind(plan, today)
  const read = readCount(plan)
  const current = plan.days.find(d => d.date === today)
  const next = plan.days.find(d => d.date > today)
  const [menu, setMenu] = useState<{ x: number; y: number; passage: PlanPassage } | null>(null)
  /** A click plays the passage and the rest of its day; without audio it only opens it. */
  const links = (d: PlanDay) =>
    d.passages.map((p, i) => (
      <button
        key={i}
        type="button"
        className="link-btn"
        title={onPlay && (i + 1 < d.passages.length ? "Play from here to the end of the day's reading" : 'Play this reading')}
        onClick={() => (onPlay ? onPlay(d.passages.slice(i)) : onOpen(p))}
        onContextMenu={e => {
          if (!onPlay) return
          e.preventDefault()
          // The menu is inside the section, so it is enlarged with it.
          const zoom = zoomOf(e.currentTarget)
          setMenu({ x: e.clientX / zoom, y: e.clientY / zoom, passage: p })
        }}
      >
        {passageText(p)}
      </button>
    ))

  return (
    <>
      <div className="plan-today">
        <strong>Today, {longDate(today)}</strong>
        {read === plan.days.length ? (
          <p>{plan.begin ? `You have read from ${placeText(plan.begin)} to the end of the Bible.` : 'You have read the whole Bible.'}</p>
        ) : current ? (
          <>
            <p className="plan-links">{links(current)}</p>
            <label>
              <input type="checkbox" checked={current.read} onChange={e => control.tick(today, e.target.checked)} /> Read
            </label>
          </>
        ) : today < plan.days[0].date ? (
          <p>The plan begins on {longDate(plan.days[0].date)}.</p>
        ) : next ? (
          <p>
            Free day. Next, on {longDate(next.date)}: {passagesText(next)}
          </p>
        ) : (
          <p>The plan&apos;s last day was {longDate(plan.days.at(-1)!.date)}.</p>
        )}
      </div>
      <p className="muted">{`${read} of ${plan.days.length} read`}</p>
      {late.length > 0 && (
        <div className="plan-behind">
          <span>{days(late.length)} behind</span>
          <button type="button" className="link-btn" onClick={() => show(late[0].date)}>
            Go to the first one
          </button>
          <button type="button" className="link-btn" onClick={control.moveUnread}>
            Move the unread days to start today
          </button>
        </div>
      )}
      {control.undoMove && (
        <p role="status">
          Moved. The plan now ends on {dateText(plan.days.at(-1)!.date, true)}.{' '}
          <button type="button" className="link-btn" onClick={control.undoMove}>
            Undo
          </button>
        </p>
      )}
      {children}
      {menu && (
        <SectionMenu x={menu.x} y={menu.y} height={45} onClose={() => setMenu(null)}>
          <button
            type="button"
            role="menuitem"
            autoFocus
            onClick={() => {
              setMenu(null)
              onOpen(menu.passage)
            }}
          >
            Open without playing
          </button>
        </SectionMenu>
      )}
      <div className="plan-year" ref={yearRef}>
        {months.map(m => {
          const isOpen = open.has(m.month)
          return (
            <div key={m.month}>
              <button
                type="button"
                className="plan-month"
                aria-expanded={isOpen}
                onClick={() => setOpen(o => new Set(isOpen ? [...o].filter(x => x !== m.month) : [...o, m.month]))}
              >
                {isOpen ? '▾' : '▸'} {m.month} <span className="muted">{`${m.days.filter(d => d.read).length}/${m.days.length}`}</span>
              </button>
              {isOpen &&
                m.days.map(d => (
                  <div key={d.date} data-date={d.date} className={d.date === today ? 'plan-day is-today' : 'plan-day'}>
                    <input
                      type="checkbox"
                      aria-label={`${dateText(d.date)}: ${passagesText(d)}`}
                      checked={d.read}
                      onChange={e => control.tick(d.date, e.target.checked)}
                    />
                    <span className="plan-day__date">{`${WEEKDAYS[weekday(d.date)].slice(0, 3)} ${Number(d.date.slice(8))}`}</span>
                    <span className="plan-links">{links(d)}</span>
                  </div>
                ))}
            </div>
          )
        })}
      </div>
    </>
  )
}
