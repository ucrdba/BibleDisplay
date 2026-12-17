import { join } from 'node:path'
import type { Locator } from '@playwright/test'
import { setClipboard, stubDialogs } from '../../e2e/support/standIns'
import { displayWindow, placeDisplay, type VideoApp } from './app'
import { openRecorder, startCapture, stopCapture } from './capture'
import type { Director, Target, WindowLog } from './model'
import { clickRing, installPointer, keyLabel, movePointer, showKey } from './pointer'

/** Pacing, in milliseconds. */
export const GLIDE_MS = 450
export const SETTLE_MS = 250
export const AFTER_MS = 350
export const TYPE_DELAY_MS = 70

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

export class VideoDirector implements Director {
  private recorder: Awaited<ReturnType<typeof openRecorder>> | null = null
  private study: WindowLog | null = null
  private display: WindowLog | null = null
  private displayStarting: Promise<void> | null = null

  constructor(
    private readonly v: VideoApp,
    /** The video's recordings folder. */
    private readonly dir: string,
  ) {}

  get app() {
    return this.v.app
  }
  get page() {
    return this.v.page
  }
  get work() {
    return this.v.work
  }

  private locate(t: Target): Locator {
    return typeof t === 'string' ? this.page.getByRole('button', { name: t, exact: true }) : t
  }

  private async glideTo(t: Target): Promise<{ x: number; y: number }> {
    const loc = this.locate(t)
    await loc.waitFor({ state: 'visible', timeout: 10_000 })
    await loc.scrollIntoViewIfNeeded()
    const box = await loc.boundingBox()
    if (!box) throw new Error(`Not on screen: ${loc}`)
    const p = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }
    await this.page.evaluate(movePointer, { ...p, ms: GLIDE_MS })
    await this.page.mouse.move(p.x, p.y)
    await sleep(GLIDE_MS + SETTLE_MS)
    return p
  }

  async point(t: Target): Promise<void> {
    await this.glideTo(t)
    await this.afterAction()
  }

  async click(t: Target, o: { right?: boolean; double?: boolean } = {}): Promise<void> {
    await this.glideTo(t)
    await this.page.evaluate(clickRing)
    const loc = this.locate(t)
    if (o.double) await loc.dblclick()
    else await loc.click({ button: o.right ? 'right' : 'left' })
    await sleep(AFTER_MS)
    await this.afterAction()
  }

  async type(t: Target, text: string, o: { enter?: boolean } = {}): Promise<void> {
    await this.click(t)
    const loc = this.locate(t)
    await loc.fill('')
    await loc.pressSequentially(text, { delay: TYPE_DELAY_MS })
    await sleep(AFTER_MS)
    if (o.enter) await this.press('Enter')
    await this.afterAction()
  }

  async press(key: string): Promise<void> {
    await this.page.evaluate(showKey, keyLabel(key))
    await sleep(SETTLE_MS)
    await this.page.keyboard.press(key)
    await sleep(AFTER_MS)
    await this.afterAction()
  }

  async drag(from: Target, to: Target): Promise<void> {
    const a = await this.glideTo(from)
    await this.page.mouse.down()
    const box = await this.locate(to).boundingBox()
    if (!box) throw new Error(`Not on screen: ${this.locate(to)}`)
    const b = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }
    await this.page.evaluate(movePointer, { ...b, ms: GLIDE_MS * 2 })
    await this.page.mouse.move(b.x, b.y, { steps: Math.max(10, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 20)) })
    await sleep(SETTLE_MS)
    await this.page.mouse.up()
    await sleep(AFTER_MS)
    await this.afterAction()
  }

  async pause(ms: number): Promise<void> {
    await sleep(ms)
  }

  stubDialogs(o: { open?: string | null; save?: string | null }): Promise<void> {
    return stubDialogs(this.app, o)
  }

  setClipboard(text: string): Promise<void> {
    return setClipboard(this.app, text)
  }

  /** Installs the pointer and starts recording the study window (and the display, if it is open). */
  async startRecording(): Promise<void> {
    await this.page.evaluate(installPointer)
    this.recorder = await openRecorder(this.app)
    const s = await startCapture(this.app, this.recorder, 'study', join(this.dir, 'study.webm'))
    this.study = { file: 'study.webm', t0: s.t0, stoppedAt: null, content: s.content, scale: s.scale }
    await this.afterAction()
  }

  /** Called after every action: starts recording the display window as soon as it appears. */
  async afterAction(): Promise<void> {
    if (!this.recorder || this.display || this.displayStarting) return
    if (!(await displayWindow(this.v))) return
    this.displayStarting = (async () => {
      await placeDisplay(this.v)
      const d = await startCapture(this.app, this.recorder!, 'display', join(this.dir, 'display.webm'))
      this.display = { file: 'display.webm', t0: d.t0, stoppedAt: null, content: d.content, scale: d.scale }
    })()
    await this.displayStarting
  }

  async stopRecording(): Promise<{ study: WindowLog; display: WindowLog | null }> {
    if (!this.recorder || !this.study) throw new Error('Not recording.')
    if (this.display) this.display.stoppedAt = (await stopCapture(this.recorder, 'display')).stoppedAt
    this.study.stoppedAt = (await stopCapture(this.recorder, 'study')).stoppedAt
    return { study: this.study, display: this.display }
  }
}
