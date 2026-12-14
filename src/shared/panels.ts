/** Everything that folds: "find" and "study" are columns, "settings" is the old right panel, the rest are sections. */
export const PANEL_NAMES = ['settings', 'find', 'study', 'browse', 'search', 'lists', 'strongs', 'display'] as const
export type PanelName = (typeof PANEL_NAMES)[number]

export const isPanelName = (x: unknown): x is PanelName => (PANEL_NAMES as readonly unknown[]).includes(x)

/** Folded the first time the app runs. */
export const FOLDED_AT_FIRST: readonly PanelName[] = ['lists']
