import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { sceneId, videoId, type VideoInfo } from '../list'
import { launchVideoApp, ROOT } from './app'
import { prepareAudio } from './audio'
import { DISPLAY_WAIT_MS, VideoDirector } from './director'
import type { RecordingLog, SceneLog, VideoScript } from './model'
import { holdUntil, narrationSeconds } from './timing'

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

/** Records one video: the study window (and the display while it is open) plus a log of scene times. */
export async function recordVideo(
  info: VideoInfo,
  script: VideoScript,
  o: { dir?: string } = {},
): Promise<{ log: RecordingLog; overruns: string[] }> {
  const id = videoId(info)
  const dir = o.dir ?? join(ROOT, 'videos', 'recordings', id)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const ids = script.scenes.map((_, i) => sceneId(info, i))
  const audio = prepareAudio(join(ROOT, 'videos', 'audio'), join(dir, 'audio'), ids)
  const v = await launchVideoApp()
  const d = new VideoDirector(v, dir)
  const scenes: SceneLog[] = []
  const overruns: string[] = []
  try {
    if (script.setup) await script.setup(d)
    await d.startRecording()
    await sleep(500)
    for (const [i, scene] of script.scenes.entries()) {
      const start = Date.now()
      try {
        await scene.run?.(d)
      } catch (e) {
        throw new Error(`${ids[i]}: ${e instanceof Error ? e.message.split('\n')[0] : e}`)
      }
      if (scene.tv && scene.popout) throw new Error(`${ids[i]}: a scene can show the display or a pop-out window, not both.`)
      if (scene.tv) await d.afterAction(DISPLAY_WAIT_MS)
      if (scene.popout) await d.watchPopout(DISPLAY_WAIT_MS)
      const actionsEnd = Date.now()
      if (scene.tv && !d.recordingDisplay) throw new Error(`${ids[i]}: the scene is marked tv, but the display was never opened and recorded.`)
      if (scene.popout && !d.recordingPopout) {
        throw new Error(`${ids[i]}: the scene is marked popout, but no pop-out window was opened and recorded.`)
      }
      const { until, overrun } = holdUntil(start, actionsEnd, narrationSeconds(scene.narration, audio.get(ids[i])?.seconds ?? null))
      if (overrun) overruns.push(ids[i])
      await sleep(until - Date.now())
      scenes.push({ id: ids[i], start, actionsEnd, end: Date.now(), tv: scene.tv ?? false, popout: scene.popout ?? false })
    }
    const windows = await d.stopRecording()
    const log: RecordingLog = { video: id, recordedAt: new Date().toISOString(), ...windows, scenes }
    writeFileSync(join(dir, 'log.json'), JSON.stringify(log, null, 2))
    return { log, overruns }
  } finally {
    await v.close()
  }
}
