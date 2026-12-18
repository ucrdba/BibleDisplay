/** The widths of the study window's side columns: Find on the left, Study on the right. The reading pane takes the rest. */
export interface ColumnWidths {
  find: number
  study: number
}

/** Which side columns are folded to a strip. */
export interface Folds {
  find: boolean
  study: boolean
}

export const DEFAULT_COLUMN_WIDTHS: ColumnWidths = { find: 290, study: 320 }
/** An open side column is never narrower than this. */
export const MIN_SIDE = 220
/** Saved widths above this are treated as damaged. */
export const MAX_SIDE = 1200
/** The reading pane always keeps this much. */
export const MIN_READING = 360
/** A folded column's strip. */
export const FOLDED_WIDTH = 30
/** The edge between two columns, which is also the drag handle. */
export const EDGE = 8
/** How far an arrow key moves an edge. */
export const KEY_STEP = 16

const side = (n: unknown, fallback: number) =>
  typeof n === 'number' && Number.isFinite(n) && n >= MIN_SIDE && n <= MAX_SIDE ? Math.round(n) : fallback

export function normalizeColumnWidths(raw: unknown): ColumnWidths {
  const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  return { find: side(r.find, DEFAULT_COLUMN_WIDTHS.find), study: side(r.study, DEFAULT_COLUMN_WIDTHS.study) }
}

/**
 * The widths to show in a window whose columns area is `total` wide. When the wanted widths leave the reading pane less than
 * its minimum, the open side columns give up room, each in proportion to what it has above its own minimum. Before the
 * window has been measured (`total` 0) the wanted widths are used.
 */
export function fitColumns(total: number, want: ColumnWidths, folds: Folds): ColumnWidths {
  const find = folds.find ? FOLDED_WIDTH : want.find
  const study = folds.study ? FOLDED_WIDTH : want.study
  if (total <= 0) return { find, study }
  const over = find + study - (total - 2 * EDGE - MIN_READING)
  if (over <= 0) return { find, study }
  const spareFind = folds.find ? 0 : Math.max(0, find - MIN_SIDE)
  const spareStudy = folds.study ? 0 : Math.max(0, study - MIN_SIDE)
  const spare = spareFind + spareStudy
  if (spare <= 0) return { find, study }
  const cut = Math.min(over, spare)
  const cutFind = Math.round((cut * spareFind) / spare)
  return { find: find - cutFind, study: study - (cut - cutFind) }
}

/** The widest a side column may be dragged: the room left after the other column (as shown), both edges and the reading pane. */
export function maxSide(total: number, other: number): number {
  return Math.max(MIN_SIDE, total - other - 2 * EDGE - MIN_READING)
}

/** The columns' grid-template-columns: Find, an edge, the reading pane, an edge, Study. */
export function columnTemplate(shown: ColumnWidths): string {
  return `${shown.find}px ${EDGE}px minmax(0, 1fr) ${EDGE}px ${shown.study}px`
}
