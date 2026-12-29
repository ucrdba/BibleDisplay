/** Everything that folds: "find" and "study" are columns, the rest are sections. */
export const PANEL_NAMES = ['find', 'study', 'browse', 'search', 'lists', 'strongs', 'crossrefs', 'notes', 'commentary', 'dictionary', 'topics', 'display', 'maps', 'harmony'] as const
export type PanelName = (typeof PANEL_NAMES)[number]

export const isPanelName = (x: unknown): x is PanelName => (PANEL_NAMES as readonly unknown[]).includes(x)

/** Folded the first time the app runs (Notes, Dictionary, Topics and Harmony: the Study column is full already, and asking for one opens it). */
export const FOLDED_AT_FIRST: readonly PanelName[] = ['lists', 'notes', 'dictionary', 'topics', 'harmony']
