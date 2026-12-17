import type { VideoScript } from '../tool/model'
import { lessonsTeach } from './13-lessons-teach'

/** Each video's script, by video id (videos/list.ts). Videos with no entry have no script yet. */
export const SCRIPTS: Record<string, VideoScript> = {
  '13-lessons-teach': lessonsTeach,
}
