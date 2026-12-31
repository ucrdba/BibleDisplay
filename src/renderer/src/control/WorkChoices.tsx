import { createContext, useContext, useState, type MouseEvent } from 'react'
import type { WorkButtons } from '../../../shared/studyPrefs'
import { zoomOf } from './ctrlWheel'
import { usePanelWindow } from './panelWindow'
import { SectionMenu } from './SectionMenu'

export interface Choice {
  label: string
  title?: string
  disabled?: boolean
  /** Stands out among the buttons. */
  primary?: boolean
  onClick(): void
}

/** How My Work shows its choices, from Settings. */
export const WorkButtonsContext = createContext<WorkButtons>('buttons')

/** Items of a menu. Each closes the menu and then does its work. */
export function MenuItems({ choices, focus, close }: { choices: Choice[]; focus?: string; close(): void }) {
  return choices.map(c => (
    <button
      key={c.label}
      type="button"
      role="menuitem"
      title={c.title}
      autoFocus={c.label === focus && !c.disabled}
      disabled={c.disabled}
      onClick={() => {
        close()
        c.onClick()
      }}
    >
      {c.label}
    </button>
  ))
}

interface Props {
  /** In groups, with a line between them in the menu. */
  groups: Choice[][]
  /** The label of the one that is the button itself when the others are in the menu. */
  main: string
  /** What the arrow is for, in words. */
  more: string
  /** About how tall the menu is, to keep it in the window and off the button. */
  menuHeight: number
  /** As buttons, each group has a line of its own. */
  rows?: boolean
  /** Smaller buttons, for a tab with little room. */
  small?: boolean
}

/** What a tab of My Work can do: a row of buttons, or one button with an arrow that opens a menu of them all. */
export function WorkChoices(props: Props) {
  const { groups, rows, small } = props
  if (useContext(WorkButtonsContext) === 'menu') return <SplitButton {...props} />
  return (rows ? groups : [groups.flat()]).map(row => (
    <div className="button-row" key={row[0].label}>
      {row.map(c => (
        <button key={c.label} type="button" className={`btn${small ? ' btn--small' : ''}${c.primary ? ' btn--primary' : ''}`} title={c.title} disabled={c.disabled} onClick={c.onClick}>
          {c.label}
        </button>
      ))}
    </div>
  ))
}

function SplitButton({ groups, main, more, menuHeight }: Props) {
  const win = usePanelWindow()
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const close = () => setMenu(null)
  const all = groups.flat()
  const first = all.find(c => c.label === main)!
  // Ready for Enter: the main one, or the first that can be used.
  const focus = first.disabled ? all.find(c => !c.disabled)?.label : main

  const toggle = (e: MouseEvent) => {
    if (menu) return close()
    const { left, top, bottom } = e.currentTarget.parentElement!.getBoundingClientRect()
    // The menu is inside the section, so it is enlarged with it.
    const zoom = zoomOf(e.currentTarget)
    const height = menuHeight * zoom
    // Under the button; above it when only there is room.
    const y = bottom + height <= win.innerHeight || top < height ? Math.min(bottom, Math.max(0, win.innerHeight - height)) : top - height
    setMenu({ x: left / zoom, y: y / zoom })
  }

  return (
    <div className="button-row">
      <span className="split-btn">
        <button type="button" className="btn" title={first.title} disabled={first.disabled} onClick={first.onClick}>
          {main}
        </button>
        <button
          type="button"
          className="btn"
          aria-label={more}
          title={more}
          aria-haspopup="menu"
          aria-expanded={menu !== null}
          // Not also a click outside the menu, which would close it just before this opens it again.
          onMouseDown={e => e.stopPropagation()}
          onClick={toggle}
        >
          ▾
        </button>
      </span>
      {menu && (
        <SectionMenu x={menu.x} y={menu.y} height={menuHeight} onClose={close}>
          {groups.map((g, i) => (
            <div key={g[0].label} role="none">
              {i > 0 && <div className="context-menu__sep" />}
              <MenuItems choices={g} focus={focus} close={close} />
            </div>
          ))}
        </SectionMenu>
      )}
    </div>
  )
}
