import type { VideoScript } from '../tool/model'

/** Each video's script, by video id (videos/list.ts). Videos with no entry have no script yet. */
export const SCRIPTS: Record<string, VideoScript> = {}
