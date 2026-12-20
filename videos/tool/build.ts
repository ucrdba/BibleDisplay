import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { VideoEntry } from '../../src/shared/videos'
import { pad2, sceneId, videoId, type VideoInfo } from '../list'
import { ROOT } from './app'
import { concatList, displayFrom, ENCODE, fadePlan, popoutBox, sceneArgs, TITLE_SECONDS, titleArgs } from './assemble'
import { prepareAudio } from './audio'
import { sceneCues, toSrt, toVtt, type Cue } from './captions'
import { remuxWithDuration } from './capture'
import { ffmpeg, probeVideo } from './ffmpeg'
import { contentCrop } from './layout'
import type { RecordingLog, SceneLog, VideoScript } from './model'
import { cutScene, narrationSeconds } from './timing'
import { labelSvg, renderPng, titleSvg } from './titleCard'

/** Probes a window recording; MediaRecorder's WebM has no duration until it is remuxed, which is done the first time. */
function probeRecording(file: string): ReturnType<typeof probeVideo> {
  try {
    return probeVideo(file)
  } catch {
    remuxWithDuration(file)
    return probeVideo(file)
  }
}

/** Builds one video from its recording and the audio in videos/audio: scene clips, the finished MP4 and captions. */
export function buildVideo(info: VideoInfo, script: VideoScript, o: { recordings?: string; out?: string } = {}) {
  const id = videoId(info)
  const rec = o.recordings ?? join(ROOT, 'videos', 'recordings', id)
  const out = o.out ?? join(ROOT, 'videos', 'out')
  const logFile = join(rec, 'log.json')
  if (!existsSync(logFile)) throw new Error(`${id} has not been recorded yet: npm run videos:record -- ${info.number}`)
  const log = JSON.parse(readFileSync(logFile, 'utf8')) as RecordingLog
  if (log.scenes.length !== script.scenes.length) {
    throw new Error(`${id}: the script has ${script.scenes.length} scenes but the recording has ${log.scenes.length}; record it again.`)
  }
  const scenesDir = join(out, 'scenes', pad2(info.number))
  mkdirSync(scenesDir, { recursive: true })
  const ids = script.scenes.map((_, i) => sceneId(info, i))
  const audio = prepareAudio(join(ROOT, 'videos', 'audio'), join(rec, 'audio'), ids)
  const studyFile = join(rec, log.study.file)
  const studyCrop = contentCrop(probeRecording(studyFile), log.study.content, log.study.scale)
  const displayFile = log.display ? join(rec, log.display.file) : null
  const displayCrop = log.display && displayFile
    ? contentCrop(probeRecording(displayFile), log.display.content, log.display.scale)
    : null
  const popoutFile = log.popout ? join(rec, log.popout.file) : null
  const popoutCrop = log.popout && popoutFile
    ? contentCrop(probeRecording(popoutFile), log.popout.content, log.popout.scale)
    : null
  const label = join(rec, 'label.png')
  renderPng(labelSvg(), label)
  const popoutLabel = join(rec, 'label-popout.png')
  if (log.popout) renderPng(labelSvg('In its own window'), popoutLabel)
  const fades = fadePlan(log.scenes.map(s => (s.tv ? 'tv' : s.popout ? 'popout' : false)))
  const clips: string[] = []
  const cues: Cue[] = []
  const overruns: string[] = []
  let t = TITLE_SECONDS
  // A scene marked tv always gets the inset; displayFrom throws, naming the scene, when the display was not recorded.
  const tvInset = (scene: SceneLog) => {
    if (!scene.tv) return null
    const from = displayFrom(scene, log.display)
    if (!displayFile || !displayCrop) throw new Error(`Scene ${scene.id} shows the monitor or projector, but there is no display recording.`)
    return { file: displayFile, from, crop: displayCrop }
  }
  const popoutInset = (scene: SceneLog) => {
    const from = displayFrom(scene, log.popout ?? null, 'a pop-out window')
    if (!popoutFile || !popoutCrop || !log.popout) throw new Error(`Scene ${scene.id} shows a pop-out window, but there is no recording of one.`)
    return { file: popoutFile, from, crop: popoutCrop, box: popoutBox(log.popout.content) }
  }
  for (const [i, scene] of log.scenes.entries()) {
    const narration = script.scenes[i].narration
    const a = audio.get(ids[i]) ?? null
    const cut = cutScene(scene, log.study.t0, narrationSeconds(narration, a?.seconds ?? null))
    if (cut.overrun) overruns.push(ids[i])
    const clip = join(scenesDir, `${ids[i]}.mp4`)
    ffmpeg(
      sceneArgs({
        study: { file: studyFile, from: cut.from, crop: studyCrop },
        display: scene.popout ? popoutInset(scene) : tvInset(scene),
        fade: fades[i],
        length: cut.length,
        recorded: cut.recorded,
        pad: cut.pad,
        audio: a?.file ?? null,
        label: scene.popout ? popoutLabel : label,
        out: clip,
      }),
    )
    const own = sceneCues(narration, 0, cut.length)
    writeFileSync(join(scenesDir, `${ids[i]}.vtt`), toVtt(own))
    writeFileSync(join(scenesDir, `${ids[i]}.srt`), toSrt(own))
    cues.push(...sceneCues(narration, t, cut.length))
    clips.push(clip)
    t += cut.length
  }
  const titlePng = join(rec, 'title.png')
  renderPng(titleSvg(info.title, readFileSync(join(ROOT, 'resources', 'icon.png'))), titlePng)
  const titleClip = join(rec, 'title.mp4')
  ffmpeg(titleArgs(titlePng, titleClip))
  const list = join(rec, 'concat.txt')
  writeFileSync(list, concatList([titleClip, ...clips]))
  const mp4 = join(out, `${id}.mp4`)
  // The pictures are copied; the sound is encoded again so each clip's AAC start-up padding doesn't add up into a gap.
  const audioEncode = ENCODE.slice(ENCODE.indexOf('-c:a'))
  ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-c:v', 'copy', ...audioEncode, '-movflags', '+faststart', mp4])
  writeFileSync(join(out, `${id}.vtt`), toVtt(cues))
  writeFileSync(join(out, `${id}.srt`), toSrt(cues))
  const entry: VideoEntry = { id, number: info.number, title: info.title, seconds: Math.round(t * 10) / 10, topics: info.topics }
  return { entry, bytes: statSync(mp4).size, overruns }
}
