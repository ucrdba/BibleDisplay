import type { Director, VideoScript } from '../tool/model'
import { ROOT } from '../tool/app'
import { copyDemoAudio, findDemoAudio, writeDemoLesson } from '../tool/demo'
import { workFolder } from '../tool/workFolder'
import { clickWord, displayBar, dragWords, helpAt, myWork, openMyWork, verseBox } from './ui'

const teacher = (d: Director) => d.page.getByRole('region', { name: 'Teacher view' })
const part = (d: Director, name: string) => teacher(d).getByRole('region', { name, exact: true })
const step = (d: Director, n: number) => myWork(d).locator('.lesson-step__open').nth(n - 1)
/** A verse in the picture of what the class sees. */
const classVerse = (d: Director, key: string) => part(d, 'The class sees').locator(`[data-verse-key="${key}"]`)
const audio = (d: Director) => teacher(d).getByRole('group', { name: 'Audio' })
const marks = (d: Director) => d.page.getByRole('toolbar', { name: 'Highlight selected words' })
/** A time some minutes from now, as the time box takes it. */
const inMinutes = (n: number) => {
  const t = new Date(Date.now() + n * 60_000)
  return [t.getHours(), t.getMinutes()].map(x => String(x).padStart(2, '0')).join(':')
}

export const teacherView: VideoScript = {
  async setup(d) {
    // The public-domain LibriVox recording of Psalm 23, in a folder whose name may be seen.
    const file = findDemoAudio(ROOT, await d.app.evaluate(({ app }) => app.getPath('documents')))
    if (!file) throw new Error('Video 26 needs the LibriVox recording of Psalm 23 in data/source/audio or Documents\\Bible Display Audio.')
    await d.stubDialogs({ open: copyDemoAudio(file, workFolder(ROOT, ['_teacher'])) })
    await d.page.evaluate(() =>
      (window as unknown as { bible: { control: { chooseAudioFolder(k: string): Promise<unknown> } } }).bible.control.chooseAudioFolder('librivox'),
    )
    await d.page.reload()
    await verseBox(d).waitFor()
    await openMyWork(d, 'Lesson', false)
    await d.stubDialogs({ open: writeDemoLesson(d.work) })
    await myWork(d).getByRole('button', { name: 'Open…', exact: true }).click()
    await step(d, 1).click()
    await d.page.locator('.reading__verse.is-selected').first().waitFor()
  },
  scenes: [
    {
      narration:
        'This video shows the teacher view: what you need while you teach, on one screen, that the class never sees.',
    },
    {
      narration:
        'Open your lesson and click Present. Then click Teacher view, or press T. It fills this window, so maximize the window to fill your screen.',
      run: async d => {
        await d.click('Present ▶')
        await d.pause(700)
        await d.click('Teacher view')
        await d.pause(700)
      },
    },
    {
      narration:
        'The class sees is a picture of the monitor or projector. My note is your own note for this step, in large letters. Next is the step that comes after this one.',
      run: async d => {
        await d.point(part(d, 'The class sees'))
        await d.pause(1500)
        await d.point(part(d, 'My note'))
        await d.pause(1500)
        await d.point(part(d, 'Next'))
      },
    },
    {
      narration:
        'A plus and A minus, beside My note, make your note bigger or smaller.',
      run: async d => {
        await d.click(part(d, 'My note').getByTitle('Bigger note'))
        await d.click(part(d, 'My note').getByTitle('Bigger note'))
        await d.pause(500)
        await d.click(part(d, 'My note').getByTitle('Smaller note'))
      },
    },
    {
      narration:
        'Right-click a verse in the picture to play the audio from it, copy it, or add a note. The audio bar is at the bottom.',
      run: async d => {
        await d.click(classVerse(d, '19.23.2'), { right: true })
        await d.pause(1500)
        await d.click(d.page.getByRole('menuitem', { name: 'Play from verse 2', exact: true }))
        await d.pause(1500)
        await d.click(audio(d).getByRole('button', { name: 'Pause' }))
      },
    },
    {
      narration:
        'Drag over words to give them a color, or make them bold or underlined. The class sees it at once.',
      tv: true,
      run: async d => {
        await dragWords(d, 8, 9, classVerse(d, '19.23.2'))
        await d.click(marks(d).getByRole('button', { name: 'Underline', exact: true }))
        await d.pause(900)
        await d.click(marks(d).getByRole('button', { name: 'Highlight #ffd84a' }))
        await d.pause(900)
      },
    },
    {
      narration:
        'Click a word to read its Strong\'s entry in place of your note. Click Show my note to bring your note back.',
      run: async d => {
        await clickWord(d, '19.23.1', 'shepherd', '.teacher__picture')
        await d.pause(3000)
        await d.click('Show my note')
        await d.pause(700)
      },
    },
    {
      narration:
        'N goes to the next step, P goes back, and B blanks the monitor or projector and brings it back. A presentation clicker works here too.',
      tv: true,
      run: async d => {
        await d.press('n')
        await d.pause(1500)
        await d.press('b')
        await d.pause(1200)
        await d.press('b')
        await d.pause(500)
      },
    },
    {
      narration:
        'A plus, at the bottom of the screen, makes the text bigger for the class. In this view, the Up and Down arrow keys scroll what the class sees.',
      tv: true,
      run: async d => {
        await d.press('p')
        for (let i = 0; i < 5; i++) await d.click(teacher(d).getByTitle('Bigger text on the display'))
        await d.press('ArrowDown')
        await d.press('ArrowDown')
      },
    },
    {
      narration:
        'Beside the clock, click Set when class ends, and type the time. Now you see the minutes left. They stand out for the last five minutes, and never make a sound.',
      run: async d => {
        await d.click(teacher(d).getByRole('button', { name: 'Set when class ends' }))
        await teacher(d).getByLabel('Class ends').fill(inMinutes(25))
        await d.pause(1200)
        await d.press('Enter')
        await d.point(teacher(d).locator('.class-clock__left'))
      },
    },
    {
      narration:
        'Esc goes back to the study window. Nothing is cleared, and the class sees no change.',
      tv: true,
      run: async d => {
        await d.press('Escape')
        await d.pause(1500)
      },
    },
    {
      narration:
        'If someone asks about another verse, press the slash key. You are back in the study window, with the cursor in the verse box, ready to type it.',
      tv: true,
      run: async d => {
        await d.press('t')
        await d.pause(900)
        await d.press('/')
        await d.pause(500)
        await d.page.keyboard.type('rom 8:28', { delay: 70 })
        await d.press('Enter')
        await d.pause(700)
      },
    },
    {
      narration:
        'When you are done, click Stop. You will find all of this in Help, under Teacher view.',
      run: async d => {
        await d.click(displayBar(d).getByRole('button', { name: 'Stop' }))
        await helpAt(d, 'Teacher view')
      },
    },
  ],
}
