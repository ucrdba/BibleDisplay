import type { ReactNode } from 'react'

interface Props {
  title: string
  className?: string
  folded: boolean
  onFold(folded: boolean): void
  children: ReactNode
}

const OPEN = '\u25be'
const FOLDED = '\u25b8'

/** One folding part of a side column. Open sections share the column's height. */
export function Section({ title, className = '', folded, onFold, children }: Props) {
  return (
    <section className={`section ${className}${folded ? '' : ' section--open'}`} aria-label={title}>
      <h3 className="section__head">
        <button type="button" aria-expanded={!folded} onClick={() => onFold(!folded)}>
          {folded ? FOLDED : OPEN} {title}
        </button>
      </h3>
      {!folded && <div className="section__body">{children}</div>}
    </section>
  )
}
