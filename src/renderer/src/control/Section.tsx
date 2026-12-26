import type { DragEventHandler, MouseEventHandler, ReactNode } from 'react'

/** How a section that can open in its own window offers it. */
export interface SectionPopout {
  /** It is in its own window now. */
  out: boolean
  /** Its window could not be opened just now. */
  failed: boolean
  onPopOut(): void
  onShow(): void
  onBringBack(): void
}

/** How a section that can be moved is dragged and dropped on. */
export interface SectionMove {
  /** Where the dragged section would land: a line above or below this one. */
  mark: 'before' | 'after' | null
  /** On its name. */
  head: { draggable: boolean; onDragStart: DragEventHandler; onDragEnd: DragEventHandler; onContextMenu: MouseEventHandler }
  /** On all of it. */
  zone: { onDragOver: DragEventHandler; onDrop: DragEventHandler }
}

interface Props {
  title: string
  className?: string
  folded: boolean
  onFold(folded: boolean): void
  popout?: SectionPopout
  move?: SectionMove
  children: ReactNode
}

const OPEN = '▾'
const FOLDED = '▸'
const POP_OUT = '⧉'

/** One folding part of a side column. Open sections share the column's height. */
export function Section({ title, className = '', folded, onFold, popout, move, children }: Props) {
  const mark = move?.mark ? ` is-drop-${move.mark}` : ''
  if (popout?.out) {
    return (
      <section className={`section section--popped ${className}${mark}`} aria-label={title} {...move?.zone}>
        <div className="section__popped" {...move?.head}>
          <span className="section__popped-title">{title}</span>
          <span className="section__popped-note">In its own window</span>
          <button type="button" className="btn" onClick={popout.onShow}>
            Show
          </button>
          <button type="button" className="btn" onClick={popout.onBringBack}>
            Bring back
          </button>
        </div>
      </section>
    )
  }
  return (
    <section className={`section ${className}${folded ? '' : ' section--open'}${mark}`} aria-label={title} {...move?.zone}>
      <h3 className="section__head" {...move?.head}>
        <button type="button" aria-expanded={!folded} onClick={() => onFold(!folded)}>
          {folded ? FOLDED : OPEN} {title}
        </button>
        {popout && (
          <button type="button" className="section__popout" title="Pop out" aria-label={`Pop out ${title}`} onClick={popout.onPopOut}>
            {POP_OUT}
          </button>
        )}
      </h3>
      {popout?.failed && (
        <p className="section__note" role="alert">
          Couldn&apos;t open a separate window.
        </p>
      )}
      {!folded && <div className="section__body">{children}</div>}
    </section>
  )
}
