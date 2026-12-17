interface Props {
  /** 1-based. */
  number: number
  count: number
  note: string
  problem: string | null
}

/** Above the reading text, in this window only: where you are in the lesson, and the step's private note. */
export function LessonNoteStrip({ number, count, note, problem }: Props) {
  return (
    <div className="lesson-strip" role="status">
      <strong>
        Step {number} of {count}
        {number === count ? ' · End of lesson' : ''}
      </strong>
      {problem ? <span className="warn"> ⚠ {problem}</span> : note && <span className="lesson-strip__note"> {note}</span>}
    </div>
  )
}
