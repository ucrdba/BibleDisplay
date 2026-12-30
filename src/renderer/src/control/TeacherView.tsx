import { useEffect, useRef } from 'react'
import type { Lesson } from '../../../shared/lesson'
import { mapUrl, type MapEntry } from '../../../shared/maps'
import type { BibleIndex } from '../../../shared/types'
import { shownLabel } from '../../../shared/presenting'
import { stepNoteSize, type Theme } from '../../../shared/studyPrefs'
import type { Styles } from '../../../shared/styles'
import { themeVars } from '../../../shared/theme'
import type { DisplayInfo, ScrollCommand } from '../../../shared/types'
import { nextPlace, revealCount } from '../../../shared/slides'
import { ClassClock } from './ClassClock'
import { PreviewPanel } from './PreviewPanel'
import { SlidePicture } from './SlideTab'
import './slideWindow.css'
import './teacherView.css'
import { useNextStep } from './useNextStep'
import type { Presenting } from './usePresenting'

interface Props {
  theme: Theme
  presenting: Presenting
  styles: Styles
  info: DisplayInfo
  scrollTop: number
  lesson: Lesson | null
  /** The step being taught, or null before the first. */
  current: number | null
  /** How many points of the current slide are out. */
  out: number
  labels: string[]
  problems: (string | null)[]
  index: BibleIndex | null
  maps: MapEntry[]
  noteSize: number
  onNoteSize(size: number): void
  ends: string | null
  onEnds(ends: string | null): void
  onStep(dir: 1 | -1): void
  onScroll(cmd: ScrollCommand): void
  onScale(dir: 1 | -1): void
  onBack(): void
}

/** Over the study window while presenting: what the class sees, the step's note, what comes next, and the time. */
export function TeacherView(p: Props) {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => root.current?.focus(), [])
  const { shown, blank, reading } = p.presenting
  const steps = p.lesson?.steps ?? []
  const at = p.current
  const step = at === null ? undefined : steps[at]
  const place = nextPlace(steps, at === null ? null : { step: at, out: p.out }, 1)
  const nextAt = place?.step ?? steps.length
  /** The next press brings out a point of this slide. */
  const point = place && place.step === at && step?.kind === 'slide' ? step.points[place.out - 1] : null
  const nextStep = steps[nextAt]
  const next = useNextStep(nextStep, p.index, p.maps)
  const teaching = steps.length > 0
  const onMap = shown.map !== null
  const still = onMap || !!shown.slide
  const note = at === null ? p.lesson?.opening : step?.note
  const problem = at === null ? null : p.problems[at]
  return (
    <div
      ref={root}
      className={`teacher${teaching ? '' : ' teacher--alone'}`}
      role="region"
      aria-label="Teacher view"
      tabIndex={-1}
      style={{ ...themeVars(p.theme), colorScheme: p.theme }}
      // A clicked button does not keep the focus, so the space bar and Enter do not press it again.
      onMouseDown={e => {
        const el = e.target as HTMLElement
        if (el.closest('.class-clock') || !el.closest('button')) return
        e.preventDefault()
        root.current?.focus()
      }}
    >
      <header className="teacher__top">
        <ClassClock ends={p.ends} onEnds={p.onEnds} />
        {teaching && (
          <span className="teacher__step">
            <strong>{at === null ? `${steps.length} ${steps.length === 1 ? 'step' : 'steps'}` : `Step ${at + 1} of ${steps.length}`}</strong> ·{' '}
            {p.lesson!.title}
          </span>
        )}
      </header>
      <main className="teacher__main">
        <section className="teacher__class" aria-label="The class sees">
          <h2>The class sees</h2>
          <div className="teacher__picture">
            <PreviewPanel
              groups={shown.groups}
              strongs={shown.strongs}
              map={shown.map}
              slide={shown.slide}
              reading={reading}
              hidden={shown.hidden}
              columns={shown.columns}
              others={shown.others}
              styles={p.styles}
              blank={blank}
              info={p.info}
              scrollTop={p.scrollTop}
              onScroll={p.onScroll}
              markName="strongs-teacher"
            />
          </div>
          <p className="teacher__shown">{shownLabel(shown, blank)}</p>
        </section>
        {teaching && (
          <>
            <section className="teacher__note" aria-label="My note">
              <h2>
                My note
                <button type="button" className="btn" title="Smaller note" onClick={() => p.onNoteSize(stepNoteSize(p.noteSize, -1))}>
                  A−
                </button>
                <button type="button" className="btn" title="Bigger note" onClick={() => p.onNoteSize(stepNoteSize(p.noteSize, 1))}>
                  A+
                </button>
              </h2>
              {/* A new step's note starts at its top. */}
              <div key={at} className="teacher__words" style={{ fontSize: p.noteSize }}>
                {problem && <p className="warn">⚠ {problem}</p>}
                {note ? (
                  <p>{note}</p>
                ) : (
                  !problem && <p className="muted">{at === null ? 'Press N or Next to begin.' : 'No note for this step'}</p>
                )}
                {step?.kind === 'slide' && revealCount(step) > 0 && (
                  <ul className="teacher__points" aria-label="The whole slide">
                    {step.points.map((text, i) => (
                      <li key={i} className={i < p.out ? undefined : 'is-waiting'}>
                        {text}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
            <section className="teacher__next" aria-label="Next">
              {!place ? (
                <h2>Last step</h2>
              ) : point ? (
                <>
                  <h2>Next point</h2>
                  <p className="teacher__verses">{point}</p>
                </>
              ) : (
                <>
                  <h2>
                    Next: <strong>{p.labels[nextAt]}</strong>
                  </h2>
                  {p.problems[nextAt] ? (
                    <p className="warn">⚠ {p.problems[nextAt]}</p>
                  ) : nextStep?.kind === 'slide' ? (
                    <SlidePicture slide={nextStep} styles={p.styles} info={p.info} />
                  ) : next.map ? (
                    <img src={mapUrl(next.map.id)} alt={next.map.title} draggable={false} />
                  ) : (
                    <p className="teacher__verses">
                      {next.groups.flatMap(g => g.verses).map(v => (
                        <span key={`${v.bookId}.${v.chapter}.${v.verse}`}>
                          <sup>{v.verse}</sup>
                          {v.text}{' '}
                        </span>
                      ))}
                    </p>
                  )}
                </>
              )}
            </section>
          </>
        )}
      </main>
      <footer className="teacher__bar">
        {teaching && (
          <>
            <button type="button" className="btn" title="The step before (P)" disabled={!nextPlace(steps, at === null ? null : { step: at, out: p.out }, -1)} onClick={() => p.onStep(-1)}>
              ‹ Previous
            </button>
            <button type="button" className="btn btn--primary" title="The next step (N)" disabled={!place} onClick={() => p.onStep(1)}>
              Next ›
            </button>
          </>
        )}
        <button type="button" className={blank ? 'btn btn--active' : 'btn'} title="Hide what the class sees, or bring it back (B)" onClick={p.presenting.toggleBlank}>
          {blank ? 'Unblank' : 'Blank'}
        </button>
        <button type="button" className="btn" title="Scroll the display up" disabled={still} onClick={() => p.onScroll({ kind: 'pageUp' })}>
          ▲
        </button>
        <button type="button" className="btn" title="Scroll the display down" disabled={still} onClick={() => p.onScroll({ kind: 'pageDown' })}>
          ▼
        </button>
        <button type="button" className="btn" title="Smaller text on the display" disabled={onMap} onClick={() => p.onScale(-1)}>
          A−
        </button>
        <button type="button" className="btn" title="Bigger text on the display" disabled={onMap} onClick={() => p.onScale(1)}>
          A+
        </button>
        <span className="teacher__space" />
        <button type="button" className="btn" title="Back to the study window (Esc). Press / to go to the verse box." onClick={p.onBack}>
          Back to study window
        </button>
      </footer>
    </div>
  )
}
