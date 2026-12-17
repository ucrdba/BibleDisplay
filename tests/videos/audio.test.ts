import { describe, expect, it } from 'vitest'
import { findSceneAudio, parseDuration, trimSilenceFilter } from '../../videos/tool/audio'

describe('scene audio files', () => {
  it('finds a scene\'s WAV or MP3, preferring WAV, ignoring case and other files', () => {
    expect(findSceneAudio(['13-01.mp3', '13-02.WAV', 'notes.txt'], '13-01')).toBe('13-01.mp3')
    expect(findSceneAudio(['13-01.mp3', '13-02.WAV'], '13-02')).toBe('13-02.WAV')
    expect(findSceneAudio(['13-01.mp3', '13-01.wav'], '13-01')).toBe('13-01.wav')
    expect(findSceneAudio(['13-011.wav', 'x13-01.wav'], '13-01')).toBeNull()
  })

  it('trims leading and trailing silence over half a second, keeping half a second', () => {
    const f = trimSilenceFilter()
    expect(f).toBe(
      'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.5,areverse,' +
        'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.5,areverse',
    )
  })

  it('reads ffprobe\'s duration', () => {
    expect(parseDuration('12.345000\r\n')).toBe(12.345)
    expect(() => parseDuration('N/A')).toThrow(/duration/)
  })
})
