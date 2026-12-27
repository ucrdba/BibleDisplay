import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { type ComparePrefs, type TranslationInfo } from '../../../shared/compare'
import './compare.css'

interface Props {
  infos: TranslationInfo[]
  prefs: ComparePrefs
  onPrefs(prefs: ComparePrefs): void
  /** Opens the list of verses not in a translation. */
  onMissing(): void
}

/** The Compare button above the text, and its menu of translations. */
export function CompareMenu({ infos, prefs, onPrefs, onMissing }: Props) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  // Where the pane is too narrow for the menu to go to the left of the button, it goes to the right.
  const [toRight, setToRight] = useState(false)
  useLayoutEffect(() => {
    const pane = root.current?.closest('.reading-pane')
    if (!open || !popup.current || !pane) setToRight(false)
    else if (popup.current.getBoundingClientRect().left < pane.getBoundingClientRect().left) setToRight(true)
  }, [open])
  const ticked = infos.filter(i => prefs.ids.includes(i.id))

  useEffect(() => {
    if (!open) return
    // Runs before the study window's own key handler, so Esc only closes this.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
    }
    const onDown = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', onKey, true)
    document.addEventListener('pointerdown', onDown, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('pointerdown', onDown, true)
    }
  }, [open])

  const showing = prefs.on && ticked.length > 0
  const label = showing ? `Compare: ${ticked.map(i => i.short).join(', ')}` : 'Compare'
  return (
    <div className="compare-menu" ref={root}>
      <button
        type="button"
        className={`btn compare-menu__button${showing ? ' btn--primary' : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={showing ? label : 'Read other translations beside the King James Version'}
        onClick={() => setOpen(o => !o)}
      >
        {label} ▾
      </button>
      {open && (
        <div className={`compare-menu__popup${toRight ? ' compare-menu__popup--right' : ''}`} ref={popup} role="dialog" aria-label="Compare translations">
          <label title={ticked.length > 0 ? 'Hides them all, or brings back the ones ticked below' : 'Tick a translation below'}>
            <input type="checkbox" checked={showing} disabled={ticked.length === 0} onChange={e => onPrefs({ ...prefs, on: e.target.checked })} /> Show
            other translations
          </label>
          <hr />
          {infos.map(i => (
            <label key={i.id} title={`${i.name}. ${i.terms}`}>
              <input
                type="checkbox"
                checked={prefs.ids.includes(i.id)}
                // Ticking one is asking to see it.
                onChange={e =>
                  onPrefs(e.target.checked ? { ...prefs, on: true, ids: [...prefs.ids, i.id] } : { ...prefs, ids: prefs.ids.filter(id => id !== i.id) })
                }
              />{' '}
              {i.name}
            </label>
          ))}
          <hr />
          <label>
            <input type="checkbox" checked={prefs.classSees} onChange={e => onPrefs({ ...prefs, classSees: e.target.checked })} /> The class sees
            them too
          </label>
          <hr />
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              setOpen(false)
              onMissing()
            }}
          >
            Verses not in a translation…
          </button>
        </div>
      )}
    </div>
  )
}
