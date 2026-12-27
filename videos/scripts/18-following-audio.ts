import type { Director, VideoScript } from '../tool/model'
import { copyDemoAudio, findDemoAudio } from '../tool/demo'
import { ROOT } from '../tool/app'
import { workFolder } from '../tool/workFolder'
import { displayBar, helpAt, helpHeading, openPassage, verseText, viewButton } from './ui'

/** The LibriVox recordings holding John 3 and Psalm 23. */
const FILES = ['bible_099_kjv_64kb.mp3', 'bible_052_kjv_64kb.mp3']

const audio = (d: Director) => d.page.getByRole('group', { name: 'Audio' })
const inBar = (d: Director, name: string | RegExp) => audio(d).getByRole('button', { name })
const menuItem = (d: Director, name: string) => d.page.getByRole('menuitem', { name, exact: true })
const volume = (d: Director) => d.page.getByRole('dialog', { name: 'Volume' })
/** Shows another part of the chapter, as the mouse wheel does. */
const scrollAway = (d: Director) => d.page.locator('.reading-pane__scroll').evaluate(el => el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }))

export const followingAudio: VideoScript = {
  async setup(d) {
    // Only the public-domain LibriVox recordings these scenes play, in a folder whose name may be seen.
    const documents = await d.app.evaluate(({ app }) => app.getPath('documents'))
    const base = workFolder(ROOT, ['_following'])
    let folder = ''
    for (const name of FILES) {
      const file = findDemoAudio(ROOT, documents, name)
      if (!file) throw new Error(`Video 18 needs the LibriVox recording ${name} in data/source/audio or Documents\\Bible Display Audio.`)
      folder = copyDemoAudio(file, base)
    }
    await d.stubDialogs({ open: folder })
    await d.page.evaluate(() =>
      (window as unknown as { bible: { control: { chooseAudioFolder(k: string): Promise<unknown> } } }).bible.control.chooseAudioFolder('librivox'),
    )
    await d.page.reload()
    // Verse 14, so the reading soon goes past it and the class sees the whole chapter.
    await openPassage(d, 'jn 3:14')
    await inBar(d, 'Play').waitFor()
  },
  scenes: [
    {
      narration:
        'This video shows how to follow the reading: start it at any verse, see which verse is being read, show it to the class, and play only the verses you choose.',
    },
    {
      narration:
        'Right-click a verse, here John 3, verse 14, and choose Play from verse. The reading starts there. This works at once with the LibriVox reading. Your own recordings need their verse times first, and there is a video on that.',
      run: async d => {
        await d.click(verseText(d, '43.3.14'), { right: true })
        await d.pause(900)
        await d.click(menuItem(d, 'Play from verse 14'))
      },
    },
    {
      narration:
        'The verse being read has an orange background, and the text scrolls to keep it in view. The audio bar names the verse too.',
      run: async d => {
        await d.point(inBar(d, /^John 3:/))
        await d.pause(2500)
      },
    },
    {
      narration:
        'If you scroll away to look at something else, the text stays where you put it. Click the verse on the audio bar to go back to where the reading is.',
      run: async d => {
        await scrollAway(d)
        await d.pause(3500)
        await d.click(inBar(d, /^John 3:/))
        await d.pause(1200)
      },
    },
    {
      narration:
        'Track verse, on the audio bar, turns this off and on. Orange means it is on. Only you see the orange mark.',
      run: async d => {
        await d.click(inBar(d, 'Track verse'))
        await d.pause(1500)
        await d.click(inBar(d, 'Track verse'))
        await d.pause(900)
      },
    },
    {
      narration:
        'To show the class where the reading is, click Present, and tick Follow audio. The monitor or projector shows the chapter, with the verse being read standing out, and scrolls along.',
      tv: true,
      run: async d => {
        await d.click('Present ▶')
        await d.click(displayBar(d).getByRole('checkbox', { name: 'Follow audio' }))
        await d.pause(5000)
      },
    },
    {
      narration:
        'To play only the verses you picked, choose Selected verses, above the text, and press play. Here they are John 3:16, and the start of Psalm 23. Each passage is read in turn, with a short pause between them, and the bar shows which one it is.',
      tv: true,
      run: async d => {
        await d.click(inBar(d, 'Pause'))
        await d.type(d.page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23'), 'jn 3:16; ps 23:1-3', { enter: true })
        await d.click(viewButton(d, 'Selected verses'))
        await d.click(inBar(d, 'Play'))
        await d.point(audio(d).getByText('1 of 2'))
        await d.pause(3000)
      },
    },
    {
      narration:
        'The speaker button opens the volume. Drag the slider up or down. The button under it mutes the reading, and brings the sound back.',
      run: async d => {
        await d.click(inBar(d, /^Volume/))
        await d.click(volume(d).getByRole('slider', { name: 'Volume' }))
        await d.pause(900)
        await d.click(volume(d).getByRole('button', { name: 'Mute' }))
        await d.pause(900)
        await d.click(volume(d).getByRole('button', { name: 'Unmute' }))
        await d.press('Escape')
      },
    },
    {
      narration:
        'If a verse starts in the wrong place, right-click it while its chapter is on the audio bar. You can start it half a second earlier or later, and hear it at once.',
      run: async d => {
        await d.click(inBar(d, 'Pause'))
        await d.click(viewButton(d, 'Chapter'))
        await d.click(verseText(d, '19.23.2').or(verseText(d, '43.3.16')).first(), { right: true })
        await d.point(d.page.getByRole('menuitem', { name: 'Start ½ second earlier' }))
        await d.point(d.page.getByRole('menuitem', { name: 'Start ½ second later' }))
        await d.pause(900)
        await d.press('Escape')
      },
    },
    {
      narration:
        'You will find all of this in Help, under Listening to the Bible, and Starting the audio on a verse.',
      run: async d => {
        await helpAt(d, 'Listening to the Bible')
        await d.pause(500)
        await d.point(helpHeading(d, 'Starting the audio on a verse'))
      },
    },
  ],
}
