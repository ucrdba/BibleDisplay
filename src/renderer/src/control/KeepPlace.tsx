import { Component, type ReactNode, type RefObject } from 'react'
import { coveredAt, findVerse } from './followVerse'

interface Props {
  scroller: RefObject<HTMLElement | null>
  /** When this changes the text is laid out anew, and the verse at the top stays there. */
  by: string
  children: ReactNode
}

interface Place {
  key: string
  top: number
}

/** Keeps the reader's place in the text. A class, because only a class can look at the page just before it changes. */
export class KeepPlace extends Component<Props> {
  getSnapshotBeforeUpdate(before: Props): Place | null {
    const el = this.props.scroller.current
    if (!el || before.by === this.props.by || el.scrollTop === 0) return null
    const box = el.getBoundingClientRect()
    for (const text of el.querySelectorAll<HTMLElement>('[data-verse-key]')) {
      const key = text.dataset.verseKey!
      const verse = findVerse(el, key)!
      const { top, bottom } = verse.getBoundingClientRect()
      if (bottom > box.top + coveredAt(verse) + 1) return { key, top: top - box.top }
    }
    return null
  }

  componentDidUpdate(_props: Props, _state: unknown, place: Place | null) {
    const el = this.props.scroller.current
    const verse = place && el ? findVerse(el, place.key) : null
    if (!el || !place || !verse) return
    // Not under a heading that was not there before.
    const wanted = Math.max(place.top, coveredAt(verse))
    el.scrollTop += verse.getBoundingClientRect().top - el.getBoundingClientRect().top - wanted
  }

  render() {
    return this.props.children
  }
}
