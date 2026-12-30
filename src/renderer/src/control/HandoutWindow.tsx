import { memo, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import {
  blanksIn, changeQuestions, changeStep, changeWhole, dropEmptyQuestions, lessonHandout, LINES_MAX, newQuestion, QUESTIONS_MAX,
  suggestBlanks, toggleBlank, verseWords, wordList, type Amount, type HandoutQuestion, type LessonHandout, type StepHandout, type VerseText,
} from '../../../shared/handout'
import type { Lesson } from '../../../shared/lesson'
import { findMap, stepLabel } from '../../../shared/lessonCheck'
import type { HandoutSheet, LessonExportFormat, LessonExportResult } from '../../../shared/lessonExport'
import { mapUrl, type MapEntry } from '../../../shared/maps'
import { pictureUrl } from '../../../shared/slides'
import type { BibleIndex, DisplayGroup } from '../../../shared/types'
import { useHandout } from './useHandout'
import './handout.css'

export interface HandoutFilePrefs {
  format: LessonExportFormat
  open: boolean
}

interface Props {
  lesson: Lesson
  onChange(change: (lesson: Lesson) => Lesson): void
  index: BibleIndex
  maps: MapEntry[]
  /** Steps marked ⚠: they appear as "not found". */
  problemCount: number
  files: HandoutFilePrefs
  onFiles(files: HandoutFilePrefs): void
  onSave(sheet: HandoutSheet): Promise<LessonExportResult>
  onClose(): void
}

const NO_QUESTIONS: HandoutQuestion[] = []
const versesOf = (groups: DisplayGroup[]): VerseText[] =>
  groups.flatMap(g => g.verses.map(v => ({ key: `${v.bookId}.${v.chapter}.${v.verse}`, text: v.text })))

/** A passage whose words can be clicked. Drawn again only when its own part of the handout changes. */
const Passage = memo(function Passage({ step, groups, handout }: { step: number; groups: DisplayGroup[]; handout: StepHandout | undefined }) {
  let first = true
  return (
    <div className={handout?.whole ? 'handout-verses is-whole' : 'handout-verses'}>
      {groups.map((g, gi) => {
        const spansChapters = g.verses[0]?.chapter !== g.verses.at(-1)?.chapter
        return (
          <div key={gi}>
            {groups.length > 1 && <h4>{g.label}</h4>}
            {g.verses.map(v => {
              const key = `${v.bookId}.${v.chapter}.${v.verse}`
              const blanked = new Set(blanksIn(handout, { key, text: v.text }).map(w => w.at))
              const parts: ReactNode[] = []
              let at = 0
              for (const w of verseWords(v.text)) {
                parts.push(v.text.slice(at, w.start))
                parts.push(
                  <span
                    key={w.at}
                    role="button"
                    // Tab stops once in each passage; the arrow keys go on from there.
                    tabIndex={first ? 0 : -1}
                    className={blanked.has(w.at) ? 'handout-word is-blank' : 'handout-word'}
                    aria-pressed={blanked.has(w.at)}
                    data-step={step}
                    data-verse={key}
                    data-at={w.at}
                  >
                    {w.word}
                  </span>,
                )
                first = false
                at = w.end
              }
              parts.push(v.text.slice(at))
              return (
                <p key={key}>
                  <sup>{spansChapters ? `${v.chapter}:${v.verse}` : v.verse}</sup> {parts}
                </p>
              )
            })}
          </div>
        )
      })}
    </div>
  )
})

interface QuestionsProps {
  questions: HandoutQuestion[]
  /** The number of the first one. */
  from: number
  /** Says what they are about, for the buttons' names. */
  about: string
  onChange(change: (q: HandoutQuestion[]) => HandoutQuestion[], typing?: string): void
}

function Questions({ questions, from, about, onChange }: QuestionsProps) {
  const [fresh, setFresh] = useState<number | null>(null)
  const set = (i: number, patch: Partial<HandoutQuestion>, field?: string) =>
    onChange(all => all.map((q, j) => (j === i ? { ...q, ...patch } : q)), field && `${about}/${i}/${field}`)
  const insert = (at: number) => {
    if (questions.length >= QUESTIONS_MAX) return
    setFresh(at)
    onChange(all => [...all.slice(0, at), newQuestion(), ...all.slice(at)])
  }
  const swap = (i: number, j: number) =>
    onChange(all => all.map((q, k) => (k === i ? all[j] : k === j ? all[i] : q)))
  const onEnter = (i: number) => (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    insert(i + 1)
  }
  return (
    <div className="handout-questions">
      {questions.map((q, i) => {
        const n = from + i
        return (
          <div key={i} className="handout-question">
            <div className="handout-question__row">
              <span>{n}.</span>
              <input
                type="text"
                aria-label={`Question ${n}`}
                placeholder="Your question"
                maxLength={500}
                autoFocus={fresh === i}
                value={q.text}
                onChange={e => set(i, { text: e.target.value }, 'text')}
                onKeyDown={onEnter(i)}
              />
              <label>
                Lines{' '}
                <select aria-label={`Lines for question ${n}`} value={q.lines} onChange={e => set(i, { lines: Number(e.target.value) })}>
                  {Array.from({ length: LINES_MAX + 1 }, (_, k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <button type="button" className="btn" title="Move up" aria-label={`Move question ${n} up`} disabled={i === 0} onClick={() => swap(i, i - 1)}>
                ↑
              </button>
              <button
                type="button"
                className="btn"
                title="Move down"
                aria-label={`Move question ${n} down`}
                disabled={i === questions.length - 1}
                onClick={() => swap(i, i + 1)}
              >
                ↓
              </button>
              <button type="button" className="btn" title="Delete" aria-label={`Delete question ${n}`} onClick={() => onChange(all => all.filter((_, j) => j !== i))}>
                ×
              </button>
            </div>
            <input
              type="text"
              className="handout-question__answer"
              aria-label={`Answer ${n}`}
              placeholder="Answer (only on your answer sheet)"
              maxLength={1000}
              value={q.answer}
              onChange={e => set(i, { answer: e.target.value }, 'answer')}
              onKeyDown={onEnter(i)}
            />
          </div>
        )
      })}
      <button type="button" className="link-btn" aria-label={`Add question: ${about}`} disabled={questions.length >= QUESTIONS_MAX} onClick={() => insert(questions.length)}>
        + Add question
      </button>
    </div>
  )
}

/** Makes a handout from the open lesson: words to blank, questions, and the two files. */
export function HandoutWindow({ lesson, onChange, index, maps, problemCount, files, onFiles, onSave, onClose }: Props) {
  const { passages, retry, change, canUndo, undo } = useHandout(lesson, onChange, index)
  const [amount, setAmount] = useState<Amount>('some')
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState<HandoutSheet | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const choices = lessonHandout(lesson)

  const close = () => {
    if (busy) return
    if (dropEmptyQuestions(lesson) !== lesson) onChange(dropEmptyQuestions)
    onClose()
  }
  // Runs before the study window's own key handler, so Esc can never clear the display from here.
  const latest = useRef(close)
  latest.current = close
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      latest.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const verses = lesson.steps.map((_, i) => {
    const groups = typeof passages === 'string' ? null : passages[i]
    return groups ? versesOf(groups) : null
  })
  const blanked = lesson.steps.flatMap((s, i) => (s.handout?.whole ? [] : (verses[i] ?? []).flatMap(v => blanksIn(s.handout, v).map(w => w.word))))
  const list = wordList(blanked)
  const allQuestions = [...lesson.steps.flatMap(s => s.handout?.questions ?? []), ...choices.questions]
  const hasAnswers = blanked.length > 0 || allQuestions.some(q => q.text.trim() && q.answer.trim())

  const toggle = (el: HTMLElement) => {
    const { step, verse, at } = el.dataset
    change(l => toggleBlank(l, Number(step), { verse: verse!, at: Number(at), word: el.textContent! }))
  }
  const wordAt = (e: { target: EventTarget }) => (e.target as Element).closest<HTMLElement>('.handout-word')
  const onPageClick = (e: MouseEvent) => {
    const el = wordAt(e)
    if (el) toggle(el)
  }
  const onPageKey = (e: KeyboardEvent) => {
    const el = wordAt(e)
    if (!el) return
    if (e.key === ' ' || e.key === 'Enter') toggle(el)
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const words = [...pageRef.current!.querySelectorAll<HTMLElement>('.handout-word')]
      words[words.indexOf(el) + (e.key === 'ArrowRight' ? 1 : -1)]?.focus()
    } else return
    e.preventDefault()
  }

  const suggest = () => {
    const found = lesson.steps.map((s, i) => suggestBlanks(verses[i] ?? [], s.handout, amount))
    const n = found.reduce((sum, b) => sum + b.length, 0)
    setStatus(n === 0 ? 'There are already that many blanks.' : `Added ${n} ${n === 1 ? 'blank' : 'blanks'}.`)
    if (n === 0) return
    change(l => found.reduce((out, blanks, i) => (blanks.length ? changeStep(out, i, h => ({ ...h, blanks: [...h.blanks, ...blanks] })) : out), l))
  }

  const save = async (sheet: HandoutSheet) => {
    setAsking(null)
    setBusy(true)
    setStatus(null)
    try {
      const r = await onSave(sheet)
      if (r.kind === 'saved') setStatus(r.openError ? `Saved: ${r.fileName}. Windows could not open it: ${r.openError}` : `Saved: ${r.fileName}`)
      else if (r.kind === 'error') setStatus(`Could not save: ${r.message}`)
    } catch (e) {
      setStatus(`Could not save: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }
  const choice = (key: 'wordList' | 'nameDate' | 'maps' | 'slides', label: string) => (
    <label>
      <input type="checkbox" checked={choices[key]} onChange={e => change(l => changeWhole(l, (h): LessonHandout => ({ ...h, [key]: e.target.checked })))} />{' '}
      {label}
    </label>
  )

  let number = 1
  const questions = (step: number | null, all: HandoutQuestion[], about: string) => {
    const from = number
    number += all.length
    return <Questions questions={all} from={from} about={about} onChange={(c, typing) => change(l => changeQuestions(l, step, c), typing)} />
  }

  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Handout">
      <div className="handout">
        <div className="handout__bar">
          <h2>Handout</h2>
          <button type="button" className="btn" disabled={typeof passages === 'string'} onClick={suggest}>
            Suggest blanks
          </button>
          <select aria-label="How many blanks" value={amount} onChange={e => setAmount(e.target.value as Amount)}>
            <option value="few">Few</option>
            <option value="some">Some</option>
            <option value="many">Many</option>
          </select>
          <button type="button" className="btn" disabled={!canUndo} onClick={undo}>
            Undo
          </button>
          {choice('wordList', 'Word list')}
          {choice('nameDate', 'Name and date lines')}
          {choice('maps', 'Maps')}
          {lesson.steps.some(s => s.kind === 'slide') && choice('slides', 'Include slides')}
          <button type="button" className="btn handout__close" disabled={busy} onClick={close}>
            Close
          </button>
        </div>
        <div className="handout__scroll">
          <div className="handout__page" ref={pageRef} onClick={onPageClick} onKeyDown={onPageKey}>
            <h1>{lesson.title}</h1>
            <p className="muted">Click a word to leave it blank. Click it again to bring it back.</p>
            {choices.nameDate && <p>Name ______________________ Date ____________</p>}
            {choices.wordList && list.words.length > 0 && (
              <p className="handout__words">
                <strong>{list.repeated ? 'Words to use (some more than once)' : 'Words to use'}:</strong> {list.words.join(' · ')}
              </p>
            )}
            {passages === 'error' && (
              <p className="error-text" role="alert">
                Couldn&apos;t load the verses.{' '}
                <button type="button" className="link-btn" onClick={retry}>
                  Retry
                </button>
              </p>
            )}
            {lesson.steps.map((s, i) => {
              const label = stepLabel(s, index, maps)
              const map = s.kind === 'map' ? findMap(s.name, maps) : null
              const groups = typeof passages === 'string' ? null : passages[i]
              return (
                <section key={i} aria-label={label}>
                  <h3>{label}</h3>
                  {s.kind === 'slide' ? (
                    choices.slides ? (
                      <>
                        {s.layout !== 'picture' && s.points.length > 0 && (
                          <ul>
                            {s.points.map((p, n) => (
                              <li key={n}>{p}</li>
                            ))}
                          </ul>
                        )}
                        {s.picture && <img className="handout__map" src={pictureUrl(s.picture)} alt="" draggable={false} />}
                      </>
                    ) : (
                      <p className="muted">The slide is left out.</p>
                    )
                  ) : s.kind === 'map' ? (
                    map ? (
                      choices.maps ? (
                        <img className="handout__map" src={mapUrl(map.id)} alt={map.title} draggable={false} />
                      ) : (
                        <p className="muted">The map is left out.</p>
                      )
                    ) : (
                      <p className="muted">(not found)</p>
                    )
                  ) : groups ? (
                    <>
                      <Passage step={i} groups={groups} handout={s.handout} />
                      <div className="handout__tools">
                        <button
                          type="button"
                          className="link-btn"
                          aria-label={`Clear blanks: ${label}`}
                          disabled={!s.handout?.blanks.length}
                          onClick={() => change(l => changeStep(l, i, h => ({ ...h, blanks: [] })))}
                        >
                          Clear blanks
                        </button>
                        <label>
                          <input
                            type="checkbox"
                            aria-label={`Leave whole: ${label}`}
                            checked={s.handout?.whole ?? false}
                            onChange={e => change(l => changeStep(l, i, h => ({ ...h, whole: e.target.checked })))}
                          />{' '}
                          Leave whole
                        </label>
                      </div>
                    </>
                  ) : (
                    <p className="muted">{passages === 'loading' ? 'Loading…' : passages === 'error' ? '' : '(not found)'}</p>
                  )}
                  {questions(i, s.handout?.questions ?? NO_QUESTIONS, label)}
                </section>
              )
            })}
            <section aria-label="About the whole lesson">
              <h3>About the whole lesson</h3>
              {questions(null, choices.questions, 'About the whole lesson')}
            </section>
          </div>
        </div>
        <div className="handout__bar">
          {asking ? (
            <>
              <span>
                {problemCount === 1 ? '1 step' : `${problemCount} steps`} can&apos;t be shown (⚠) and will appear as &quot;not found&quot;. Save anyway?
              </span>
              <button type="button" className="btn" autoFocus onClick={() => void save(asking)}>
                Save anyway
              </button>
              <button type="button" className="btn" onClick={() => setAsking(null)}>
                Back
              </button>
            </>
          ) : (
            <>
              <select aria-label="Format" value={files.format} onChange={e => onFiles({ ...files, format: e.target.value as LessonExportFormat })}>
                <option value="docx">Word (.docx)</option>
                <option value="pdf">PDF</option>
              </select>
              <label>
                <input type="checkbox" checked={files.open} onChange={e => onFiles({ ...files, open: e.target.checked })} /> Open it when saved
              </label>
              <button type="button" className="btn btn--primary" disabled={busy} onClick={() => (problemCount > 0 ? setAsking('students') : void save('students'))}>
                Save handout…
              </button>
              <button type="button" className="btn" disabled={busy || !hasAnswers} onClick={() => (problemCount > 0 ? setAsking('answers') : void save('answers'))}>
                Save answer sheet…
              </button>
            </>
          )}
          {status && (
            <span className="muted" role="status">
              {status}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
