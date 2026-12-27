import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { bandStyle, DisplayLayout } from '../../src/renderer/src/verse/DisplayLayout'
import { DEFAULT_STYLES, type Styles } from '../../src/shared/styles'
import { toDisplayMap, type DisplayMap } from '../../src/shared/maps'
import { WHOLE_VIEW } from '../../src/shared/mapView'
import type { DisplayGroup, DisplayStrongs } from '../../src/shared/types'
import { ACTS_13, sizedResizeObserver } from '../helpers/fakeMaps'

const GROUPS: DisplayGroup[] = [
  {
    label: 'Genesis 1:1',
    verses: [{ bookId: 1, chapter: 1, verse: 1, text: 'In the beginning God created the heaven and the earth.', redLetter: [], highlights: [] }],
  },
]
const STRONGS: DisplayStrongs = {
  entry: { id: 'H430', lemma: 'x', xlit: 'elohiym', pron: "el-o-heem'", derivation: 'plural of H433;', definition: 'gods', kjvDef: 'God' },
  mark: { bookId: 1, chapter: 1, verse: 1, start: 17, end: 20 },
}
const render = (opts: { groups?: DisplayGroup[]; blank?: boolean; strongs?: DisplayStrongs | null; map?: DisplayMap | null; styles?: Styles; reading?: string } = {}) =>
  renderToStaticMarkup(
    <DisplayLayout groups={opts.groups ?? GROUPS} styles={opts.styles ?? DEFAULT_STYLES} blank={opts.blank ?? false} strongs={opts.strongs ?? null} map={opts.map ?? null} reading={opts.reading} />,
  )

describe('DisplayLayout', () => {
  it('puts the accounts of an event side by side, with smaller text the more there are, and no band', () => {
    const g = (label: string, text: string): DisplayGroup => ({ label, verses: [{ bookId: 42, chapter: 23, verse: 45, text, redLetter: [], highlights: [] }] })
    const draw = (accounts: { label: string; count: number }[]) =>
      renderToStaticMarkup(
        <DisplayLayout groups={[g('a', 'one'), g('b', 'two'), g('c', 'three')]} styles={DEFAULT_STYLES} blank={false} strongs={STRONGS} map={null} columns={{ title: 'The veil rent', accounts }} />,
      )
    const out = draw([{ label: 'Mark 15:38', count: 1 }, { label: 'Luke 23:45, 47', count: 2 }])
    expect(out).toContain('The veil rent')
    expect(out).toContain('repeat(2, minmax(0, 1fr))')
    expect(out.match(/columns-view__passage/g)).toHaveLength(3)
    expect(out).not.toContain('strongs-band')
    const size = (html: string) => Number(/verse-num|font-size:([\d.]+)px;color/.exec(html.slice(html.indexOf('</h3></div></div>')))![1])
    expect(size(draw([{ label: 'x', count: 1 }, { label: 'y', count: 1 }, { label: 'z', count: 1 }]))).toBeLessThan(size(out))
  })

  it('puts other translations beside the verses, marks the verse being read in all of them, and keeps the band', () => {
    const verse = (n: number) => ({ bookId: 45, chapter: 16, verse: n, text: `kjv ${n}`, redLetter: [], highlights: [] })
    const groups = [{ label: 'Romans 16:24-25', verses: [verse(24), verse(25)] }]
    const other = (id: string) => ({ id, short: id.toUpperCase(), verses: { '45.16.25': { text: `${id} 25`, redLetter: [], own: '14:24' } } })
    const draw = (ids: string[], more: { reading?: string; hidden?: string[]; strongs?: DisplayStrongs } = {}) =>
      renderToStaticMarkup(
        <DisplayLayout groups={groups} styles={DEFAULT_STYLES} blank={false} strongs={null} map={null} others={ids.map(other)} {...more} />,
      )
    const out = draw(['web'], { reading: '45.16.24', strongs: STRONGS })
    expect(out.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).toContain('Romans 16:24-25 KJV WEB 24 kjv 24 Not in this translation 25 kjv 25 14:24 web 25')
    expect(out).toContain('verse-view--reading')
    expect(out.match(/is-reading/g)).toHaveLength(2)
    expect(out).toContain('strongs-band')
    // Words are marked in the KJV only.
    expect(out.match(/data-verse-key/g)).toHaveLength(2)
    const size = (html: string) => Number(/verse-body[^>]*?font-size:([\d.]+)px/.exec(html)![1])
    const alone = Number(/verse-body[^>]*?font-size:([\d.]+)px/.exec(render())![1])
    expect(size(out)).toBe(alone)
    expect(size(draw(['asv', 'web']))).toBeLessThan(alone)
    expect(size(draw(['asv', 'web', 'bsb']))).toBeLessThan(size(draw(['asv', 'web'])))
    // Practicing by heart shows only the verses.
    expect(draw(['web'], { hidden: [] })).not.toContain('compare-rows')
  })

  it('shows only the verses when there is no Strong\u2019s entry', () => {
    const out = render()
    expect(out).toContain('class="display-layout__verses"')
    expect(out).toContain('Genesis 1:1')
    expect(out).not.toContain('strongs-band')
  })

  it('shows the band with the entry under the verses', () => {
    const out = render({ strongs: STRONGS })
    expect(out.indexOf('display-layout__verses')).toBeLessThan(out.indexOf('strongs-band'))
    expect(out).toContain('H430 \u00b7 Hebrew')
    expect(out).toContain('elohiym')
    expect(out).toContain('<span class="strongs-ref">H433</span>')
    expect(out).not.toContain('<button')
  })

  it('hides the band when blank or when no verses are shown', () => {
    expect(render({ strongs: STRONGS, blank: true })).not.toContain('strongs-band')
    expect(render({ strongs: STRONGS, groups: [] })).not.toContain('strongs-band')
  })

  it('shows a map instead of the verses and the band, and the logo while blank', () => {
    Object.assign(globalThis, { ResizeObserver: sizedResizeObserver(1920, 1080) })
    const map = toDisplayMap(ACTS_13, WHOLE_VIEW)
    const out = render({ map, strongs: STRONGS })
    expect(out).toContain('map-display')
    expect(out).toContain(ACTS_13.credit)
    expect(out).not.toContain('In the beginning')
    expect(out).not.toContain('strongs-band')
    const blank = render({ map, blank: true })
    expect(blank).toContain('display-logo')
    expect(blank).not.toContain('map-display')
  })
})

describe('the logo', () => {
  it('shows with the app name, in the heading look, when there are no verses', () => {
    const out = render({ groups: [] })
    expect(out).toContain('class="display-logo"')
    expect(out).toContain('<img')
    expect(out).toContain('Bible Display')
    expect(out).toContain(`color:${DEFAULT_STYLES.heading.color}`)
    expect(out).toContain(`background:${DEFAULT_STYLES.background}`)
  })

  it('makes way for verses', () => {
    expect(render()).not.toContain('display-logo')
  })

  it('takes the place of the verses while blank', () => {
    for (const out of [render({ blank: true }), render({ groups: [], blank: true })]) {
      expect(out).toContain('display-logo')
      expect(out).not.toContain('In the beginning')
    }
  })
})

describe('the verse being read', () => {
  it('stands out, the others dimmed, only when it is on the display', () => {
    const out = render({ reading: '1.1.1' })
    expect(out).toContain('verse-view--reading')
    expect(out).toContain('class="verse is-reading"')
    for (const other of [render({ reading: '1.1.2' }), render()]) {
      expect(other).not.toContain('verse-view--reading')
      expect(other).not.toContain('is-reading')
    }
  })
})

describe('a blank screen instead of the logo', () => {
  const styles: Styles = { ...DEFAULT_STYLES, background: '#123456', empty: 'blank' }

  it('is only the background color, with no verses and while blank', () => {
    for (const out of [render({ styles, groups: [] }), render({ styles, blank: true, strongs: STRONGS })]) {
      expect(out).toContain('background:#123456')
      expect(out).not.toContain('display-logo')
      expect(out).not.toContain('<img')
      expect(out.replace(/<[^>]*>/g, '')).toBe('')
    }
  })

  it('leaves verses and maps as they are', () => {
    Object.assign(globalThis, { ResizeObserver: sizedResizeObserver(1920, 1080) })
    expect(render({ styles })).toContain('In the beginning')
    expect(render({ styles, groups: [], map: toDisplayMap(ACTS_13, WHOLE_VIEW) })).toContain('map-display')
  })
})

describe('bandStyle', () => {
  it('builds the band from the display styles', () => {
    const s = bandStyle({ ...DEFAULT_STYLES, scale: 1.5 })
    expect(s.fontSize).toBe(Math.round(DEFAULT_STYLES.verse.size * 1.5 * 0.6))
    expect(s.color).toBe(DEFAULT_STYLES.verse.color)
    expect(s.fontFamily).toContain(DEFAULT_STYLES.verse.font)
    expect(s.background).toBe(`color-mix(in srgb, ${DEFAULT_STYLES.background} 90%, white)`)
    expect(s.borderTop).toBe(`2px solid ${DEFAULT_STYLES.heading.color}`)
    expect((s as Record<string, unknown>)['--strongs-label-color']).toBe(DEFAULT_STYLES.heading.color)
  })
})
