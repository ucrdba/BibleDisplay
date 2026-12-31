import { useLayoutEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { POPOUT_TITLES, type PopoutPanel } from '../../../shared/popouts'
import { moveSection, stepSection } from '../../../shared/studyOrder'
import { Section, type SectionPopout } from './Section'
import type { SectionSize } from './SectionBody'

interface Props<T extends PopoutPanel> {
  /** The column's sections in their usual order. */
  usual: readonly T[]
  order: T[]
  /** A section was moved. */
  onOrder(order: T[], moved: T): void
  /** What each section holds; one without anything is not in the column. */
  body: Record<T, ReactNode>
  className: Partial<Record<T, string>>
  folded: Record<T, boolean>
  onFold(section: T, folded: boolean): void
  popout(section: T): SectionPopout
  /** The size of a section's text; undefined when it cannot be changed. */
  size(section: T): SectionSize | undefined
}

type Side = 'before' | 'after'

/** A side column's sections. They are dragged by their names, or moved from the names' right-click menu. */
export function ColumnSections<T extends PopoutPanel>({ usual, order, onOrder, body, className, folded, onFold, popout, size }: Props<T>) {
  const [drop, setDrop] = useState<{ on: T; side: Side } | null>(null)
  const dragged = useRef<T | null>(null)
  /** How far each part was scrolled: the browser forgets it for whatever is moved. */
  const scrolled = useRef<[Element, number][]>([])
  const shown = order.filter(p => body[p])

  const reorder = (next: T[] | null, moved: T, from: Element) => {
    if (!next || next.join() === order.join()) return
    const column = from.closest('.panel')
    scrolled.current = column ? [column, ...column.querySelectorAll('*')].filter(e => e.scrollTop > 0).map(e => [e, e.scrollTop]) : []
    onOrder(next, moved)
  }
  useLayoutEffect(() => {
    for (const [el, top] of scrolled.current) el.scrollTop = top
    scrolled.current = []
  }, [order])

  const sideAt = (e: DragEvent): Side => {
    const box = e.currentTarget.getBoundingClientRect()
    return e.clientY < box.top + box.height / 2 ? 'before' : 'after'
  }
  const endDrag = () => {
    dragged.current = null
    setDrop(null)
  }
  const item = (label: string, section: T, next: T[] | null, close: () => void) => (
    <button
      type="button"
      role="menuitem"
      disabled={!next || next.join() === order.join()}
      onClick={e => {
        close()
        reorder(next, section, e.currentTarget)
      }}
    >
      {label}
    </button>
  )
  const mover = (p: T) => ({
    menu: (close: () => void) => (
      <>
        {item('Move up', p, stepSection(order, shown, p, -1), close)}
        {item('Move down', p, stepSection(order, shown, p, 1), close)}
        <div className="context-menu__sep" role="separator" />
        {item('Put sections back in the usual order', p, [...usual], close)}
      </>
    ),
    mark: drop?.on === p ? drop.side : null,
    head: {
      draggable: true,
      onDragStart: (e: DragEvent) => {
        dragged.current = p
        e.dataTransfer.effectAllowed = 'move'
      },
      onDragEnd: endDrag,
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
          size={size(p)}
        >
          {body[p]}
        </Section>
      ))}
    </>
  )
}
