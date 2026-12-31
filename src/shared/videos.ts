/** The Help sections a video can be linked from ("Watch how"), by key. */
export const HELP_TOPICS = [
  'window', 'reading', 'typing', 'shortcuts', 'lessons', 'search', 'regex', 'browse', 'highlights', 'strongs',
  'crossrefs', 'maps', 'audio', 'saving', 'export', 'settings', 'style', 'presenting', 'popouts', 'verseaudio',
  'notes', 'dictionary', 'commentary', 'compare', 'harmony', 'plan', 'memory', 'handouts', 'teacher', 'topics', 'slides',
] as const

export type HelpTopic = (typeof HELP_TOPICS)[number]

/** A finished video as listed in the bundled catalog.json ({ "videos": VideoEntry[] }). */
export interface VideoEntry {
  id: string
  number: number
  title: string
  seconds: number
  topics: HelpTopic[]
}

/** "13-lessons-teach": two digits, a dash, lowercase words joined by dashes. */
export const VIDEO_ID = /^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/

function isEntry(v: unknown): v is VideoEntry {
  if (typeof v !== 'object' || v === null) return false
  const e = v as Record<string, unknown>
  return (
    typeof e.id === 'string' && VIDEO_ID.test(e.id) &&
    typeof e.number === 'number' && Number.isInteger(e.number) && e.number >= 0 &&
    typeof e.title === 'string' && e.title.trim() !== '' &&
    typeof e.seconds === 'number' && Number.isFinite(e.seconds) && e.seconds > 0 &&
    Array.isArray(e.topics) && e.topics.every(t => (HELP_TOPICS as readonly unknown[]).includes(t))
  )
}

/** The catalog's good entries, in number order; anything malformed is dropped. */
export function validateVideoCatalog(raw: unknown): VideoEntry[] {
  const list = (raw as { videos?: unknown } | null)?.videos
  if (!Array.isArray(list)) return []
  return list.filter(isEntry).sort((a, b) => a.number - b.number)
}

export function formatLength(seconds: number): string {
  const s = Math.round(seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function videosForTopic(videos: VideoEntry[], topic: HelpTopic): VideoEntry[] {
  return videos.filter(v => v.topics.includes(topic))
}

export const videoUrl = (id: string, kind: 'mp4' | 'vtt') => `app-video://local/${id}.${kind}`
