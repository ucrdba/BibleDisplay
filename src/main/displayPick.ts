import type { MonitorInfo } from '../shared/types'

export interface DisplayLike {
  id: number
  bounds: { x: number; y: number; width: number; height: number }
}

export function pickDisplay<T extends DisplayLike>(displays: T[], homeId: number, preferredId: number | null = null): T | null {
  if (preferredId !== null) {
    const preferred = displays.find(d => d.id === preferredId)
    if (preferred) return preferred
  }
  return displays.find(d => d.id !== homeId) ?? null
}

/**
 * Where the display window goes: the chosen monitor if it is connected, otherwise the first
 * one other than the study window's own (home). secondMonitor is true when the target is not home.
 */
export function displayPlacement<T extends DisplayLike>(
  displays: T[],
  homeId: number,
  preferredId: number | null = null,
): { target: T | null; secondMonitor: boolean } {
  const target = pickDisplay(displays, homeId, preferredId)
  return { target, secondMonitor: target !== null && target.id !== homeId }
}

export function describeMonitors(displays: DisplayLike[], homeId: number): MonitorInfo[] {
  return [...displays]
    .sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y)
    .map((d, i) => ({
      id: d.id,
      label: `Monitor ${i + 1} — ${d.bounds.width}×${d.bounds.height}${d.id === homeId ? ' (this screen)' : ''}`,
      primary: d.id === homeId,
    }))
}
