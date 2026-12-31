import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import type { KeptLesson } from '../../../shared/lesson'
import { zoomOf } from './ctrlWheel'
import type { ClickMods } from './SelectableList'
import { usePanelWindow } from './panelWindow'
import { SLIDE_FILES } from './useSlidesFromFile'

export interface LessonListProps {
  kept: KeptLesson | null
  labels: string[]
  problems: (string | null)[]
  current: number | null
  selected: number[]
  error: string | null
  asking: string | null
  onClick(index: number, mods: ClickMods): void
  onContext(index: number): void
  onDelete(): void
  onMove(from: number, to: number): void
  onNote(index: number | null, note: string): void
  onRename(title: string): void
  onNew(): void
  onOpen(): void
  onSave(): void
  onSaveAs(): void
  onExport(): void
  onHandout(): void
  onAnswer(answer: 'save' | 'discard' | 'cancel'): void
  onNewSlide(): void
  onEditSlide(index: number): void
  onSlideFiles(files: File[]): void
  /** What Add slides from a file is doing, or null. */
  slideProgress: string | null
  onCancelSlides(): void
}

/**
 * A text box edited in place: Enter keeps, Esc cancels. A multiline box (notes) takes Shift+Enter as a new line.
 * Keeping the text unchanged gives null, as Esc does, so nothing is marked unsaved. Its keys never reach the study window's shortcuts.
 */
function InlineEdit(props: { value: string; label: string; multiline?: boolean; onDone(text: string | null): void }) {
  const { value, label, multiline, onDone } = props
  const [text, setText] = useState(value)
  // Enter or Esc, then the blur that follows, must finish only once.
  const done = useRef(false)
  const finish = (result: string | null) => {
    if (done.current) return
    done.current = true
    onDone(result === value ? null : result)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    // Shift+Esc goes to the verse box, and leaving this box keeps what was typed.
    if (e.shiftKey && e.key === 'Escape') return
    e.stopPropagation()
    if (e.key === 'Enter' && !(multiline && e.shiftKey)) {
      e.preventDefault()
      finish(text)
    } else if (e.key === 'Escape') finish(null)
  }
  const common = {
    className: 'lesson__edit',
    'aria-label': label,
    autoFocus: true,
    value: text,
    onKeyDown,
    onBlur: () => finish(text),
  }
  return multiline ? (
    <textarea {...common} rows={Math.max(2, text.split('\n').length)} onChange={e => setText(e.target.value)} />
  ) : (
    <input {...common} onChange={e => setText(e.target.value)} />
  )
}

/** The Lesson tab: the open lesson's steps, the file buttons, and the save-changes question. */
export function LessonList(p: LessonListProps) {
  const win = usePanelWindow()
  const [renaming, setRenaming] = useState(false)
  // The note being edited: a step index, 'opening', or null.
  const [editing, setEditing] = useState<number | 'opening' | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; index: number } | null>(null)
  const dragFrom = useRef<number | null>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const steps = p.kept?.lesson.steps ?? []

  // The step being taught stays in view.
  useEffect(() => {
    if (p.current === null) return
    listRef.current?.children[p.current]?.scrollIntoView?.({ block: 'nearest' })
  }, [p.current])

  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    win.addEventListener('mousedown', close)
    return () => win.removeEventListener('mousedown', close)
  }, [menu, win])

  const finishNote = (index: number | null, text: string | null) => {
    setEditing(null)
    if (text !== null) p.onNote(index, text)
  }
  const openMenu = (e: MouseEvent, index: number) => {
    e.preventDefault()
    p.onContext(index)
    // The menu is inside the section, so it is enlarged with it.
    const zoom = zoomOf(e.currentTarget)
    setMenu({ x: e.clientX / zoom, y: e.clientY / zoom, index })
  }
  const onListKey = (e: KeyboardEvent) => {
    if (e.key === 'Delete' && p.selected.length > 0) {
      e.preventDefault()
      p.onDelete()
    }
  }

  return (
    <section className="list lesson">
      <div className="lesson__head">
        {renaming && p.kept ? (
          <InlineEdit
            value={p.kept.lesson.title}
            label="Lesson title"
            onDone={t => {
              setRenaming(false)
              if (t !== null) p.onRename(t)
            }}
          />
        ) : (
          <h3 className="panel__title lesson__title" title="Double-click to rename" onDoubleClick={() => p.kept && setRenaming(true)}>
            {p.kept ? p.kept.lesson.title : 'Lesson'}
            {p.kept?.dirty && <span className="lesson__dirty"> •</span>}
          </h3>
        )}
      </div>
      {p.asking !== null ? (
        <div className="button-row confirm-row">
          <span>{`Save changes to "${p.asking}"?`}</span>
          <button type="button" className="btn" onClick={() => p.onAnswer('save')}>
            Save
          </button>
          <button type="button" className="btn" onClick={() => p.onAnswer('discard')}>
            Don't save
          </button>
          <button type="button" className="btn" onClick={() => p.onAnswer('cancel')}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="button-row lesson__buttons">
          <button type="button" className="btn" onClick={p.onNew}>
            New
          </button>
          <button type="button" className="btn" onClick={p.onOpen}>
            Open…
          </button>
          <button type="button" className="btn" disabled={!p.kept} onClick={p.onSave}>
            Save
          </button>
          <button type="button" className="btn" disabled={!p.kept} onClick={p.onSaveAs}>
            Save As…
          </button>
          <button type="button" className="btn" disabled={steps.length === 0} onClick={p.onExport}>
            Export…
          </button>
          <button type="button" className="btn" disabled={steps.length === 0} onClick={p.onHandout}>
            Handout…
          </button>
        </div>
      )}
      {p.asking === null && (
        <div className="button-row lesson__buttons">
          {p.slideProgress !== null ? (
            <>
              <span role="status">{p.slideProgress}</span>
              <button type="button" className="btn" onClick={p.onCancelSlides}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn" onClick={p.onNewSlide}>
                New slide…
              </button>
              <button type="button" className="btn" title="A PDF, or pictures: each page or picture becomes a step" onClick={() => fileRef.current?.click()}>
                Add slides from a file…
              </button>
            </>
          )}
          <input
            ref={fileRef}
            type="file"
            hidden
            multiple
            accept={SLIDE_FILES}
            aria-label="Slide files"
            onChange={e => {
              p.onSlideFiles([...(e.target.files ?? [])])
              e.target.value = ''
            }}
          />
        </div>
      )}
      {p.error && <p className="error-text">{p.error}</p>}
      {!p.kept ? (
        <p className="muted">
          No lesson open. Click <strong>New</strong> or <strong>Open…</strong>, or use <strong>Add to lesson</strong> while you
          read.
        </p>
      ) : (
        <>
          {editing === 'opening' ? (
            <InlineEdit value={p.kept.lesson.opening} label="Lesson note" multiline onDone={t => finishNote(null, t)} />
          ) : (
            p.kept.lesson.opening && (
              <p className="lesson__opening muted" title="Click to edit" onClick={() => setEditing('opening')}>
                {p.kept.lesson.opening}
              </p>
            )
          )}
          <ol className="selectable lesson__steps" ref={listRef} tabIndex={0} role="listbox" aria-multiselectable="true" onKeyDown={onListKey}>
            {steps.map((s, i) => {
              const cls = ['lesson-step', p.selected.includes(i) && 'is-selected', p.current === i && 'is-current'].filter(Boolean).join(' ')
              return (
                <li
                  key={i}
                  className={cls}
                  role="option"
                  aria-selected={p.selected.includes(i)}
                  draggable={editing !== i}
                  onDragStart={() => (dragFrom.current = i)}
                  onDragOver={e => e.preventDefault()}
                  onDrop={() => {
                    if (dragFrom.current !== null && dragFrom.current !== i) p.onMove(dragFrom.current, i)
                    dragFrom.current = null
                  }}
                >
                  <button
                    type="button"
                    className="link-btn lesson-step__open"
                    onClick={e => p.onClick(i, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey })}
                    onContextMenu={e => openMenu(e, i)}
                  >
                    <span className="lesson-step__num">{i + 1}.</span> {s.kind === 'map' && '🗺 '}
                    {s.kind === 'slide' && '▭ '}
                    {p.labels[i]}
                  </button>
                  {p.problems[i] && (
                    <span className="warn" title={p.problems[i] ?? undefined}>
                      ⚠
                    </span>
                  )}
                  {editing === i ? (
                    <InlineEdit value={s.note} label="Step note" multiline onDone={t => finishNote(i, t)} />
                  ) : (
                    s.note && (
                      <span className="lesson-step__note muted" title="Click to edit" onClick={() => setEditing(i)}>
                        {s.note}
                      </span>
                    )
                  )}
                </li>
              )
            })}
          </ol>
        </>
      )}
      {menu && (
        <div
          className="context-menu"
          style={{ left: menu.x, top: menu.y }}
          role="menu"
          onMouseDown={e => e.stopPropagation()}
          onKeyDown={e => {
            // Esc closes the menu and goes no further (it would clear the verses).
            if (e.key !== 'Escape') return
            e.preventDefault()
            e.stopPropagation()
            setMenu(null)
          }}
        >
          <button
            type="button"
            role="menuitem"
            autoFocus
            onClick={() => {
              setEditing(menu.index)
              setMenu(null)
            }}
          >
            {steps[menu.index]?.note ? 'Edit note' : 'Add note'}
          </button>
          {steps[menu.index]?.kind === 'slide' && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenu(null)
                p.onEditSlide(menu.index)
              }}
            >
              Edit slide…
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenu(null)
              p.onDelete()
            }}
          >
            Delete
          </button>
        </div>
      )}
    </section>
  )
}
