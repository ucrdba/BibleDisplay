import type { Theme } from './studyPrefs'

/** Every color of the study window. Each becomes the CSS variable "--name". */
export interface ThemeColors {
  bg: string
  panel: string
  border: string
  rule: string
  text: string
  muted: string
  /** Filled buttons and selected items, with onAccent text. */
  accent: string
  onAccent: string
  link: string
  error: string
  onError: string
  button: string
  hover: string
  current: string
  match: string
  noticeBg: string
  noticeBorder: string
  red: string
  number: string
  /** Behind selected verses in the reading pane. */
  selected: string
  /** Behind the verse the audio is reading, and its ▶ and edge. */
  playing: string
  playingMark: string
  /** Behind the word looked up in the reading pane, with onLookup text. */
  lookup: string
  onLookup: string
}

export const THEMES: Record<Theme, ThemeColors> = {
  light: {
    bg: '#eef0f3',
    panel: '#ffffff',
    border: '#c9ced6',
    rule: '#eceef1',
    text: '#1f2328',
    muted: '#5f6773',
    accent: '#2f6fdb',
    onAccent: '#ffffff',
    link: '#2a63c4',
    error: '#c62f2f',
    onError: '#ffffff',
    button: '#f7f8fa',
    hover: '#f0f3f8',
    current: '#e3ecfb',
    match: '#fff3b0',
    noticeBg: '#fff4d6',
    noticeBorder: '#e6c65c',
    red: '#a8201a',
    number: '#7d4600',
    selected: '#e8f0fd',
    playing: '#ffe6c2',
    playingMark: '#9c4a00',
    lookup: '#ffd600',
    onLookup: '#1f2328',
  },
  dark: {
    bg: '#15181d',
    panel: '#1f2329',
    border: '#39404a',
    rule: '#2c323a',
    text: '#e4e6ea',
    muted: '#a0a7b2',
    accent: '#2f6fdb',
    onAccent: '#ffffff',
    link: '#8ab4ff',
    error: '#ff8a80',
    onError: '#1f2329',
    button: '#2a3038',
    hover: '#2a3038',
    current: '#2b3d5c',
    match: '#5a4b12',
    noticeBg: '#40381f',
    noticeBorder: '#8a7430',
    red: '#ff9a90',
    number: '#e0ac5c',
    selected: '#26344d',
    playing: '#4a3414',
    playingMark: '#ffb454',
    lookup: '#ffd600',
    onLookup: '#1f2328',
  },
}

const kebab = (name: string) => name.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)

/** The theme as CSS variables for the study window's root element. */
export function themeVars(theme: Theme): Record<string, string> {
  return Object.fromEntries(Object.entries(THEMES[theme]).map(([name, color]) => [`--${kebab(name)}`, color]))
}

type Rgb = [number, number, number]

function rgb(hex: string): Rgb {
  const n = /^#[0-9a-f]{6}$/i.test(hex) ? parseInt(hex.slice(1), 16) : 0
  return [n >> 16, (n >> 8) & 255, n & 255]
}

const mix = (over: Rgb, under: Rgb, alpha: number): Rgb => [0, 1, 2].map(i => over[i] * alpha + under[i] * (1 - alpha)) as Rgb

function luminance(c: Rgb): number {
  const [r, g, b] = c.map(v => {
    const s = v / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrastOf(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** WCAG contrast ratio of two "#rrggbb" colors. */
export const contrast = (a: string, b: string) => contrastOf(rgb(a), rgb(b))

export const MIN_CONTRAST = 4.5
const STRONGEST_TINT = 0.4
/** The largest color-channel difference from the page that is still too faint to notice. */
const FAINT = 24

export interface HighlightTint {
  /** How strongly the highlight color is mixed over the page, 0 to 1. */
  alpha: number
  background: string
  /** Too close to the page color to notice, so it needs an outline. */
  outline: boolean
}

/** The lowest contrast of any text color on a highlight, over both a plain page and a selected verse. */
export function tintContrast(color: string, alpha: number, theme: Theme): number {
  const t = THEMES[theme]
  const over = rgb(color)
  return Math.min(
    ...[t.panel, t.selected].flatMap(page => {
      const back = mix(over, rgb(page), alpha)
      return [t.text, t.red, t.number].map(ink => contrastOf(rgb(ink), back))
    }),
  )
}

/** A see-through marker color: as strong as it can be while the text on it stays readable. */
export function highlightTint(color: string, theme: Theme): HighlightTint {
  let alpha = STRONGEST_TINT
  while (alpha > 0 && tintContrast(color, alpha, theme) < MIN_CONTRAST) alpha = Math.round((alpha - 0.02) * 100) / 100
  const over = rgb(color)
  const page = rgb(THEMES[theme].panel)
  const shown = mix(over, page, alpha)
  return {
    alpha,
    background: `rgba(${over.join(', ')}, ${alpha})`,
    outline: Math.max(...shown.map((v, i) => Math.abs(v - page[i]))) < FAINT,
  }
}

/** The same color with another lightness, 0 (black) to 1 (white), and as vivid as before. */
function withLightness(c: Rgb, lightness: number): Rgb {
  const [hi, lo] = [Math.max(...c) / 255, Math.min(...c) / 255]
  if (hi === lo) return [lightness, lightness, lightness].map(v => Math.round(v * 255)) as Rgb
  const vivid = (hi - lo) / (1 - Math.abs(hi + lo - 1))
  const spread = vivid * (1 - Math.abs(2 * lightness - 1))
  return c.map(v => Math.round(255 * (lightness + ((v / 255 - lo) / (hi - lo) - 0.5) * spread))) as Rgb
}

/** Less difference than this between its channels, and a color is a gray (or black or white). */
const GRAY = 24

/**
 * The highlight color for the letters themselves, on their marker: a darker shade on the light page, or a lighter one
 * on the dark page, where the color as it is would be hard to read. Null for a gray that cannot be read there: its
 * shade would say nothing about the color that was picked.
 */
export function highlightInk(color: string, theme: Theme): string | null {
  const t = THEMES[theme]
  const over = rgb(color)
  const { alpha } = highlightTint(color, theme)
  const backs = [t.panel, t.selected, t.playing].map(page => mix(over, rgb(page), alpha))
  const own = (Math.max(...over) + Math.min(...over)) / 510
  const end = theme === 'light' ? 0 : 1
  for (let part = 0; part <= 100; part += 1) {
    const ink = part === 0 ? over : withLightness(over, own + ((end - own) * part) / 100)
    if (Math.min(...backs.map(b => contrastOf(ink, b))) < MIN_CONTRAST) continue
    if (part > 0 && Math.max(...over) - Math.min(...over) < GRAY) return null
    return `#${ink.map(v => v.toString(16).padStart(2, '0')).join('')}`
  }
  return null
}
