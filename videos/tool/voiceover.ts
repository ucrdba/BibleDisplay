import { sceneId, videoId, type VideoInfo } from '../list'
import type { VideoScript } from './model'
import { estimateSeconds } from './timing'

const HOW_TO = [
  'Record one file per scene and save it in `videos/audio/` with the name shown (WAV or MP3).',
  'Read the words as written; a short breath of silence at each end is fine (longer silences are trimmed to half a second).',
  'To redo a line, record that one scene again and run `npm run videos:build`.',
].join('\n')

const secs = (n: number) => `${Math.round(n)} s`

export function renderVoiceover(videos: VideoInfo[], scripts: Record<string, VideoScript>): string {
  let scenes = 0
  let seconds = 0
  const parts: string[] = []
  for (const v of videos) {
    const head = `## ${String(v.number).padStart(2, '0')} · ${v.title} (aim for ${v.target})`
    const script = scripts[videoId(v)]
    if (!script) {
      parts.push(`${head}\n\nNo script yet.`)
      continue
    }
    const body = script.scenes.map((s, i) => {
      const id = sceneId(v, i)
      const est = estimateSeconds(s.narration)
      scenes++
      seconds += est
      return `### ${id} · about ${secs(est)}\n\nSave as \`videos/audio/${id}.wav\` (or .mp3)\n\n> ${s.narration}`
    })
    parts.push([head, ...body].join('\n\n'))
  }
  return `# Bible Display videos: voice-over script\n\n${HOW_TO}\n\n${scenes} scenes, about ${secs(seconds)} of narration.\n\n${parts.join('\n\n')}\n`
}
