import { useEffect, useState } from 'react'

interface Props {
  value: number
  min: number
  max: number
  onChange(size: number): void
}

/** A text size box. Half-typed or out-of-range numbers are not applied, and are dropped on leaving it. */
export function SizeField({ value, min, max, onChange }: Props) {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => setDraft(String(value)), [value])
  return (
    <label className="field">
      <span className="field-label">Size</span>
      <input
        type="number"
        min={min}
        max={max}
        value={draft}
        onChange={e => {
          setDraft(e.target.value)
          const n = Number(e.target.value)
          if (Number.isInteger(n) && n >= min && n <= max) onChange(n)
        }}
        onBlur={() => setDraft(String(value))}
      />
    </label>
  )
}
