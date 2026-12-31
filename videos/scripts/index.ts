import type { VideoScript } from '../tool/model'
import { overview } from './00-overview'
import { firstStart } from './01-first-start'
import { findingVerses } from './02-finding-verses'
import { searching } from './03-searching'
import { browsing } from './04-browsing'
import { reading } from './05-reading'
import { presenting } from './06-presenting'
import { mapsVideo } from './07-maps'
import { chapterAudio } from './08-audio'
import { crossReferences } from './09-cross-references'
import { highlights } from './10-highlights'
import { lessonsBuild } from './11-lessons-build'
import { lessonsExport } from './12-lessons-export'
import { lessonsTeach } from './13-lessons-teach'
import { saving } from './14-saving'
import { settingsVideo } from './15-settings'
import { popouts } from './16-popouts'
import { verseTimes } from './17-verse-times'
import { followingAudio } from './18-following-audio'
import { wordStudy } from './19-word-study'
import { notesVideo } from './20-notes'
import { compareVideo } from './21-compare'
import { harmonyVideo } from './22-harmony'
import { readingPlan } from './23-reading-plan'
import { memoryVerses } from './24-memory-verses'
import { handouts } from './25-handouts'
import { teacherView } from './26-teacher-view'
import { topicsVideo } from './27-topics'
import { slidesVideo } from './28-slides'

/** Each video's script, by video id (videos/list.ts). Videos with no entry have no script yet. */
export const SCRIPTS: Record<string, VideoScript> = {
  '00-overview': overview,
  '01-first-start': firstStart,
  '02-finding-verses': findingVerses,
  '03-searching': searching,
  '04-browsing': browsing,
  '05-reading': reading,
  '06-presenting': presenting,
  '07-maps': mapsVideo,
  '08-audio': chapterAudio,
  '09-cross-references': crossReferences,
  '10-highlights': highlights,
  '11-lessons-build': lessonsBuild,
  '12-lessons-export': lessonsExport,
  '13-lessons-teach': lessonsTeach,
  '14-saving': saving,
  '15-settings': settingsVideo,
  '16-popouts': popouts,
  '17-verse-times': verseTimes,
  '18-following-audio': followingAudio,
  '19-word-study': wordStudy,
  '20-notes': notesVideo,
  '21-compare': compareVideo,
  '22-harmony': harmonyVideo,
  '23-reading-plan': readingPlan,
  '24-memory-verses': memoryVerses,
  '25-handouts': handouts,
  '26-teacher-view': teacherView,
  '27-topics': topicsVideo,
  '28-slides': slidesVideo,
}
