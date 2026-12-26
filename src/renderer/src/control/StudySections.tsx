import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import { POPOUT_TITLES } from '../../../shared/popouts'
import { moveSection, stepSection, STUDY_SECTIONS, type StudySection } from '../../../shared/studyOrder'
import { Section, type SectionPopout } from './Section'

interface Props {
  order: StudySection[]
  /** A section was moved. */
  onOrder(order: StudySection[], moved: StudySection): void
  /** What each section holds; one without anything is not in the column. */
  body: Record<StudySection, ReactNode>
  className: Partial<Record<StudySection, string>>
  folded: Record<StudySection, boolean>
  onFold(section: StudySection, folded: boolean): void
  popout(section: StudySection): SectionPopout
}

type Side = 'before' | 'after'
const MENU_WIDTH = 270
const MENU_HEIGHT = 120

/** The Study column's sections. They are dragged by their names, or moved from the names' right-click menu. */
export function StudySections({ order, onOrder, body, className, folded, onFold, popout }: Props) {
  const [menu, setMenu] = useState<{ x: number; y: number; section: StudySection } | null>(null)
  const [drop, setDrop] = useState<{ on: StudySection; side: Side } | null>(null)
  const dragged = useRef<StudySection | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  /** How far each part was scrolled: the browser forgets it for whatever is moved. */
  const scrolled = useRef<[Element, number][]>([])
  const shown = order.filter(p => body[p])

  const reorder = (next: StudySection[] | null, moved: StudySection, from: Element) => {
    if (!next || next.join() === order.join()) return
    const column = from.closest('.panel')
    scrolled.current = column ? [column, ...column.querySelectorAll('*')].filter(e => e.scrollTop > 0).map(e => [e, e.scrollTop]) : []
    onOrder(next, moved)
  }
  useLayoutEffect(() => {
    for (const [el, top] of scrolled.current) el.scrollTop = top
    scrolled.current = []
  }, [order])

  useEffect(() => {
    if (!menu) return
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(null)
    }
    // Before the study window's own keys, so Esc only closes the menu.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      setMenu(null)
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [menu])

  const sideAt = (e: DragEvent): Side => {
    const box = e.currentTarget.getBoundingClientRect()
    return e.clientY < box.top + box.height / 2 ? 'before' : 'after'
  }
  const endDrag = () => {
    dragged.current = null
    setDrop(null)
  }
  const mover = (p: StudySection) => ({
    mark: drop?.on === p ? drop.side : null,
    head: {
      draggable: true,
      onDragStart: (e: DragEvent) => {
        dragged.current = p
        e.dataTransfer.effectAllowed = 'move'
      },
      onDragEnd: endDrag,
      onContextMenu: (e: ReactMouseEvent) => {
        e.preventDefault()
        setMenu({
          x: Math.min(e.clientX, Math.max(0, window.innerWidth - MENU_WIDTH)),
          y: Math.min(e.clientY, Math.max(0, window.innerHeight - MENU_HEIGHT)),
          section: p,
        })
      },
    },
    zone: {
      onDragOver: (e: DragEvent) => {
        if (!dragged.current) return
        e.preventDefault()
        const side = sideAt(e)
        // No line where dropping it would change nothing.
        const moves = moveSection(shown, dragged.current, p, side).join() !== shown.join()
        if (!moves) setDrop(null)
        else if (drop?.on !== p || drop.side !== side) setDrop({ on: p, side })
      },
      onDrop: (e: DragEvent) => {
        const moving = dragged.current
        if (!moving) return
        e.preventDefault()
        if (moveSection(shown, moving, p, sideAt(e)).join() !== shown.join()) reorder(moveSection(order, moving, p, sideAt(e)), moving, e.currentTarget)
        endDrag()
      },
    },
  })

  const item = (label: string, section: StudySection, next: StudySection[] | null) => (
    <button
      type="button"
      role="menuitem"
      disabled={!next || next.join() === order.join()}
      onClick={e => {
        setMenu(null)
        reorder(next, section, e.currentTarget)
      }}
    >
      {label}
    </button>
  )

  return (
    <>
      {shown.map(p => (
        <Section
          key={p}
          title={POPOUT_TITLES[p]}
          className={className[p]}
          folded={folded[p]}
          onFold={f => onFold(p, f)}
          popout={popout(p)}
          move={mover(p)}
        >
          {body[p]}
        </Section>
      ))}
      {menu && (
        <div className="context-menu" ref={menuRef} style={{ left: menu.x, top: menu.y }} role="menu">
          {item('Move up', menu.section, stepSection(order, shown, menu.section, -1))}
          {item('Move down', menu.section, stepSection(order, shown, menu.section, 1))}
          <div className="context-menu__sep" role="separator" />
          {item('Put sections back in the usual order', menu.section, [...STUDY_SECTIONS])}
        </div>
      )}
    </>
  )
}
