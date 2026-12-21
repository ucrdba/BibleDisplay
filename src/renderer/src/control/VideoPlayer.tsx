import { useEffect } from 'react'
import { videoUrl, type VideoEntry } from '../../../shared/videos'

interface Props {
  video: VideoEntry
  /** Show captions on (Settings). Off, they stay one click away in the player's own menu. */
  captions: boolean
  onClose(): void
}

/** Plays an instruction video over the Help panel, in this window only (never on the display). */
export function VideoPlayer({ video, captions, onClose }: Props) {
  useEffect(() => {
    // Capture phase on window: runs before the study window's own key handler, which ignores handled keys.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'F1') return
      e.stopPropagation()
      // In full screen, Esc belongs to the browser (it leaves full screen); the player stays open.
      if (e.key === 'Escape' && document.fullscreenElement) return
      e.preventDefault()
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return (
    <div
      className="video-player"
      role="dialog"
      aria-modal="true"
      aria-label={video.title}
      onClick={e => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="video-player__box">
        <div className="video-player__bar">
          <h3>{video.title}</h3>
          <button type="button" className="icon-btn" aria-label="Close video" onClick={onClose}>
            ✕
          </button>
        </div>
        {/* crossOrigin: the captions come from app-video:, another origin than the page. */}
        <video src={videoUrl(video.id, 'mp4')} controls autoPlay crossOrigin="anonymous">
          <track kind="captions" src={videoUrl(video.id, 'vtt')} srcLang="en" label="English" default={captions} />
        </video>
      </div>
    </div>
  )
}
