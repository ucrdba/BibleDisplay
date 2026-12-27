import type { ReactNode } from 'react'

interface Props {
  /** Which edge of the window the panel sits against; its arrows point outward to hide. */
  side: 'left' | 'right'
  /** Used in the tooltips: "Hide <label>" / "Show <label>". */
  label: string
  className: string
  collapsed: boolean
  onToggle(): void
  /** Left out when the column has no sections to roll up. */
  roll?: { rolled: boolean; onRoll(): void }
  children: ReactNode
}

const LEFT = '\u00ab'
const RIGHT = '\u00bb'

export function SidePanel({ side, label, className, collapsed, onToggle, roll, children }: Props) {
  const hideArrow = side === 'right' ? RIGHT : LEFT
  const showArrow = side === 'right' ? LEFT : RIGHT
  return (
    <aside className={`panel ${className}${collapsed ? ' panel--collapsed' : ''}`}>
      <div className="panel__head">
        <button
          type="button"
          className="btn panel__toggle"
          title={`${collapsed ? 'Show' : 'Hide'} ${label}`}
          aria-expanded={!collapsed}
          onClick={onToggle}
        >
          {collapsed ? showArrow : hideArrow}
        </button>
        {!collapsed && roll && (
          <button
            type="button"
            className="btn panel__roll"
            title={roll.rolled ? `Open the sections of ${label} that were open` : `Fold every section of ${label} to its name`}
            onClick={roll.onRoll}
          >
            {roll.rolled ? 'Open again' : 'Roll up all'}
          </button>
        )}
        <h2 className="panel__name">{label}</h2>
      </div>
      {!collapsed && children}
    </aside>
  )
}
