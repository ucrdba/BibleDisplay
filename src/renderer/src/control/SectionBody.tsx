import { Component, createRef, type ReactNode } from 'react'
import { USUAL_SIZE } from '../../../shared/sectionSize'
import { onCtrlWheel } from './ctrlWheel'

export interface SectionSize {
  /** In percent of the usual size. */
  value: number
  onStep(dir: 1 | -1): void
  onUsual(): void
}

interface Props {
  /** Missing for a section whose size cannot be changed. */
  size?: SectionSize
  children: ReactNode
}

type Scrolled = [el: Element, part: number][]

/** What a section holds, at the size chosen for it. A class, because only a class can look at the page just before it changes. */
export class SectionBody extends Component<Props> {
  private readonly box = createRef<HTMLDivElement>()
  private stop?: () => void

  componentDidMount() {
    this.stop = onCtrlWheel(this.box.current!, dir => this.props.size?.onStep(dir))
  }

  componentWillUnmount() {
    this.stop?.()
  }

  /** The lines break elsewhere at another size, so each part stays as far down as it was. */
  getSnapshotBeforeUpdate(before: Props): Scrolled | null {
    const box = this.box.current
    if (!box || before.size?.value === this.props.size?.value) return null
    return [box, ...box.querySelectorAll('*')].filter(el => el.scrollTop > 0).map(el => [el, el.scrollTop / el.scrollHeight])
  }

  componentDidUpdate(_props: Props, _state: unknown, scrolled: Scrolled | null) {
    for (const [el, part] of scrolled ?? []) el.scrollTop = part * el.scrollHeight
  }

  render() {
    const { size, children } = this.props
    return (
      <div className={`section__body${size && size.value > USUAL_SIZE ? ' section__body--enlarged' : ''}`} ref={this.box} style={size && size.value !== USUAL_SIZE ? { zoom: size.value / 100 } : undefined}>
        {children}
      </div>
    )
  }
}
