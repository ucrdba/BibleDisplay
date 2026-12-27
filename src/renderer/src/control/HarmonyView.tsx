import { useEffect, useRef, type MouseEvent, type RefObject } from 'react'
import { bookById } from '../../../shared/books'
import { columnGroups, stepEntry, type HarmonyAccount } from '../../../shared/harmony'
import type { ReadingText, Theme } from '../../../shared/studyPrefs'
import type { VersePoint } from '../../../shared/strongs'
import type { VerseRange } from '../../../shared/types'
import { setHighlight } from '../verse/highlights'
import { ReadingView } from './ReadingView'
import { verseTextRange } from './selection'
import type { HarmonyTab } from './useHarmonyTab'
import { wordUnder } from './wordUnder'
import './harmony.css'

interface Props {
  tab: HarmonyTab
  text: ReadingText
  theme: Theme
  scrollerRef: RefObject<HTMLDivElement | null>
  strongsEnabled: boolean
  strongsMark: VerseRange | null
  onLookup(p: VersePoint): void
  /** Opens an account's chapter in the text. */
  onAccount(account: HarmonyAccount): void
}

/** The open event in the reading pane: what each Gospel tells, side by side. */
export function HarmonyView({ tab, text, theme, scrollerRef, strongsEnabled, strongsMark, onLookup, onAccount }: Props) {
  const { entry, shown, hidden, failed } = tab
  const verses = shown?.groups.flatMap(g => g.verses) ?? []
  const lastId = useRef<string | null>(null)

  // Another event starts at the top; a tick does not move the text.
  useEffect(() => {
    if (!shown || lastId.current === entry?.id) return
    lastId.current = entry?.id ?? null
    scrollerRef.current?.scrollTo({ top: 0, left: 0 })
  }, [entry?.id, shown])

  useEffect(() => {
    const el = scrollerRef.current
    const m = strongsMark
    setHighlight('strongs-current', el && m ? verseTextRange(el, `${m.bookId}.${m.chapter}.${m.verse}`, m.start, m.end) : null)
  }, [strongsMark, shown, text, theme])
  useEffect(() => () => {
    setHighlight('strongs-hover', null)
    setHighlight('strongs-current', null)
  }, [])

  if (!entry) return null
  const before = stepEntry(entry, -1)
  const after = stepEntry(entry, 1)

  const move = (e: MouseEvent) => {
    const el = scrollerRef.current
    if (!strongsEnabled || !el) return
    const hit = wordUnder(el, verses, e.clientX, e.clientY)
    setHighlight('strongs-hover', hit?.tagged ? hit.range : null)
    el.style.cursor = hit?.tagged ? 'pointer' : ''
  }
  // A click (no text dragged) looks up the word under the pointer.
  const up = (e: MouseEvent) => {
    if (e.button !== 0 || !(window.getSelection()?.isCollapsed ?? true)) return
    const hit = wordUnder(scrollerRef.current, verses, e.clientX, e.clientY)
    if (hit) onLookup(hit.p)
  }

  return (
    <div className="harmony-view">
      <div className="harmony-view__bar">
        <button type="button" className="btn" title={before?.title} disabled={!before} onClick={() => before && tab.open(before.id)}>
          ‹ Previous event
        </button>
        <h2 className="harmony-view__title">{entry.title}</h2>
        <button type="button" className="btn" title={after?.title} disabled={!after} onClick={() => after && tab.open(after.id)}>
          Next event ›
        </button>
      </div>
      {entry.accounts.length > 1 && (
        <div className="harmony-view__ticks" role="group" aria-label="Accounts to show">
          {entry.accounts.map(a => {
            const on = !hidden.has(a.bookId)
            return (
              <label key={a.bookId}>
                <input type="checkbox" checked={on} disabled={on && hidden.size === entry.accounts.length - 1} onChange={() => tab.toggle(a.bookId)} />
                {bookById(a.bookId).name}
              </label>
            )
          })}
        </div>
      )}
      <div className="harmony-view__scroll" ref={scrollerRef} onMouseMove={move} onMouseUp={up} onMouseLeave={() => setHighlight('strongs-hover', null)}>
        {failed ? (
          <p className="error-text" role="alert">
            Couldn&apos;t load the accounts.{' '}
            <button type="button" className="btn" onClick={tab.reload}>
              Retry
            </button>
          </p>
        ) : (
          shown && (
            <div className="harmony-view__columns">
              {columnGroups(shown.groups, shown.columns).map(({ label, groups }) => (
                <section className="harmony-view__account" key={label} aria-label={label}>
                  <h3>
                    <button type="button" className="link-btn" title="Open this chapter" onClick={() => onAccount(entry.accounts.find(a => a.label === label)!)}>
                      {label}
                    </button>
                  </h3>
                  <ReadingView groups={groups} text={text} theme={theme} marked={[]} headings={false} onVerseNumber={v => onAccount({ bookId: v.bookId, label, verses: 1, spans: [[v.chapter, v.verse, v.chapter, v.verse]] })} />
                </section>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  )
}
