import { join } from 'node:path'
import type { Locator } from '@playwright/test'
import { stubDialogs } from '../../e2e/support/standIns'
import { displayWindow, placeDisplay, popoutWindow, type VideoApp } from './app'
import { openRecorder, startCapture, stopCapture } from './capture'
import type { Director, Target, WindowLog } from './model'
import { clickRing, installPointer, keyLabel, movePointer, showKey } from './pointer'

/** Pacing, in milliseconds. */
export const GLIDE_MS = 450
export const SETTLE_MS = 250
export const AFTER_MS = 350
export const TYPE_DELAY_MS = 70
/** How long to wait for the display window after something that presents. */
export const DISPLAY_WAIT_MS = 2000

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

export class VideoDirector implements Director {
  private recorder: Awaited<ReturnType<typeof openRecorder>> | null = null
  private study: WindowLog | null = null
  private display: WindowLog | null = null
  private displayStarting: Promise<void> | null = null
  private popout: WindowLog | null = null
  private popoutStarting: Promise<void> | null = null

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
    // The real mouse arrives when the arrow does.
    await sleep(GLIDE_MS)
    await this.page.mouse.move(p.x, p.y)
    await sleep(SETTLE_MS)
    return p
  }

  async point(t: Target): Promise<void> {
    await this.glideTo(t)
    await this.afterAction()
  }

  /** Clicking something that presents (a button named Present) opens the display: wait for its window. */
  private static mayPresent(t: Target): boolean {
    return /present/i.test(String(t))
  }

  async click(t: Target, o: { right?: boolean; double?: boolean } = {}): Promise<void> {
    await this.glideTo(t)
    await this.page.evaluate(clickRing)
    const loc = this.locate(t)
    if (o.double) await loc.dblclick()
    else await loc.click({ button: o.right ? 'right' : 'left' })
    await sleep(AFTER_MS)
    await this.afterAction(VideoDirector.mayPresent(t) ? DISPLAY_WAIT_MS : 0)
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
    const ms = GLIDE_MS * 2
    await this.page.evaluate(movePointer, { ...b, ms })
    // The dragged item follows the arrow: move the real mouse in small steps over the same time.
    const steps = Math.max(10, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 20))
    for (let i = 1; i <= steps; i++) {
      const f = i / steps
      const e = f * f * (3 - 2 * f) // close to the arrow's ease
      await this.page.mouse.move(a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e)
      await sleep(ms / steps)
    }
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

  /** Installs the pointer and starts recording the study window (and the display, if it is open). */
  async startRecording(): Promise<void> {
    await this.page.evaluate(installPointer)
    this.recorder = await openRecorder(this.app)
    const s = await startCapture(this.app, this.recorder, 'study', join(this.dir, 'study.webm'))
    this.study = { file: 'study.webm', t0: s.t0, stoppedAt: null, content: s.content, scale: s.scale }
    await this.afterAction()
  }

  /** Called after every action: starts recording the display window, and a pop-out window, as soon as they appear. */
  async afterAction(waitMs = 0): Promise<void> {
    await this.watchPopout(0)
    if (!this.recorder || this.display) return
    if (this.displayStarting) return this.displayStarting
    const until = Date.now() + waitMs
    while (!(await displayWindow(this.v))) {
      if (Date.now() >= until) return
      await sleep(100)
    }
    this.displayStarting = (async () => {
      await placeDisplay(this.v)
      const d = await startCapture(this.app, this.recorder!, 'display', join(this.dir, 'display.webm'))
      this.display = { file: 'display.webm', t0: d.t0, stoppedAt: null, content: d.content, scale: d.scale }
    })()
    await this.displayStarting
  }

  /**
   * Starts recording the first pop-out window as soon as it appears, waiting up to waitMs for it. Only the first is
   * recorded: when it closes (Bring back), its recording stops with it.
   */
  async watchPopout(waitMs: number): Promise<void> {
    if (!this.recorder || this.popout) return
    if (this.popoutStarting) return this.popoutStarting
    const until = Date.now() + waitMs
    while (!(await popoutWindow(this.v))) {
      if (Date.now() >= until) return
      await sleep(100)
    }
    this.popoutStarting = (async () => {
      const p = await startCapture(this.app, this.recorder!, 'popout', join(this.dir, 'popout.webm'))
      this.popout = { file: 'popout.webm', t0: p.t0, stoppedAt: null, content: p.content, scale: p.scale }
    })()
    await this.popoutStarting
  }

  /** Whether a pop-out window is being recorded. */
  get recordingPopout(): boolean {
    return this.popout !== null
  }

  /** Whether the display window is being recorded. */
  get recordingDisplay(): boolean {
    return this.display !== null
  }

  async stopRecording(): Promise<{ study: WindowLog; display: WindowLog | null; popout: WindowLog | null }> {
    if (!this.recorder || !this.study) throw new Error('Not recording.')
    if (this.display) this.display.stoppedAt = (await stopCapture(this.recorder, 'display')).stoppedAt
    if (this.popout) this.popout.stoppedAt = (await stopCapture(this.recorder, 'popout')).stoppedAt
    this.study.stoppedAt = (await stopCapture(this.recorder, 'study')).stoppedAt
    return { study: this.study, display: this.display, popout: this.popout }
  }
}
