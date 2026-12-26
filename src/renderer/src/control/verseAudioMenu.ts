import type { ChapterRef } from '../../../shared/chapters'
import type { VerseRef } from '../../../shared/pickerSelection'
import type { AudioStatus } from './useChapterAudio'

export interface VerseAudioInfo {
  verse: number
  /** The verse's start was corrected: "Use the automatic time" is offered. */
  fixed: boolean
  /** The audio is playing or paused, so "Verse N starts here" has a place to use. */
  canMark: boolean
}

export interface VerseAudioActions extends VerseAudioInfo {
  /** The verse is in another selected passage, whose recording is not open: it can be played, but not corrected. */
  playOnly?: boolean
  onPlay(): void
  onMark(): void
  onEarlier(): void
  onLater(): void
  onAutomatic(): void
}

/** The verse-audio items for a right-clicked verse; null unless the audio bar's chapter is the verse's and has verse starts. */
export function verseAudioItems(o: {
  verse: VerseRef
  chapter: ChapterRef | null
  audio: { verseStarts: number[] | null; fixedVerses: number[] } | null
  status: AudioStatus
}): VerseAudioInfo | null {
  const { verse, chapter, audio, status } = o
  if (!chapter || chapter.bookId !== verse.bookId || chapter.chapter !== verse.chapter) return null
  if (!audio?.verseStarts || verse.verse < 1 || verse.verse > audio.verseStarts.length) return null
  if (status !== 'ready' && status !== 'playing' && status !== 'paused') return null
  return { verse: verse.verse, fixed: audio.fixedVerses.includes(verse.verse), canMark: status !== 'ready' }
}
