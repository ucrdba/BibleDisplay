import { mkdtempSync, renameSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ElectronApplication, Page } from '@playwright/test'
import { ffmpeg } from './ffmpeg'
import { RECORDER_PAGE } from './layout'

type Which = 'study' | 'display' | 'popout'

/**
 * Opens a hidden window inside the app that records the other windows. Node is enabled there to write the files. Its page
 * is a file (a data: page is not a secure context, so it has no navigator.mediaDevices).
 */
export async function openRecorder(app: ElectronApplication): Promise<Page> {
  const file = join(mkdtempSync(join(tmpdir(), 'bd-video-recorder-')), RECORDER_PAGE)
  writeFileSync(file, '<!DOCTYPE html><title>recorder</title>')
  await app.evaluate(({ BrowserWindow }, file) => {
    const rec = new BrowserWindow({
      show: false,
      webPreferences: { nodeIntegration: true, contextIsolation: false, sandbox: false, backgroundThrottling: false },
    })
    void rec.loadFile(file)
  }, file)
  let page: Page | undefined
  for (let i = 0; i < 100 && !page; i++) {
    page = app.windows().find(w => w.url().endsWith(RECORDER_PAGE))
    if (!page) await new Promise(r => setTimeout(r, 100))
  }
  if (!page) throw new Error('The recorder window did not open.')
  await page.waitForLoadState('domcontentloaded')
  return page
}

/**
 * Starts recording a window to a WebM file; returns when recording has started, with the window's size for cropping.
 * t0 is when the recording was started (Date.now()): the file's time 0 is its first frame, which comes about 0.1 s later.
 * The 'start' event is no good for this: it can come a second or more after the first frame. Window captures have frames
 * only when the window changes (and now and then otherwise), so the file ends at the last frame, up to about a second
 * before the stop.
 */
export async function startCapture(
  app: ElectronApplication,
  recorder: Page,
  which: Which,
  file: string,
): Promise<{ t0: number; content: { width: number; height: number }; scale: number }> {
  const win = await app.evaluate(({ BrowserWindow, screen }, { which, recorderPage }) => {
    const w = BrowserWindow.getAllWindows().find(b => {
      const url = b.webContents.getURL()
      if (url.endsWith(recorderPage)) return false
      // A pop-out window (a section in its own window) is about:blank: the study window draws into it.
      if (which === 'popout') return url === 'about:blank'
      return which === 'display' ? url.includes('#/display') : !url.includes('#/display') && url !== 'about:blank'
    })
    if (!w) return null
    const [width, height] = w.getContentSize()
    return { sourceId: w.getMediaSourceId(), content: { width, height }, scale: screen.getDisplayMatching(w.getBounds()).scaleFactor }
  }, { which, recorderPage: RECORDER_PAGE })
  if (!win) throw new Error(`There is no ${which} window to record.`)
  const t0 = await recorder.evaluate(
    async ({ which, sourceId, file }) => {
      const g = window as unknown as { require(m: string): any; __captures?: Record<string, unknown> }
      const fs = g.require('fs')
      const { Buffer } = g.require('buffer')
      fs.writeFileSync(file, Buffer.alloc(0))
      const constraints = { audio: false, video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: sourceId, maxFrameRate: 30 } } }
      const stream = await navigator.mediaDevices.getUserMedia(constraints as unknown as MediaStreamConstraints)
      // VP8: VP9 lags well behind at 1920×1080 and loses the last second or two at the stop.
      const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8', videoBitsPerSecond: 16_000_000 })
      const state = { rec, stream, queue: Promise.resolve(), t0: 0, stoppedAt: null as number | null }
      // Chunks are written in order: each waits for the one before.
      rec.ondataavailable = e => {
        state.queue = state.queue.then(async () => fs.appendFileSync(file, Buffer.from(await e.data.arrayBuffer())))
      }
      rec.onstop = () => {
        state.stoppedAt ??= Date.now()
      }
      // The window closed (e.g. the display after Stop): stop recording it.
      stream.getVideoTracks()[0].onended = () => {
        if (rec.state !== 'inactive') rec.stop()
      }
      ;(g.__captures ??= {})[which] = state
      await new Promise<void>(res => {
        rec.onstart = () => res()
        state.t0 = Date.now()
        rec.start(1000)
      })
      return state.t0
    },
    { which, sourceId: win.sourceId, file },
  )
  return { t0, content: win.content, scale: win.scale }
}

/** Stops a recording and waits until its file is fully written. */
export async function stopCapture(recorder: Page, which: Which): Promise<{ stoppedAt: number | null }> {
  const stoppedAt = await recorder.evaluate(async which => {
    const s = (window as unknown as { __captures: Record<string, any> }).__captures[which]
    if (s.rec.state !== 'inactive') {
      await new Promise(res => {
        s.rec.addEventListener('stop', res, { once: true })
        s.rec.stop()
      })
    }
    await s.queue
    for (const t of s.stream.getTracks()) t.stop()
    return s.stoppedAt as number | null
  }, which)
  return { stoppedAt }
}

/**
 * MediaRecorder writes WebM with no duration and no seek index. Copying the streams into a new file (no re-encoding)
 * writes both, so ffprobe can read the length and ffmpeg can seek in it. Replaces the file.
 */
export function remuxWithDuration(file: string): void {
  const tmp = file.replace(/\.webm$/i, '.remux.webm')
  ffmpeg(['-i', file, '-c', 'copy', tmp])
  renameSync(tmp, file)
}
