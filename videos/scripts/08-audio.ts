import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import type { Director, VideoScript } from '../tool/model'
import { copyDemoAudio, findDemoAudio } from '../tool/demo'
import { ROOT } from '../tool/app'
import { helpAt, verseBox } from './ui'

const audio = (d: Director) => d.page.getByRole('group', { name: 'Audio' })
const settings = (d: Director) => d.page.getByRole('dialog', { name: 'Audio settings' })

export const chapterAudio: VideoScript = {
  async setup(d) {
    // Only the public-domain LibriVox recording of Psalm 23, copied into this run's own folder.
    const documents = await d.app.evaluate(({ app }) => app.getPath('documents'))
    const file = findDemoAudio(ROOT, documents)
    if (!file) throw new Error('Video 08 needs the LibriVox recording bible_052_kjv_64kb.mp3 in data/source/audio or Documents\\Bible Display Audio.')
    // Folders under the repo (git-ignored), so no path on screen holds the user's Windows name: not even the default
    // Documents\\Bible Display Audio, which the app would show until a folder is chosen.
    const base = join(ROOT, 'videos', 'recordings', '_audio')
    rmSync(base, { recursive: true, force: true })
    const empty = join(base, 'empty')
    mkdirSync(empty, { recursive: true })
    const reading = copyDemoAudio(file, join(base, 'reading'))
    await d.stubDialogs({ open: empty })
    await d.page.evaluate(() =>
      (window as unknown as { bible: { control: { chooseAudioFolder(k: string): Promise<unknown> } } }).bible.control.chooseAudioFolder('librivox'),
    )
    await d.page.reload()
    // The Change... button asks for a folder: the stand-in answers with the folder holding the recording.
    await d.stubDialogs({ open: reading })
    await verseBox(d).waitFor()
    await verseBox(d).fill('ps 23')
    await verseBox(d).press('Enter')
    await d.page.locator('.reading__verse.is-selected').first().waitFor()
    await audio(d).getByRole('button', { name: 'Set up audio…' }).waitFor()
  },
  scenes: [
    {
      narration: 'This video shows how to have Bible Display read a chapter aloud: setting up the audio, then playing and pausing.',
    },
    {
      narration:
        'The bar at the bottom of the reading pane plays the chapter you are reading. Until audio is set up, it says Set up audio. Click it.',
      run: async d => {
        await d.point(audio(d))
        await d.click('Set up audio…')
        await d.pause(700)
      },
    },
    {
      narration:
        'The Download button fetches the free LibriVox reading of the whole Bible, once, about 2.9 gigabytes. After that it works without the internet. We will not click it now.',
      run: async d => {
        await d.point(settings(d).getByRole('button', { name: /^Download/ }))
        await d.pause(500)
      },
    },
    {
      narration: 'If the reading is already on this computer, click Change, and choose the folder that holds it.',
      run: async d => {
        await d.click(settings(d).getByRole('region', { name: 'LibriVox reading' }).getByRole('button', { name: 'Change…' }))
        await d.pause(1500)
        await d.click(settings(d).getByRole('button', { name: 'Close audio settings' }))
        await d.pause(600)
      },
    },
    {
      narration:
        'Now the bar has a play button, and shows the chapter, Psalm 23. Click the play button, and the chapter is read aloud.',
      run: async d => {
        await d.click(audio(d).getByRole('button', { name: 'Play' }))
        await d.pause(3500)
      },
    },
    {
      narration:
        'Click the button again to pause. Ctrl+Space does the same from anywhere, as long as the cursor is not in a text box.',
      run: async d => {
        await d.click(audio(d).getByRole('button', { name: 'Pause' }))
        await d.pause(700)
        await d.press('Control+Space')
        await d.pause(2000)
        await d.press('Control+Space')
        await d.pause(500)
      },
    },
    {
      narration:
        'Click the bar, or drag it, to jump to another place in the chapter. The time beside it shows where you are.',
      run: async d => {
        await d.click(audio(d).getByRole('slider', { name: 'Position in the chapter' }))
        await d.pause(900)
      },
    },
    {
      narration:
        'The speed button steps through three quarters, normal, one and a quarter, and one and a half times. The sound comes from this computer, never from the monitor or projector.',
      run: async d => {
        await d.click(audio(d).getByRole('button', { name: /^Speed/ }))
        await d.pause(900)
      },
    },
    {
      narration:
        'Open Audio settings again with the gear button. Tick Auto-continue, and the reading goes on into the next chapter, with the text moving along.',
      run: async d => {
        await d.click(audio(d).getByRole('button', { name: 'Audio settings' }))
        await d.point(settings(d).getByRole('checkbox', { name: /Auto-continue/ }))
        await d.pause(600)
        await d.click(settings(d).getByRole('button', { name: 'Close audio settings' }))
      },
    },
    {
      narration: 'You will find all of this in Help, under Listening to the Bible.',
      run: async d => helpAt(d, 'Listening to the Bible'),
    },
  ],
}
