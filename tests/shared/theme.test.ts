import { describe, expect, it } from 'vitest'
import { HIGHLIGHT_COLORS } from '../../src/renderer/src/control/ColorField'
import { contrast, highlightInk, highlightTint, MIN_CONTRAST, THEMES, themeVars, tintContrast } from '../../src/shared/theme'

const BOTH = ['light', 'dark'] as const

describe.each(BOTH)('%s theme', theme => {
  const t = THEMES[theme]

  it('keeps all text readable on what it sits on', () => {
    const pairs: [string, string][] = [
      ...[t.panel, t.selected, t.playing].flatMap(page => [t.text, t.red, t.number].map(ink => [ink, page] as [string, string])),
      [t.text, t.bg], [t.text, t.button], [t.text, t.hover], [t.text, t.current], [t.text, t.match], [t.text, t.noticeBg],
      [t.playingMark, t.playing], [t.playingMark, t.panel], [t.muted, t.panel], [t.link, t.panel], [t.link, t.current], [t.error, t.panel], [t.onAccent, t.accent], [t.onError, t.error], [t.onLookup, t.lookup],
    ]
    for (const [ink, page] of pairs) expect(contrast(ink, page), `${ink} on ${page}`).toBeGreaterThanOrEqual(MIN_CONTRAST)
  })

  it('keeps text readable on every highlight, including unusual custom colors', () => {
    for (const color of [...HIGHLIGHT_COLORS, '#ff0000', '#0000ff', '#1b2a4a', '#808080']) {
      const { alpha } = highlightTint(color, theme)
      expect(tintContrast(color, alpha, theme), color).toBeGreaterThanOrEqual(MIN_CONTRAST)
      expect(alpha, color).toBeGreaterThan(0)
    }
  })
})

describe('highlightTint', () => {
  it('outlines only the colors that would not show', () => {
    expect(highlightTint('#ffffff', 'light').outline).toBe(true)
    expect(highlightTint('#000000', 'dark').outline).toBe(true)
    for (const color of HIGHLIGHT_COLORS.slice(2)) {
      for (const theme of BOTH) expect(highlightTint(color, theme).outline, `${color} ${theme}`).toBe(false)
    }
  })
})

describe('highlightInk', () => {
  const COLORS = [...HIGHLIGHT_COLORS.slice(2), '#ff0000', '#0000ff', '#1b2a4a', '#ffffe0']

  it.each(BOTH)('gives letters that are readable on their own marker, on every page color (%s)', theme => {
    const t = THEMES[theme]
    const n = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
    for (const color of COLORS) {
      const { alpha } = highlightTint(color, theme)
      const ink = highlightInk(color, theme)!
      for (const page of [t.panel, t.selected, t.playing]) {
        const back = `#${n(color).map((v, i) => Math.round(v * alpha + n(page)[i] * (1 - alpha)).toString(16).padStart(2, '0')).join('')}`
        expect(contrast(ink, back), `${color} as ${ink} on ${page}`).toBeGreaterThanOrEqual(MIN_CONTRAST - 0.05)
      }
    }
  })

  it('gives each of the colors a shade of its own, not the ordinary ink', () => {
    for (const theme of BOTH) {
      const inks = HIGHLIGHT_COLORS.slice(2).map(c => highlightInk(c, theme))
      expect(new Set([...inks, THEMES[theme].text, THEMES[theme].red]).size).toBe(inks.length + 2)
    }
  })

  it('leaves a color that is readable as it is, and gives none for white on white or black on black', () => {
    expect(highlightInk('#ffd84a', 'dark')).toBe('#ffd84a')
    expect(highlightInk('#000000', 'light')).toBe('#000000')
    expect(highlightInk('#ffffff', 'light')).toBeNull()
    expect(highlightInk('#000000', 'dark')).toBeNull()
  })
})

describe('themeVars', () => {
  it('names every color as a CSS variable', () => {
    expect(themeVars('light')['--on-accent']).toBe('#ffffff')
    expect(Object.keys(themeVars('dark'))).toEqual(Object.keys(themeVars('light')))
    expect(themeVars('dark')['--lookup']).toBe(THEMES.dark.lookup)
    expect(themeVars('dark')['--on-lookup']).toBe(THEMES.dark.onLookup)
  })
})
