import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { ffmpeg, probeSeconds } from './ffmpeg'

export { parseDuration } from './ffmpeg'

/** The scene's audio file among the folder's names: "<scene>.wav" first, then "<scene>.mp3"; case is ignored. */
export function findSceneAudio(names: string[], scene: string): string | null {
  for (const ext of ['.wav', '.mp3']) {
    const hit = names.find(n => n.toLowerCase() === `${scene}${ext}`)
    if (hit) return hit
  }
  return null
}

const SILENCE = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence='

/** ffmpeg audio filter: cuts leading and trailing silence down to `keep` seconds (reversing to reach the end). */
export function trimSilenceFilter(keep = 0.5): string {
  return `${SILENCE}${keep},areverse,${SILENCE}${keep},areverse`
}

/**
 * Trims each scene's audio into workDir (48 kHz stereo WAV, so every scene clip has the same audio format) and measures it.
 * Scenes with no file are left out of the map.
 */
export function prepareAudio(audioDir: string, workDir: string, scenes: string[]): Map<string, { file: string; seconds: number }> {
  const names = existsSync(audioDir) ? readdirSync(audioDir) : []
  const out = new Map<string, { file: string; seconds: number }>()
  mkdirSync(workDir, { recursive: true })
  for (const scene of scenes) {
    const name = findSceneAudio(names, scene)
    if (!name) continue
    const file = join(workDir, `${scene}.wav`)
    ffmpeg(['-i', join(audioDir, name), '-af', trimSilenceFilter(), '-ar', '48000', '-ac', '2', file])
    out.set(scene, { file, seconds: probeSeconds(file) })
  }
  return out
}
