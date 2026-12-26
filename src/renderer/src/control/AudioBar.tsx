import { chapterKey, NOT_RECORDED, type AudioSpeed } from '../../../shared/audio'
import { chapterLabel, type ChapterRef } from '../../../shared/chapters'
import type { ChapterAudioView } from './useChapterAudio'
import { VolumeControl } from './VolumeControl'

interface Props {
  /** The chapter the bar plays; null when there is none. */
  chapter: ChapterRef | null
  player: ChapterAudioView
  /** The verse being read, or null. */
  verse?: number | null
  /** Goes to the verse being read; left out when it is not in the text shown. */
  onVerse?(): void
  /** The verse being read is marked (the same choice as in Settings). */
  marking: boolean
  onMarking(on: boolean): void
  /** Percent. */
  volume: number
  muted: boolean
  onVolume(volume: number): void
  onMute(): void
  speed: AudioSpeed
  onSpeed(): void
  onSettings(): void
}

/** "3:12", or "1:02:05" past an hour. */
export function formatTime(t: number): string {
  const s = Math.max(0, Math.floor(t))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

/** The slim player under the reading pane. */
export function AudioBar({ chapter, player, verse = null, onVerse, marking, onMarking, volume, muted, onVolume, onMute, speed, onSpeed, onSettings }: Props) {
  if (player.status === 'unset') {
    return (
      <div className="audio-bar" role="group" aria-label="Audio">
        <button type="button" className="btn" onClick={onSettings}>
          Set up audio…
        </button>
      </div>
    )
  }
  const playing = player.status === 'playing'
  const canPlay = player.status === 'ready' || player.status === 'playing' || player.status === 'paused'
  const message =
    player.status === 'none'
      ? chapter
        ? NOT_RECORDED.includes(chapterKey(chapter))
          ? `${chapterLabel(chapter)} isn't in the LibriVox reading`
          : `No recording for ${chapterLabel(chapter)}`
        : 'No chapter to play'
      : player.status === 'error'
        ? "Can't play this recording"
        : null
  return (
    <div className="audio-bar" role="group" aria-label="Audio">
      <button
        type="button"
        className="btn audio-bar__play"
        aria-label={playing ? 'Pause' : 'Play'}
        title={playing ? 'Pause (Ctrl+Space)' : 'Play (Ctrl+Space)'}
        disabled={!canPlay}
        onClick={player.toggle}
      >
        {playing ? '⏸' : '▶'}
      </button>
      {chapter &&
        (verse !== null && onVerse ? (
          <button type="button" className="link-btn audio-bar__chapter" title="Go to the verse being read" onClick={onVerse}>
            {chapterLabel(chapter)}:{verse}
          </button>
        ) : (
          <span className="audio-bar__chapter">
            {chapterLabel(chapter)}
            {verse !== null && `:${verse}`}
          </span>
        ))}
      {message ? (
        <span className="audio-bar__message">{message}</span>
      ) : (
        <>
          <input
            type="range"
            className="audio-bar__progress"
            aria-label="Position in the chapter"
            min={0}
            max={player.length}
            step={0.1}
            value={Math.min(player.position, player.length)}
            disabled={!canPlay || player.length === 0}
            onChange={e => player.seek(Number(e.target.value))}
          />
          <span className="audio-bar__time">
            {formatTime(player.position)} / {player.length > 0 ? formatTime(player.length) : '–:––'}
          </span>
        </>
      )}
      <VolumeControl volume={volume} muted={muted} onVolume={onVolume} onMute={onMute} />
      <button type="button" className="btn" aria-label={`Speed ${speed}×`} title="Reading speed" onClick={onSpeed}>
        {speed}×
      </button>
      {player.audio && (
        <button
          type="button"
          className={`btn audio-bar__mark${marking ? ' is-on' : ''}`}
          aria-pressed={marking}
          disabled={!player.audio.verseStarts}
          title={
            !player.audio.verseStarts
              ? 'This recording has no verse times, so the verse being read cannot be tracked'
              : marking
                ? 'Stop tracking the verse being read'
                : 'Track the verse being read'
          }
          onClick={() => onMarking(!marking)}
        >
          Track verse
        </button>
      )}
      {player.audio && <span className="audio-bar__voice">{player.audio.voice}</span>}
      <button type="button" className="icon-btn" aria-label="Audio settings" title="Audio settings" onClick={onSettings}>
        ⚙
      </button>
    </div>
  )
}
