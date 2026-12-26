import { useEffect, useMemo, useRef, useState } from 'react'
import { hidingSteps, wordId, type MemoryVerse } from '../../../shared/memory'
import { verseWords } from '../../../shared/handout'
import { spanLabel } from '../../../shared/parser'
import type { DisplayGroup, RefGroup, VerseSpan } from '../../../shared/types'
import type { Presenting } from './usePresenting'
import './memory.css'

interface Props {
  /** The verses to go through, one after the other. */
  verses: MemoryVerse[]
  presenting: Presenting
  onAnswer(span: VerseSpan, knew: boolean): void
  /** Practice with the class begins: the audio must be quiet. */
  onClass(): void
  onClose(): void
}

const passage = (s: VerseSpan): RefGroup => ({
  bookId: s.bookId, startChapter: s.startChapter, startVerse: s.startVerse, endChapter: s.endChapter, endVerse: s.endVerse,
  label: spanLabel(s), whole: false, inputStart: 0, inputEnd: 0,
})

/** The passage with some words hidden, or only marked as hidden from the class. */
function PracticeText({ group, hidden, marked }: { group: DisplayGroup; hidden: ReadonlySet<string>; marked: boolean }) {
  const chapters = group.verses[0]?.chapter !== group.verses.at(-1)?.chapter
  return (
    <div className="practice__text">
      {group.verses.map(v => {
        const key = `${v.bookId}.${v.chapter}.${v.verse}`
        let at = 0
        const parts = verseWords(v.text).flatMap(w => {
          const before = v.text.slice(at, w.start)
          at = w.end
          return [
            before,
            <span key={w.at} className={hidden.has(wordId(key, w.at)) ? (marked ? 'is-marked' : 'is-hidden') : undefined}>
              {w.word}
            </span>,
          ]
        })
        return (
          <p key={key}>
            {group.verses.length > 1 && <sup>{chapters ? `${v.chapter}:${v.verse}` : v.verse}</sup>} {parts}
            {v.text.slice(at)}
          </p>
        )
      })}
    </div>
  )
}

/** Practicing by heart: a few more words are hidden at each step, for the user alone or on the display for the class. */
export function PracticeWindow({ verses, presenting, onAnswer, onClass, onClose }: Props) {
  const [nth, setNth] = useState(0)
  const [step, setStep] = useState(0)
  const [groups, setGroups] = useState<DisplayGroup[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  const [withClass, setWithClass] = useState(false)
  const verse = verses[nth] as MemoryVerse | undefined

  // The keys must come here, not to the button behind this window, nor to a list in its own window.
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!document.hasFocus()) window.focus()
    panel.current?.focus()
  }, [])

  useEffect(() => {
    if (!verse) return
    let live = true
    setGroups(null)
    setFailed(false)
    setStep(0)
    window.bible.control.loadGroups([passage(verse)]).then(
      g => live && (g[0]?.verses.length > 0 ? setGroups(g) : setFailed(true)),
      () => live && setFailed(true),
    )
    return () => {
      live = false
    }
  }, [verse, tries])

  const steps = useMemo(
    () => (groups ? hidingSteps(groups[0].verses.map(v => ({ key: `${v.bookId}.${v.chapter}.${v.verse}`, text: v.text }))) : []),
    [groups],
  )
  const hidden = useMemo(() => steps.slice(0, step).flat(), [steps, step])

  const show = useRef(presenting)
  show.current = presenting
  useEffect(() => {
    if (withClass && groups && verse) show.current.practice({ passages: [passage(verse)], groups, strongs: null, map: null, hidden })
  }, [withClass, hidden])
  useEffect(() => {
    if (!presenting.presenting) setWithClass(false)
  }, [presenting.presenting])
  // However this window closes, the display gets back what it had.
  useEffect(() => () => show.current.finishPractice(), [])

  const begin = () => {
    onClass()
    setStep(0)
    setWithClass(true)
  }
  const finish = () => {
    setWithClass(false)
    setStep(0)
    presenting.finishPractice()
  }
  const more = () => setStep(s => Math.min(s + 1, steps.length))
  const back = () => setStep(s => Math.max(s - 1, 0))
  const answer = (knew: boolean) => {
    if (!verse) return
    onAnswer(verse, knew)
    if (verses.length === 1) onClose()
    else setNth(n => n + 1)
  }

  // Runs before the study window's own key handler: no key may clear or scroll the display, or step the lesson, from here.
  const latest = useRef<(key: string) => boolean>(() => false)
  latest.current = key => {
    if (key === 'Escape') withClass ? finish() : onClose()
    else if (key === 'ArrowRight' || key === 'PageDown') more()
    else if (key === 'ArrowLeft' || key === 'PageUp') back()
    else if (key === 'ArrowDown' && withClass) window.bible.control.scroll({ kind: 'lineDown' })
    else if (key === 'ArrowUp' && withClass) window.bible.control.scroll({ kind: 'lineUp' })
    else if (key.toLowerCase() === 'b' && withClass) presenting.toggleBlank()
    else return false
    return true
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || !latest.current(e.key)) return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const button = (label: string, onClick: () => void, o: { primary?: boolean; off?: boolean; title?: string } = {}) => (
    <button type="button" className={o.primary ? 'btn btn--primary' : 'btn'} disabled={o.off} title={o.title} onClick={onClick}>
      {label}
    </button>
  )
  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Practice">
      <div className="help-panel practice" ref={panel} tabIndex={-1}>
        {!verse ? (
          <>
            <h2>Done for today</h2>
            <p>You have gone through every verse that was due.</p>
            <div className="button-row">{button('Close', onClose, { primary: true })}</div>
          </>
        ) : (
          <>
            <div className="practice__head">
              <h2>{spanLabel(verse)}</h2>
              {verses.length > 1 && <span className="muted">{`Verse ${nth + 1} of ${verses.length}`}</span>}
              {withClass && <strong className="practice__class">The class is practicing</strong>}
            </div>
            {failed ? (
              <p className="error-text" role="alert">
                Couldn&apos;t open the verse.{' '}
                <button type="button" className="link-btn" onClick={() => setTries(n => n + 1)}>
                  Retry
                </button>
              </p>
            ) : groups ? (
              <PracticeText group={groups[0]} hidden={new Set(hidden)} marked={withClass} />
            ) : (
              <p className="muted">Loading…</p>
            )}
            {withClass && <p className="muted">You see every word. The class sees a blank for each marked one. Up and Down arrow scroll the display.</p>}
            <div className="button-row">
              {button('Go back', back, { off: step === 0, title: 'Left arrow or Page Up' })}
              {button('Hide more', more, { primary: true, off: step >= steps.length, title: 'Right arrow or Page Down' })}
              {button('Show all', () => setStep(0), { off: step === 0 })}
              <span className="muted" role="status">{`Step ${step} of ${steps.length}`}</span>
            </div>
            <div className="button-row practice__foot">
              {withClass ? (
                <>
                  {button(presenting.blank ? 'Unblank' : 'Blank', presenting.toggleBlank, { title: 'Hide the display, or bring it back (B)' })}
                  {button('Finish', finish, { title: 'Put back what was on the display (Esc)' })}
                </>
              ) : (
                <>
                  {button('I knew it', () => answer(true), { off: !groups })}
                  {button('Not yet', () => answer(false), { off: !groups })}
                  {button('Practice with the class', begin, {
                    off: !presenting.presenting || !groups,
                    title: presenting.presenting ? 'Show this passage on the display' : 'Click Present first',
                  })}
                  {!presenting.presenting && <span className="muted">Click Present first to practice with the class.</span>}
                  <span className="practice__close">{button('Close', onClose)}</span>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
