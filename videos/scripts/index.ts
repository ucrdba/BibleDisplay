import type { VideoScript } from '../tool/model'
import { overview } from './00-overview'
import { firstStart } from './01-first-start'
import { findingVerses } from './02-finding-verses'
import { searching } from './03-searching'
import { browsing } from './04-browsing'
import { reading } from './05-reading'
import { lessonsTeach } from './13-lessons-teach'

/** Each video's script, by video id (videos/list.ts). Videos with no entry have no script yet. */
export const SCRIPTS: Record<string, VideoScript> = {
  '00-overview': overview,
  '01-first-start': firstStart,
  '02-finding-verses': findingVerses,
  '03-searching': searching,
  '04-browsing': browsing,
  '05-reading': reading,
  '13-lessons-teach': lessonsTeach,
}
