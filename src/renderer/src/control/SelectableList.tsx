import type { KeyboardEvent } from 'react'

export interface ClickMods {
  ctrl: boolean
  shift: boolean
}

interface Props {
  items: string[]
  selected: number[]
  problems?: (string | null)[]
  onClick(index: number, mods: ClickMods): void
  /** A right-click on a row. The menu is the owner's. */
  onContext(index: number): void
  onDelete(): void
}

export function SelectableList({ items, selected, problems, onClick, onContext, onDelete }: Props) {
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Delete' && selected.length > 0) {
      e.preventDefault()
      onDelete()
    }
  }

  return (
    <ul className="selectable" tabIndex={0} role="listbox" aria-multiselectable="true" onKeyDown={onKeyDown}>
      {items.map((item, i) => {
        const isSel = selected.includes(i)
        return (
          <li key={i} role="option" aria-selected={isSel}>
            <button
              type="button"
              className={isSel ? 'link-btn is-active' : 'link-btn'}
              title={`Show ${item}`}
              onClick={e => onClick(i, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey })}
              onContextMenu={() => onContext(i)}
            >
              {item}
            </button>
            {problems?.[i] && (
              <span className="warn" title={problems[i] ?? undefined}>
                ⚠
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
