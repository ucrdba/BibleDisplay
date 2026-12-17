import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { launchVideoApp, placeDisplay, ROOT } from './app'
import { openRecorder, remuxWithDuration, startCapture, stopCapture } from './capture'
import { ffmpeg, probeSeconds, probeVideo, requireTools } from './ffmpeg'
import { contentCrop } from './layout'

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

/**
 * Records both windows for a few seconds and checks the files: size, that their length matches the time recorded (from
 * the start of the recording to its stop), and that the frame crops to 1920×1080.
 */
async function main(): Promise<void> {
  requireTools()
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
    for (const [name, w] of [['study', study], ['display', display]] as const) {
      const span = ((stopped[name].stoppedAt ?? Date.now()) - w.t0) / 1000
      const file = join(dir, `${name}.webm`)
      remuxWithDuration(file)
      const frame = probeVideo(file)
      const crop = contentCrop(frame, w.content, w.scale)
      // The cropped frame, scaled to the video frame at 30 fps: what the videos will be made from. Window captures have
      // frames only when the window changes, so the frame rate is evened out here.
      const out = join(dir, `${name}.mp4`)
      ffmpeg(['-i', file, '-vf', `crop=${crop.width}:${crop.height}:${crop.x}:${crop.y},scale=1920:1080,fps=30`, '-an', out])
      const seconds = probeSeconds(out)
      console.log(
        `${name}: captured ${frame.width}×${frame.height}, ${frame.seconds.toFixed(2)} s; content ${w.content.width}×${w.content.height} at ${w.scale}×, ` +
          `crop ${JSON.stringify(crop)}; cropped mp4 ${seconds.toFixed(2)} s; recorded for ${span.toFixed(2)} s`,
      )
      if (span < 2.5) throw new Error(`${name}: recorded for only ${span.toFixed(2)} s; expected at least 3 s`)
      // The file runs from the first frame (just after t0) to the last, which may be up to about a second before the stop.
      if (frame.seconds > span + 0.3 || frame.seconds < span - 1.5) {
        throw new Error(`${name}: the file is ${frame.seconds.toFixed(2)} s long but was recorded for ${span.toFixed(2)} s`)
      }
      if (frame.width < crop.width || frame.height < crop.height) throw new Error(`${name}: the capture is smaller than the window's content`)
    }
    console.log(`Check passed. Look at ${dir}\\study.mp4 and display.mp4: no window frame should show.`)
  } finally {
    await v.close()
  }
}

main().catch(e => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
