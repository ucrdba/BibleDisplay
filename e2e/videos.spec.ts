import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { existsSync, mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { VideoEntry } from '../src/shared/videos'

/*
 * Plays a bundled instruction video in the real app (real Chromium): the app-video: scheme serves the video with range
 * requests, seeking works, the captions load and show, and Esc closes the player but not Help. Needs the finished videos
 * in videos/out (git-ignored); without them the test is skipped.
 */

const ROOT = resolve(__dirname, '..')
const HAVE_VIDEOS = existsSync(join(ROOT, 'videos', 'out', 'catalog.json'))

let app: ElectronApplication
let page: Page
let userData = ''

test.skip(!HAVE_VIDEOS, 'No finished videos in videos/out.')

test.beforeAll(async () => {
  userData = mkdtempSync(join(tmpdir(), 'bd-e2e-videos-'))
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${userData}`], cwd: ROOT })
  page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible({ timeout: 30_000 })
})

test.afterAll(async () => {
  await app?.close()
  if (userData !== '') rmSync(userData, { recursive: true, force: true })
})

test('plays a help video with seeking and captions, and Esc closes only the player', async () => {
  const { videos } = JSON.parse(readFileSync(join(ROOT, 'videos', 'out', 'catalog.json'), 'utf8')) as { videos: VideoEntry[] }
  await page.keyboard.press('F1')
  const help = page.getByRole('dialog', { name: 'Help' })
  await expect(help).toBeVisible()
  await expect(help.locator('.help-videos li')).toHaveCount(videos.length)

  await help.locator('.help-videos').getByRole('button', { name: '▶ Lessons 3: teaching from a lesson' }).click()
  const player = page.getByRole('dialog', { name: 'Lessons 3: teaching from a lesson' })
  await expect(player).toBeVisible()
  const video = player.locator('video')

  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThanOrEqual(1)
  const duration = await video.evaluate((v: HTMLVideoElement) => v.duration)
  expect(Math.abs(duration - videos.find(v => v.number === 13)!.seconds)).toBeLessThan(1)

  // Seeking far ahead needs range requests from app-video:.
  await video.evaluate(async (v: HTMLVideoElement) => {
    v.pause()
    await new Promise<void>((done, fail) => {
      v.addEventListener('seeked', () => done(), { once: true })
      v.addEventListener('error', () => fail(new Error(`video error ${v.error?.code}`)), { once: true })
      v.currentTime = 30
    })
  })
  expect(Math.abs((await video.evaluate((v: HTMLVideoElement) => v.currentTime)) - 30)).toBeLessThan(1)
  expect(await video.evaluate((v: HTMLVideoElement) => v.error)).toBeNull()

  // The captions come from app-video: too, and are on by default.
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => ({ mode: v.textTracks[0]?.mode, cues: v.textTracks[0]?.cues?.length ?? 0 })))
    .toMatchObject({ mode: 'showing' })
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.textTracks[0]?.cues?.length ?? 0)).toBeGreaterThan(0)
  expect(await video.evaluate((v: HTMLVideoElement) => v.querySelector('track')!.readyState)).toBe(2)

  await page.keyboard.press('Escape')
  await expect(player).toBeHidden()
  await expect(help).toBeVisible()
})
