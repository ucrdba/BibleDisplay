import type { MonitorInfo } from '../../../shared/types'

interface Props {
  monitors: MonitorInfo[]
  chosenId: number | null
  onChange(id: number | null): void
}

export function MonitorSelect(props: Props) {
  return (
    <label className="field">
      <span className="field-label">Display on</span>
      <MonitorList {...props} />
    </label>
  )
}

interface ListProps extends Props {
  className?: string
  /** For the toolbar: lets B and the arrow keys work straight after a choice. */
  blurOnChange?: boolean
}

/** The list alone, for the toolbar. */
export function MonitorList({ monitors, chosenId, onChange, className, blurOnChange }: ListProps) {
  return (
    <select
      className={className}
      aria-label="Display on"
      title="The monitor the display opens on"
      value={chosenId === null ? 'auto' : String(chosenId)}
      onChange={e => {
        onChange(e.target.value === 'auto' ? null : Number(e.target.value))
        if (blurOnChange) e.currentTarget.blur()
      }}
    >
      <option value="auto">Automatic (first extra monitor)</option>
      {monitors.map(m => (
        <option key={m.id} value={String(m.id)}>
          {m.label}
        </option>
      ))}
    </select>
  )
}
