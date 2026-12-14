import { READING_SIZE_MAX, READING_SIZE_MIN, type ReadingText } from '../../../shared/studyPrefs'
import { FontSelect } from './FontSelect'
import { SizeField } from './SizeField'

interface Props {
  text: ReadingText
  fonts: string[]
  onChange(text: ReadingText): void
}

/** Text settings for the reading pane. Its colors come from Light or Dark. */
export function ReadingTextPanel({ text, fonts, onChange }: Props) {
  const set = (patch: Partial<ReadingText>) => onChange({ ...text, ...patch })
  return (
    <div className="style-panel">
      <FontSelect label="Font" fonts={fonts} value={text.font} onChange={font => set({ font })} />
      <SizeField value={text.size} min={READING_SIZE_MIN} max={READING_SIZE_MAX} onChange={size => set({ size })} />
      <label className="field">
        <span className="field-label">Layout</span>
        <select value={text.layout} onChange={e => set({ layout: e.target.value === 'paragraph' ? 'paragraph' : 'lines' })}>
          <option value="lines">Each verse on its own line</option>
          <option value="paragraph">Verses as a paragraph</option>
        </select>
      </label>
      <label className="field field--inline">
        <input type="checkbox" checked={text.numbers} onChange={e => set({ numbers: e.target.checked })} /> Show verse numbers
      </label>
    </div>
  )
}
