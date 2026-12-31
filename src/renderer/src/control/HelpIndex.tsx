import { useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

/** What a heading is filed under: "The window" under W. */
const filedAs = (name: string) => name.replace(/^The /, '')

/** Every subject in Help (the h3 headings beside it), in alphabetical order. It stays at the top while Help scrolls, and folds when one is chosen. */
export function HelpIndex({ onReleaseNotes }: { onReleaseNotes(): void }) {
  const nav = useRef<HTMLElement>(null)
  const [open, setOpen] = useState(true)
  const [subjects, setSubjects] = useState<{ name: string; heading: HTMLElement | null }[]>([])
  useLayoutEffect(() => {
    const headings = [...(nav.current?.parentElement?.querySelectorAll('h3') ?? [])].map(heading => ({ name: heading.textContent ?? '', heading }))
    setSubjects([...headings, { name: 'Release notes', heading: null }].sort((a, b) => filedAs(a.name).localeCompare(filedAs(b.name))))
  }, [])
  const go = (heading: HTMLElement | null) => {
    // Folded first, so the heading is measured where it will be.
    flushSync(() => setOpen(false))
    if (!heading) return onReleaseNotes()
    const fold = heading.closest('details')
    if (fold) fold.open = true
    heading.scrollIntoView({ block: 'start' })
    // The Tab key goes on from here.
    heading.tabIndex = -1
    heading.focus({ preventScroll: true })
  }
  return (
    <nav ref={nav} className="help-index" aria-label="Help index" data-screen-only>
      <button type="button" className="help-index__toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span aria-hidden="true">{open ? '▾' : '▸'}</span> Index
      </button>
      <ul hidden={!open}>
        {subjects.map(s => (
          <li key={s.name}>
            <button type="button" className="link-btn" onClick={() => go(s.heading)}>
              {s.name}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
