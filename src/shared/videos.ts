/** The Help sections a video can be linked from ("Watch how"), by key. */
export const HELP_TOPICS = [
  'window', 'reading', 'typing', 'shortcuts', 'lessons', 'search', 'regex', 'browse', 'highlights', 'strongs',
  'crossrefs', 'maps', 'audio', 'saving', 'export', 'settings', 'style', 'presenting',
] as const

export type HelpTopic = (typeof HELP_TOPICS)[number]
