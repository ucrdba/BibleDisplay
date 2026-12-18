import type { ReactNode } from 'react'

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

interface Props {
  title: string
  className?: string
  folded: boolean
  onFold(folded: boolean): void
  popout?: SectionPopout
  children: ReactNode
}

const OPEN = '▾'
const FOLDED = '▸'
const POP_OUT = '⧉'

/** One folding part of a side column. Open sections share the column's height. */
export function Section({ title, className = '', folded, onFold, popout, children }: Props) {
  if (popout?.out) {
    return (
      <section className={`section section--popped ${className}`} aria-label={title}>
        <div className="section__popped">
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
    <section className={`section ${className}${folded ? '' : ' section--open'}`} aria-label={title}>
      <h3 className="section__head">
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
