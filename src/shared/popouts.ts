import type { PanelName } from './panels'

/** The sections that can open in their own window, in the order they appear in the study window. */
export const POPOUT_PANELS = [
  'browse',
  'search',
  'lists',
  'display',
  'maps',
  'harmony',
  'strongs',
  'crossrefs',
  'notes',
  'commentary',
  'dictionary',
  'topics',
] as const satisfies readonly PanelName[]
export type PopoutPanel = (typeof POPOUT_PANELS)[number]

export const isPopoutPanel = (v: unknown): v is PopoutPanel =>
  typeof v === 'string' && (POPOUT_PANELS as readonly string[]).includes(v)

export const POPOUT_TITLES: Record<PopoutPanel, string> = {
  browse: 'Browse',
  search: 'Search',
  lists: 'My Work',
  display: 'Display',
  maps: 'Maps',
  harmony: 'Harmony',
  strongs: "Strong's",
  crossrefs: 'Cross-references',
  notes: 'Notes',
  commentary: 'Commentary',
  dictionary: 'Dictionary',
  topics: 'Topics',
}

/** The size a pop-out opens at the first time. */
export const POPOUT_SIZES: Record<PopoutPanel, { width: number; height: number }> = {
  browse: { width: 400, height: 640 },
  search: { width: 420, height: 640 },
  lists: { width: 420, height: 640 },
  display: { width: 640, height: 440 },
  maps: { width: 560, height: 620 },
  harmony: { width: 420, height: 640 },
  strongs: { width: 420, height: 600 },
  crossrefs: { width: 420, height: 600 },
  notes: { width: 440, height: 600 },
  commentary: { width: 460, height: 640 },
  dictionary: { width: 460, height: 640 },
  topics: { width: 460, height: 640 },
}

const FRAME_PREFIX = 'popout:'

/** The window.open name of a section's window; the main process allows no other new window. */
export const popoutFrameName = (p: PopoutPanel) => `${FRAME_PREFIX}${p}`

export function panelFromFrameName(name: string): PopoutPanel | null {
  if (!name.startsWith(FRAME_PREFIX)) return null
  const p = name.slice(FRAME_PREFIX.length)
  return isPopoutPanel(p) ? p : null
}

export const popoutWindowTitle = (p: PopoutPanel) => `${POPOUT_TITLES[p]} \u2014 Bible Display`

export interface PopoutBounds {
  x: number
  y: number
  width: number
  height: number
}

/** Whether a section is in its own window, and where that window last was (kept when it is brought back). */
export interface PopoutEntry {
  open: boolean
  bounds: PopoutBounds | null
}

export type PopoutState = Record<PopoutPanel, PopoutEntry>
export type PopoutOpen = Record<PopoutPanel, boolean>

export const emptyPopouts = (): PopoutState =>
  Object.fromEntries(POPOUT_PANELS.map(p => [p, { open: false, bounds: null }])) as PopoutState

export const openFlags = (s: PopoutState): PopoutOpen =>
  Object.fromEntries(POPOUT_PANELS.map(p => [p, s[p].open])) as PopoutOpen

function toBounds(v: unknown): PopoutBounds | null {
  if (!v || typeof v !== 'object') return null
  const { x, y, width, height } = v as Record<string, unknown>
  const int = (n: unknown): n is number => Number.isInteger(n)
  return int(x) && int(y) && int(width) && int(height) && width > 0 && height > 0 ? { x, y, width, height } : null
}

/** Reads saved pop-out settings; anything unknown or damaged is dropped. */
export function normalizePopouts(raw: unknown): PopoutState {
  const out = emptyPopouts()
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const p of POPOUT_PANELS) {
    const entry = (raw as Record<string, unknown>)[p]
    if (!entry || typeof entry !== 'object') continue
    const { open, bounds } = entry as Record<string, unknown>
    out[p] = { open: open === true, bounds: toBounds(bounds) }
  }
  return out
}
