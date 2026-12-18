import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { sceneId } from '../list'
import { launchVideoApp, placeDisplay, ROOT } from './app'
import { TITLE_SECONDS } from './assemble'
import { buildVideo } from './build'
import { openRecorder, remuxWithDuration, startCapture, stopCapture } from './capture'
import { ffmpeg, probeSeconds, probeVideo, requireTools } from './ffmpeg'
import { contentCrop } from './layout'
import type { RecordingLog, VideoScript, WindowLog } from './model'
import { recordVideo } from './record'

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

/** How far the mp4's length may be from the recorded time (one frame at 30 fps, and rounding). */
const LENGTH_TOLERANCE = 0.1

/**
 * Checks one window's recording: size, that the file's length fits the time recorded (from the start of the recording
 * to its stop), and that the frame crops to 1920×1080. Then converts it the way the videos will be made (30 fps, the last
 * frame held to the stop time) and checks that the mp4 is as long as the recorded time.
 */
function checkWindow(dir: string, name: string, w: WindowLog, minSpan: number): void {
  const span = ((w.stoppedAt ?? Date.now()) - w.t0) / 1000
  const file = join(dir, w.file)
  remuxWithDuration(file)
  const frame = probeVideo(file)
  const crop = contentCrop(frame, w.content, w.scale)
  // Window captures have frames only when the window changes, so the file can end up to a second before the stop. The
  // last frame is held to the stop time, and the frame rate is evened out.
  // The last frame's own length is not known exactly, so pad generously and cut at the stop time.
  const gap = Math.max(0, span - frame.seconds) + 0.5
  const out = join(dir, file.endsWith('.webm') ? w.file.replace(/\.webm$/, '.mp4') : `${name}.mp4`)
  ffmpeg([
    '-i', file, '-vf',
    `crop=${crop.width}:${crop.height}:${crop.x}:${crop.y},scale=1920:1080,fps=30,tpad=stop_mode=clone:stop_duration=${gap.toFixed(3)}`,
    '-an', '-t', span.toFixed(3), out,
  ])
  const seconds = probeSeconds(out)
  console.log(
    `${name}: captured ${frame.width}×${frame.height}, ${frame.seconds.toFixed(2)} s; content ${w.content.width}×${w.content.height} at ${w.scale}×, ` +
      `crop ${JSON.stringify(crop)}; mp4 ${seconds.toFixed(2)} s; recorded for ${span.toFixed(2)} s`,
  )
  if (span < minSpan) throw new Error(`${name}: recorded for only ${span.toFixed(2)} s; expected at least ${minSpan} s`)
  // The file runs from the first frame (just after t0) to the last, which may be up to about a second before the stop.
  if (frame.seconds > span + 0.3 || frame.seconds < span - 1.5) {
    throw new Error(`${name}: the file is ${frame.seconds.toFixed(2)} s long but was recorded for ${span.toFixed(2)} s`)
  }
  if (Math.abs(seconds - span) > LENGTH_TOLERANCE) {
    throw new Error(`${name}: the mp4 is ${seconds.toFixed(2)} s long but was recorded for ${span.toFixed(2)} s`)
  }
  if (frame.width < crop.width || frame.height < crop.height) throw new Error(`${name}: the capture is smaller than the window's content`)
}

async function checkCapture(): Promise<void> {
  const dir = join(ROOT, 'videos', 'recordings', 'check')
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const v = await launchVideoApp()
  try {
    await v.page.getByRole('button', { name: 'Present ▶' }).click()
    for (let i = 0; i < 50 && !v.app.windows().some(w => w.url().includes('#/display')); i++) await sleep(100)
    await placeDisplay(v)
    const recorder = await openRecorder(v.app)
    const study = await startCapture(v.app, recorder, 'study', join(dir, 'study.webm'))
    const display = await startCapture(v.app, recorder, 'display', join(dir, 'display.webm'))
    await sleep(1000)
    await v.page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill('ps 23')
    await v.page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').press('Enter')
    await sleep(2000)
    const stopped = { display: await stopCapture(recorder, 'display'), study: await stopCapture(recorder, 'study') }
    checkWindow(dir, 'study', { file: 'study.webm', ...study, stoppedAt: stopped.study.stoppedAt }, 2.5)
    checkWindow(dir, 'display', { file: 'display.webm', ...display, stoppedAt: stopped.display.stoppedAt }, 2.5)
    console.log(`Capture check passed. Look at ${dir}\\study.mp4 and display.mp4: no window frame should show.`)
  } finally {
    await v.close()
  }
}

const CHECK_INFO = { number: 99, slug: 'check', title: 'Recording check', target: '', topics: [] }
const CHECK_SCRIPT: VideoScript = {
  scenes: [
    {
      narration: 'Type a reference in the verse box and press Enter.',
      run: async d => {
        await d.type(d.page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23'), 'ps 23', { enter: true })
        if (!(await d.page.evaluate(() => !!document.getElementById('video-pointer')))) throw new Error('The pointer is not in the study window.')
      },
    },
    {
      narration: 'Click Present, and the monitor or projector shows the passage.',
      tv: true,
      run: async d => {
        await d.click('Present ▶')
        await d.press('n')
      },
    },
  ],
}

async function checkDirector(): Promise<void> {
  const dir = join(ROOT, 'videos', 'recordings', 'check-video')
  const { log, overruns } = await recordVideo(CHECK_INFO, CHECK_SCRIPT, { dir })
  const saved = JSON.parse(readFileSync(join(dir, 'log.json'), 'utf8')) as RecordingLog
  if (saved.scenes.length !== 2 || !saved.display) throw new Error('The check video did not record both scenes and the display.')
  if (saved.scenes[0].end - saved.scenes[0].start < 3000) throw new Error('Scene 1 was not held for its narration.')
  // Present is clicked about 0.7 s into scene 2 (glide and settle); the display's recording must start soon after it.
  const lag = saved.display.t0 - saved.scenes[1].start
  console.log(`Display recording started ${(lag / 1000).toFixed(2)} s after scene 2 began (Present is clicked about 0.7 s in).`)
  if (lag > 3000) throw new Error(`The display recording started ${lag} ms after the Present scene began.`)
  checkWindow(dir, 'check-video study', saved.study, 3)
  checkWindow(dir, 'check-video display', saved.display, 1)
  console.log(
    `Director check passed (overruns: ${overruns.join(', ') || 'none'}).`,
    log.scenes.map(s => `${s.id} ${(s.end - s.start) / 1000}s`),
  )
  checkBuild(dir)
}

/** Builds the check video from the director check's recording and checks the finished file. */
function checkBuild(recordings: string): void {
  const outDir = join(ROOT, 'videos', 'recordings', 'check-out')
  rmSync(outDir, { recursive: true, force: true })
  const built = buildVideo(CHECK_INFO, CHECK_SCRIPT, { recordings, out: outDir })
  const final = probeVideo(join(outDir, '99-check.mp4'))
  if (final.width !== 1920 || final.height !== 1080 || !final.hasAudio) {
    throw new Error(`The check video is ${final.width}×${final.height}, audio: ${final.hasAudio}`)
  }
  if (Math.abs(final.seconds - built.entry.seconds) > 0.3) {
    throw new Error(`The check video is ${final.seconds} s; expected ${built.entry.seconds} s`)
  }
  // Every scene clip must be exactly its scene's length, or the captions drift: together with the title they make the video.
  let total = TITLE_SECONDS
  for (const [i, s] of CHECK_SCRIPT.scenes.entries()) {
    const clip = join(outDir, 'scenes', '99', `${sceneId(CHECK_INFO, i)}.mp4`)
    const seconds = probeSeconds(clip)
    total += seconds
    console.log(`  scene clip ${clip}: ${seconds.toFixed(3)} s${s.tv ? ' (with the monitor inset)' : ''}`)
  }
  if (Math.abs(total - built.entry.seconds) > LENGTH_TOLERANCE) {
    throw new Error(`The title and scene clips add up to ${total.toFixed(3)} s; the video should be ${built.entry.seconds} s`)
  }
  console.log(
    `Build check passed: ${join(outDir, '99-check.mp4')} (${final.seconds.toFixed(1)} s). ` +
      'Watch it: title card, then two scenes, the monitor inset in the second.',
  )
}

async function main(): Promise<void> {
  requireTools()
  await checkCapture()
  await checkDirector()
}

main().catch(e => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
