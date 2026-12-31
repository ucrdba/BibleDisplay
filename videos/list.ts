import type { HelpTopic } from '../src/shared/videos'

/** One instruction video. `target` is the length to aim for, as said in the voice-over document. */
export interface VideoInfo {
  number: number
  slug: string
  title: string
  target: string
  topics: HelpTopic[]
}

export const VIDEOS: VideoInfo[] = [
  { number: 0, slug: 'overview', title: 'Overview', target: '6 min', topics: [] },
  { number: 1, slug: 'first-start', title: 'Installing and first start', target: '2 min', topics: ['window'] },
  { number: 2, slug: 'finding-verses', title: 'Finding verses', target: '2 min', topics: ['typing'] },
  { number: 3, slug: 'searching', title: 'Searching words and phrases', target: '2 min', topics: ['search', 'regex'] },
  { number: 4, slug: 'browsing', title: 'Browsing books and chapters', target: '1½ min', topics: ['browse'] },
  { number: 5, slug: 'reading', title: 'Reading', target: '2 min', topics: ['reading', 'style', 'strongs'] },
  { number: 6, slug: 'presenting', title: 'Presenting on a monitor or projector', target: '2½ min', topics: ['presenting'] },
  { number: 7, slug: 'maps', title: 'Bible maps', target: '2 min', topics: ['maps'] },
  { number: 8, slug: 'audio', title: 'Chapter audio', target: '1½ min', topics: ['audio'] },
  { number: 9, slug: 'cross-references', title: 'Cross-references', target: '1½ min', topics: ['crossrefs'] },
  { number: 10, slug: 'highlights', title: 'Highlights, bold and underline', target: '1½ min', topics: ['highlights'] },
  { number: 11, slug: 'lessons-build', title: 'Lessons 1: building a lesson', target: '2½ min', topics: ['lessons'] },
  { number: 12, slug: 'lessons-export', title: 'Lessons 2: saving a lesson as Word or PDF', target: '1½ min', topics: ['lessons'] },
  { number: 13, slug: 'lessons-teach', title: 'Lessons 3: teaching from a lesson', target: '2 min', topics: ['lessons'] },
  { number: 14, slug: 'saving', title: 'Saving, printing and exporting', target: '1½ min', topics: ['saving', 'export'] },
  { number: 15, slug: 'settings', title: 'Settings and keyboard shortcuts', target: '2 min', topics: ['settings', 'shortcuts'] },
  { number: 16, slug: 'popouts', title: 'Pop-out windows', target: '1 min', topics: ['popouts'] },
  { number: 17, slug: 'verse-times', title: 'Verse times for your own recordings', target: '1½ min', topics: ['verseaudio'] },
  { number: 18, slug: 'following-audio', title: 'Following the audio', target: '2 min', topics: ['audio', 'verseaudio'] },
  { number: 19, slug: 'word-study', title: 'Word study, dictionary and commentary', target: '2 min', topics: ['strongs', 'dictionary', 'commentary'] },
  { number: 20, slug: 'notes', title: 'Notes on verses', target: '2 min', topics: ['notes'] },
  { number: 21, slug: 'compare', title: 'Comparing translations', target: '2 min', topics: ['compare'] },
  { number: 22, slug: 'harmony', title: 'Harmony of the Gospels', target: '1½ min', topics: ['harmony'] },
  { number: 23, slug: 'reading-plan', title: 'Yearly reading plan', target: '1½ min', topics: ['plan'] },
  { number: 24, slug: 'memory-verses', title: 'Memory verses', target: '2 min', topics: ['memory'] },
  { number: 25, slug: 'handouts', title: 'Student handouts', target: '2 min', topics: ['handouts'] },
  { number: 26, slug: 'teacher-view', title: 'Teacher view', target: '2 min', topics: ['teacher'] },
  { number: 27, slug: 'topics', title: 'Finding verses by subject', target: '2 min', topics: ['topics'] },
  { number: 28, slug: 'slides', title: 'Your own slides in a lesson', target: '2½ min', topics: ['slides', 'lessons'] },
]

export const pad2 = (n: number) => String(n).padStart(2, '0')
export const videoId = (v: VideoInfo) => `${pad2(v.number)}-${v.slug}`
/** Scenes are counted from 1: the first scene of video 13 is 13-01. */
export const sceneId = (v: VideoInfo, index: number) => `${pad2(v.number)}-${pad2(index + 1)}`

/** A video by its number ("13", "7") or its id ("13-lessons-teach"). */
export function findVideo(arg: string): VideoInfo | undefined {
  if (/^\d{1,2}$/.test(arg)) return VIDEOS.find(v => v.number === Number(arg))
  return VIDEOS.find(v => videoId(v) === arg)
}
