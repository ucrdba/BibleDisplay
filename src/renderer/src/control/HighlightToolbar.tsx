import { useState } from 'react'
import type { WordMarkKind } from '../../../shared/types'
import { HIGHLIGHT_COLORS } from './ColorField'

const MARKS: { kind: WordMarkKind; letter: string; name: string; keys: string }[] = [
  { kind: 'bold', letter: 'B', name: 'Bold', keys: 'Ctrl+B' },
  { kind: 'underline', letter: 'U', name: 'Underline', keys: 'Ctrl+U' },
]

interface Props {
  x: number
  y: number
  /** The marks all the chosen words have. */
  marked: Record<WordMarkKind, boolean>
  onMark(kind: WordMarkKind): void
  onHighlight(color: string): void
  onRemove(): void
  onClose(): void
}

export function HighlightToolbar({ x, y, marked, onMark, onHighlight, onRemove, onClose }: Props) {
  const [custom, setCustom] = useState('#ffd84a')
  return (
    <div
      className="hl-toolbar"
      role="toolbar"
      aria-label="Highlight selected words"
      style={{ left: x, top: y }}
      onKeyDown={e => {
        if (e.key === 'Escape') {
          e.preventDefault()
          onClose()
        }
      }}
    >
      {MARKS.map(m => (
        <button
          key={m.kind}
          type="button"
          className={`btn hl-toolbar__mark word-${m.kind}${marked[m.kind] ? ' btn--active' : ''}`}
          title={`${m.name} (${m.keys})`}
          aria-label={m.name}
          aria-pressed={marked[m.kind]}
          onMouseDown={e => e.preventDefault()}
          onClick={() => onMark(m.kind)}
        >
          {m.letter}
        </button>
      ))}
      {HIGHLIGHT_COLORS.map(color => (
        <button
          key={color}
          type="button"
          className="swatch"
          style={{ background: color }}
          title={color}
          aria-label={`Highlight ${color}`}
          onMouseDown={e => e.preventDefault()}
          onClick={() => onHighlight(color)}
        />
      ))}
      <input type="color" value={custom} title="Custom color" aria-label="Custom color" onChange={e => setCustom(e.target.value)} />
      <button type="button" className="btn" onMouseDown={e => e.preventDefault()} onClick={() => onHighlight(custom)}>
        Apply color
      </button>
      <button type="button" className="btn" onMouseDown={e => e.preventDefault()} title="Take the color, bold and underline off these words" onClick={onRemove}>
        Remove all
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label="Close"
        onMouseDown={e => e.preventDefault()}
        onClick={onClose}
      >
        ✕
      </button>
    </div>
  )
}
