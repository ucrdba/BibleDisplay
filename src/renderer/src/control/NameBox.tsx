import { useState, type KeyboardEvent } from 'react'
import './nameBox.css'

interface Props {
  /** The id of the list of matches. */
  id: string
  label: string
  /** The name of the list of matches. */
  matching: string
  /** Said when nothing matches. */
  none: string
  suggest(typed: string): { key: string; heading: string }[]
  onOpen(key: string): void
}

/** The box to type a name in, with the headings that match. */
export function NameBox({ id, label, matching, none, suggest, onOpen }: Props) {
  const [typed, setTyped] = useState('')
  const [active, setActive] = useState(0)
  const matches = suggest(typed)
  const set = (text: string) => {
    setTyped(text)
    setActive(0)
  }
  const open = (key: string) => {
    set('')
    onOpen(key)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (step === undefined && e.key !== 'Enter' && e.key !== 'Escape') return
    // Shift+Esc goes to the verse box.
    if (e.ctrlKey || (e.shiftKey && e.key === 'Escape')) return
    e.preventDefault()
    e.stopPropagation()
    if (step !== undefined) setActive(a => Math.min(matches.length - 1, Math.max(0, typed && matches.length ? a + step : 0)))
    else if (e.key === 'Escape') set('')
    else if (matches[active]) open(matches[active].key)
  }
  return (
    <div className="name-box">
      <input
        type="text"
        role="combobox"
        aria-label={label}
        aria-expanded={matches.length > 0}
        aria-controls={id}
        placeholder={label}
        value={typed}
        onChange={e => set(e.target.value)}
        onKeyDown={onKeyDown}
      />
      {typed.trim() !== '' &&
        (matches.length > 0 ? (
          <ul id={id} className="name-box__matches" role="listbox" aria-label={matching}>
            {matches.map((m, i) => (
              <li key={m.key} role="option" aria-selected={i === active} onMouseDown={e => e.preventDefault()} onClick={() => open(m.key)}>
                {m.heading}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">{none}</p>
        ))}
    </div>
  )
}
