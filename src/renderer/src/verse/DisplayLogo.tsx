import { fontStack, type Styles } from '../../../shared/styles'
import logo from '../../../../build/icon.svg'

/** What the display shows while there are no verses on it. */
export function DisplayLogo({ styles }: { styles: Styles }) {
  return (
    <div className="display-logo" style={{ background: styles.background }}>
      <img className="display-logo__image" src={logo} alt="" draggable={false} />
      <div
        className="display-logo__name"
        style={{
          fontFamily: fontStack(styles.heading.font),
          fontWeight: styles.heading.bold ? 700 : 400,
          color: styles.heading.color,
        }}
      >
        Bible Display
      </div>
    </div>
  )
}
