import { useRef, type ReactNode } from 'react'

/** Moving less than this between press and release is still a click. */
const DRAG_PX = 4

const isSelected = (el: Element) => {
  const s = el.ownerDocument.defaultView?.getSelection()
  return !!s && !s.isCollapsed && s.getRangeAt(0).intersectsNode(el)
}

/** A verse in a list that opens when clicked. Not a <button>: its text could not be dragged over to copy it. */
export function VerseLink({ className, title, onOpen, children }: { className: string; title?: string; onOpen(): void; children: ReactNode }) {
  const pressed = useRef({ x: 0, y: 0 })
  return (
    <div
      role="button"
      tabIndex={0}
      className={className}
      title={title}
      onMouseDown={e => (pressed.current = { x: e.clientX, y: e.clientY })}
      onClick={e => {
        // Inside another link (a reference in a note), the click is only this one's.
        e.stopPropagation()
        // The end of a drag over this text was to select it, not to open it. Text selected earlier (Copy all) does not count.
        const moved = Math.hypot(e.clientX - pressed.current.x, e.clientY - pressed.current.y) >= DRAG_PX
        if (!(moved && isSelected(e.currentTarget))) onOpen()
      }}
      onKeyDown={e => {
        if (e.ctrlKey || (e.key !== 'Enter' && e.key !== ' ')) return
        e.preventDefault()
        e.stopPropagation()
        onOpen()
      }}
    >
      {children}
    </div>
  )
}
