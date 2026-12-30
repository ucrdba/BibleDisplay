import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent } from 'react'
import { hasContent, normalizeSlide, revealCount, toDisplaySlide, type SlideLayout, type SlideStep } from '../../../shared/slides'
import type { Styles } from '../../../shared/styles'
import type { DisplayInfo } from '../../../shared/types'
import { SlideView, SMALL_TEXT } from '../verse/SlideView'
import './slideWindow.css'
import { keepPicture, PICTURE_FILES } from './useSlidesFromFile'

interface Props {
  slide: SlideStep
  /** A new slide, not one being changed. */
  isNew: boolean
  styles: Styles
  info: DisplayInfo
  addPicture(bytes: Uint8Array): Promise<string | null>
  onSave(slide: SlideStep): void
  onClose(): void
}

const PREVIEW_WIDTH = 460
const LAYOUTS: [SlideLayout, string][] = [
  ['right', 'Words, picture on the right'],
  ['left', 'Words, picture on the left'],
  ['below', 'Words, picture below'],
  ['picture', 'Picture only'],
]

/** Makes a slide or changes one, with a picture of what the class will see. */
export function SlideWindow({ slide: initial, isNew, styles, info, addPicture, onSave, onClose }: Props) {
  const [draft, setDraft] = useState(initial)
  const [text, setText] = useState(initial.points.join('\n'))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const [size, setSize] = useState(1)
  const file = useRef<HTMLInputElement>(null)

  const slide = useMemo<SlideStep>(() => {
    const { handout } = initial
    return { ...normalizeSlide({ ...draft, points: text.split('\n') }), ...(handout && { handout }) }
  }, [draft, text, initial])
  const changed = JSON.stringify(slide) !== JSON.stringify(initial)
  const change = (patch: Partial<SlideStep>) => setDraft(d => ({ ...d, ...patch }))
  const close = () => (changed && !asking ? setAsking(true) : onClose())

  const takePicture = async (f: File | undefined) => {
    if (!f || busy) return
    setBusy(true)
    setError(null)
    const kept = await keepPicture(f, addPicture)
    setBusy(false)
    if ('error' in kept) setError(kept.error)
    else setDraft(d => ({ ...d, picture: kept.picture, layout: d.layout === 'words' ? 'right' : d.layout }))
  }
  const onPaste = (e: ClipboardEvent) => {
    const f = [...e.clipboardData.files].find(x => x.type.startsWith('image/'))
    if (!f) return
    e.preventDefault()
    void takePicture(f)
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    void takePicture(e.dataTransfer.files[0])
  }

  // Runs before the study window's own key handler, so no shortcut acts from behind this window.
  const latest = useRef(close)
  latest.current = close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      latest.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const k = PREVIEW_WIDTH / info.width
  const words = slide.layout !== 'picture'
  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label={isNew ? 'New slide' : 'Edit slide'}>
      <div className="help-panel slide-window" onPaste={onPaste} onDragOver={e => e.preventDefault()} onDrop={onDrop}>
        <h2>{isNew ? 'New slide' : 'Edit slide'}</h2>
        <div className="slide-window__columns">
          <div className="slide-window__form">
            <label>
              {words ? 'Heading' : 'Name in the lesson'}
              <input autoFocus value={draft.heading} onChange={e => change({ heading: e.target.value })} />
            </label>
            {words && (
              <>
                <label>
                  Text, one point to a line
                  <textarea rows={8} value={text} onChange={e => setText(e.target.value)} />
                </label>
                <label className="export-choice">
                  <input type="checkbox" checked={draft.bullets} onChange={e => change({ bullets: e.target.checked })} />
                  Bullets
                </label>
                <label className="export-choice">
                  <input type="checkbox" checked={draft.reveal} onChange={e => change({ reveal: e.target.checked })} />
                  Show one point at a time
                </label>
              </>
            )}
            <div className="button-row">
              <button type="button" className="btn" disabled={busy} onClick={() => file.current?.click()}>
                {slide.picture ? 'Change picture…' : 'Choose picture…'}
              </button>
              {slide.picture && (
                <button type="button" className="btn" onClick={() => change({ picture: null, layout: 'words' })}>
                  Remove picture
                </button>
              )}
              <input
                ref={file}
                type="file"
                hidden
                accept={PICTURE_FILES}
                aria-label="Picture file"
                onChange={e => {
                  void takePicture(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </div>
            <p className="muted">You can also paste a picture, or drop one here.</p>
            {slide.picture && (
              <label>
                Layout
                <select value={slide.layout} onChange={e => change({ layout: e.target.value as SlideLayout })}>
                  {LAYOUTS.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div>
            <p className="muted">What the class will see</p>
            <div className="slide-window__preview" style={{ width: PREVIEW_WIDTH, height: info.height * k }}>
              <div style={{ width: info.width, height: info.height, transform: `scale(${k})`, transformOrigin: '0 0' }}>
                <SlideView slide={toDisplaySlide(slide, revealCount(slide))} styles={styles} onSize={setSize} />
              </div>
            </div>
            {words && slide.points.length > 0 && size < SMALL_TEXT && (
              <p className="warn" role="status">
                This may be too small to read from the back. Try fewer words or two slides.
              </p>
            )}
          </div>
        </div>
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <div className="button-row">
          {asking ? (
            <>
              <span>{isNew ? 'Close without adding this slide?' : 'Close without keeping your changes?'}</span>
              <button type="button" className="btn" autoFocus onClick={() => setAsking(false)}>
                Go on writing
              </button>
              <button type="button" className="btn" onClick={onClose}>
                Close
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn--primary" disabled={!hasContent(slide) || busy} onClick={() => onSave(slide)}>
                {isNew ? 'Add' : 'Save'}
              </button>
              <button type="button" className="btn" onClick={close}>
                Cancel
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
