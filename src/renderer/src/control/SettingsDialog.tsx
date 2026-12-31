import { useEffect } from 'react'
import type { OpenLinkResult, ResourceLink } from '../../../shared/resourceLinks'
import type { ClickPrefs, WorkButtons } from '../../../shared/studyPrefs'
import type { EmptyScreen } from '../../../shared/styles'
import { OnlineResources } from './OnlineResources'

interface Props {
  clicks: ClickPrefs
  autoContinue: boolean
  lessonKeys: boolean
  captions: boolean
  /** What the display shows with no verses on it. */
  empty: EmptyScreen
  onClicks(clicks: ClickPrefs): void
  onAutoContinue(on: boolean): void
  onLessonKeys(on: boolean): void
  onCaptions(on: boolean): void
  onEmpty(empty: EmptyScreen): void
  markReading: boolean
  onMarkReading(on: boolean): void
  /** How the tabs of My Work show what they can do. */
  workButtons: WorkButtons
  onWorkButtons(style: WorkButtons): void
  onClose(): void
  links: ResourceLink[]
  onLinks(links: ResourceLink[]): void
  onTryLink(id: string): Promise<OpenLinkResult>
}

type Choice<K extends keyof ClickPrefs> = { value: ClickPrefs[K]; label: string }

const GROUPS: { [K in keyof ClickPrefs]: { label: string; choices: Choice<K>[] } } = {
  crossRef: {
    label: 'A cross-reference',
    choices: [
      { value: 'show', label: 'Show it instead' },
      { value: 'add', label: 'Add it to the selection' },
    ],
  },
  search: {
    label: 'A search result',
    choices: [
      { value: 'show', label: 'Show it instead' },
      { value: 'add', label: 'Add it to the selection' },
    ],
  },
  browse: {
    label: 'A verse in Browse',
    choices: [
      { value: 'only', label: 'Select only that verse' },
      { value: 'add', label: 'Add it to the selection' },
    ],
  },
}

const EMPTY_LABEL = 'When there are no verses to show'
const EMPTY_CHOICES: { value: EmptyScreen; label: string }[] = [
  { value: 'logo', label: 'Show the logo and “Bible Display”' },
  { value: 'blank', label: 'Show a blank screen' },
]

const WORK_LABEL = 'Lesson, Recent, Plan and Memory show'
const WORK_CHOICES: { value: WorkButtons; label: string }[] = [
  { value: 'buttons', label: 'All their buttons' },
  { value: 'menu', label: 'One button with a drop-down menu (▾)' },
]

const KEYS = Object.keys(GROUPS) as (keyof ClickPrefs)[]

/** Choices about how the study window behaves. Every change is saved at once. */
export function SettingsDialog({ clicks, autoContinue, lessonKeys, captions, empty, onClicks, onAutoContinue, onLessonKeys, onCaptions, onEmpty, markReading, onMarkReading, workButtons, onWorkButtons, onClose, links, onLinks, onTryLink }: Props) {
  // Runs before the study window's own key handler, so Esc only closes this window.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Settings">
      <div className="help-panel settings">
        <h2>Settings</h2>
        <button type="button" className="icon-btn help-close" aria-label="Close settings" onClick={onClose}>
          ✕
        </button>

        <h3>When I click…</h3>
        {KEYS.map(key => (
          <fieldset key={key} className="settings__group" aria-label={GROUPS[key].label}>
            <legend>{GROUPS[key].label}:</legend>
            {(GROUPS[key].choices as Choice<typeof key>[]).map(c => (
              <label key={c.value}>
                <input
                  type="radio"
                  name={`settings-${key}`}
                  value={c.value}
                  checked={clicks[key] === c.value}
                  onChange={() => onClicks({ ...clicks, [key]: c.value })}
                />{' '}
                {c.label}
              </label>
            ))}
          </fieldset>
        ))}

        <h3>Display</h3>
        <fieldset className="settings__group" aria-label={EMPTY_LABEL}>
          <legend>{EMPTY_LABEL}:</legend>
          {EMPTY_CHOICES.map(c => (
            <label key={c.value}>
              <input type="radio" name="settings-empty" value={c.value} checked={empty === c.value} onChange={() => onEmpty(c.value)} />{' '}
              {c.label}
            </label>
          ))}
        </fieldset>

        <h3>My Work buttons</h3>
        <fieldset className="settings__group" aria-label={WORK_LABEL}>
          <legend>{WORK_LABEL}:</legend>
          {WORK_CHOICES.map(c => (
            <label key={c.value}>
              <input type="radio" name="settings-work" value={c.value} checked={workButtons === c.value} onChange={() => onWorkButtons(c.value)} />{' '}
              {c.label}
            </label>
          ))}
        </fieldset>

        <h3>Audio</h3>
        <label className="settings__check">
          <input type="checkbox" checked={autoContinue} onChange={e => onAutoContinue(e.target.checked)} /> Go on to the next chapter
          when one ends
        </label>

        <label className="settings__check">
          <input type="checkbox" checked={markReading} onChange={e => onMarkReading(e.target.checked)} /> Track the verse being read
        </label>

        <h3>Lessons</h3>
        <label className="settings__check">
          <input type="checkbox" checked={lessonKeys} onChange={e => onLessonKeys(e.target.checked)} /> Page Down / Page Up step
          through a lesson while presenting
        </label>

        <h3>Videos</h3>
        <label className="settings__check">
          <input type="checkbox" checked={captions} onChange={e => onCaptions(e.target.checked)} /> Show captions on the Help videos
        </label>

        <OnlineResources links={links} onLinks={onLinks} onTry={onTryLink} />

        <div className="settings__actions">
          <button type="button" className="btn" autoFocus onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
