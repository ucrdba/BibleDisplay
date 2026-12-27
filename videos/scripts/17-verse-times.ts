import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Director, VideoScript } from '../tool/model'
import { ROOT } from '../tool/app'
import { workFolder } from '../tool/workFolder'
import { helpAt, verseBox, verseNumber } from './ui'

const JOHN = 43
const CHAPTERS = ['01', '02', '03', '04', '05', '06', '07', '08'].map(n => `John ${n}.mp3`)

const audio = (d: Director) => d.page.getByRole('group', { name: 'Audio' })
const settings = (d: Director) => d.page.getByRole('dialog', { name: 'Audio settings' })
const recordings = (d: Director) => settings(d).getByRole('region', { name: 'My recordings' })
const button = (d: Director, name: string | RegExp) => recordings(d).getByRole('button', { name })
/** The stand-in speech tool's folder in this run's settings folder (set in setup). */
let pack = ''

export const verseTimes: VideoScript = {
  async setup(d) {
    // A demo recordings folder under the repo (git-ignored, no Windows user name in its path): copies of the project's
    // own short test recording, named as chapters. Never the teacher's real recordings.
    const base = workFolder(ROOT, ['_verse-times'])
    const folder = join(base, 'My recordings')
    mkdirSync(folder)
    // The LibriVox folder too, so the dialog never shows the default Documents path (which holds the Windows user name).
    const librivox = join(base, 'LibriVox')
    mkdirSync(librivox)
    for (const name of CHAPTERS) copyFileSync(join(ROOT, 'e2e', 'fixtures', 'John 03.mp3'), join(folder, name))
    // A stand-in speech tool already "downloaded" into this run's settings folder: a couple of seconds a chapter.
    const userData = await d.app.evaluate(({ app }) => app.getPath('userData'))
    pack = join(userData, 'speech', '1')
    mkdirSync(pack, { recursive: true })
    writeFileSync(join(pack, 'pack.json'), JSON.stringify({ version: 1, command: [process.execPath, join(ROOT, 'videos', 'tool', 'demo-find-words.cjs')] }))
    const choose = (kind: string) =>
      d.page.evaluate(k => (window as unknown as { bible: { control: { chooseAudioFolder(k: string): Promise<unknown> } } }).bible.control.chooseAudioFolder(k), kind)
    await d.stubDialogs({ open: librivox })
    await choose('librivox')
    await d.stubDialogs({ open: folder })
    await choose('own')
    await d.page.reload()
    await verseBox(d).waitFor()
    await verseBox(d).fill('jn 3')
    await verseBox(d).press('Enter')
    await verseNumber(d, JOHN, 3, 16).waitFor()
    await audio(d).getByRole('button', { name: 'Audio settings' }).waitFor()
  },
  scenes: [
    {
      narration:
        'This video shows how Bible Display finds where each verse starts in your own recordings, so you can play from any verse.',
    },
    {
      narration:
        'Open Audio settings with the gear button. Under My recordings, below your folder, click Find verse times.',
      run: async d => {
        await d.click(audio(d).getByRole('button', { name: 'Audio settings' }))
        await d.point(recordings(d))
        await d.pause(500)
        await d.click(button(d, 'Find verse times…'))
        await d.pause(500)
      },
    },
    {
      narration:
        'A note explains what happens. Bible Display listens to each recording. A whole Bible takes several hours, overnight on most laptops. The first time, it downloads the speech tool, about 250 megabytes, once. Click Start.',
      run: async d => {
        await d.point(recordings(d).getByText(/listens to each recording/))
        await d.pause(2500)
        await d.click(button(d, 'Start'))
      },
    },
    {
      narration:
        'It works through your recordings one chapter at a time, and after a few chapters it shows about how long is left. You can keep using Bible Display while it works.',
      run: async d => {
        await recordings(d).getByText(/Finding verse times: chapter/).waitFor({ timeout: 20_000 })
        await d.point(recordings(d).getByText(/Finding verse times: chapter/))
        await d.pause(3000)
      },
    },
    {
      narration: 'Pause stops it for now, for example while you teach. Resume carries on where it was.',
      run: async d => {
        await d.click(button(d, 'Pause'))
        await d.pause(1500)
        await d.click(button(d, 'Resume'))
        await d.pause(800)
      },
    },
    {
      narration:
        'Stop ends it. The chapters already done keep their verse times, and the button now says Carry on finding verse times, even after you close Bible Display.',
      run: async d => {
        await d.click(button(d, 'Stop'))
        await d.point(button(d, /^Carry on finding verse times/))
        await d.pause(1500)
      },
    },
    {
      narration: 'Click it to finish the rest. When it is done, it says how many chapters have verse times.',
      run: async d => {
        // Off camera: the rest goes quicker, so the end fits this scene.
        writeFileSync(join(pack, 'delay.txt'), '800')
        await d.click(button(d, /^Carry on finding verse times/))
        await recordings(d).getByText(/Verse times found for/).waitFor({ timeout: 60_000 })
        await d.point(recordings(d).getByText(/Verse times found for/))
        await d.pause(900)
        await d.click(settings(d).getByRole('button', { name: 'Close audio settings' }))
      },
    },
    {
      narration: 'Now right-click any verse, and choose Play from verse. The reading starts right there.',
      run: async d => {
        await d.click(verseNumber(d, JOHN, 3, 16), { right: true })
        await d.click(d.page.getByRole('menuitem', { name: 'Play from verse 16' }))
        await d.pause(1800)
        await d.click(audio(d).getByRole('button', { name: 'Pause' }))
      },
    },
    {
      narration: 'You will find all of this in Help, under Starting the audio on a verse.',
      run: async d => helpAt(d, 'Starting the audio on a verse'),
    },
  ],
}
