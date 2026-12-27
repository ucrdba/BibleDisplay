import type { Director, VideoScript } from '../tool/model'
import { writeDemoLesson } from '../tool/demo'
import { displayBar, helpAt, myWork as lists, openMyWork, verseBox } from './ui'

const step = (d: Director, n: number) => lists(d).locator('.lesson-step__open').nth(n - 1)
const settings = (d: Director) => d.page.getByRole('dialog', { name: 'Settings' })
const stop = (d: Director) => displayBar(d).getByRole('button', { name: 'Stop' })

export const settingsVideo: VideoScript = {
  async setup(d) {
    // The sample lesson is open before filming starts, for the lesson keys.
    await d.stubDialogs({ open: writeDemoLesson(d.work) })
    await openMyWork(d, 'Lesson', false)
    await lists(d).getByRole('button', { name: 'Open…', exact: true }).click()
    await step(d, 4).waitFor()
    await verseBox(d).fill('jn 3:16')
    await verseBox(d).press('Enter')
    await d.page.locator('.reading__verse.is-selected').first().waitFor()
  },
  scenes: [
    {
      narration:
        'This video shows Settings, where you choose how the window behaves, and the keyboard shortcuts that make teaching quicker. Neither takes long to learn.',
    },
    {
      narration:
        'Click Settings in the top row. First come the click choices. A cross-reference or a search result: show it instead, or add it to the selection. A verse in Browse: select only that verse, or add it.',
      run: async d => {
        await d.click('Settings')
        await d.point(settings(d).getByRole('group', { name: 'A cross-reference' }))
        await d.point(settings(d).getByRole('group', { name: 'A verse in Browse' }))
      },
    },
    {
      narration:
        'Under Display, choose what the class sees when there are no verses to show: the logo, or a blank screen.',
      run: async d => {
        await d.point(settings(d).getByRole('group', { name: 'When there are no verses to show' }))
        await d.pause(900)
      },
    },
    {
      narration:
        'Under Audio, you can have the next chapter read when one ends. Under Lessons, Page Down and Page Up step through a lesson while presenting. Every change is saved at once. Click Close when you are done.',
      run: async d => {
        await d.point(settings(d).getByRole('checkbox', { name: /Go on to the next chapter/ }))
        await d.point(settings(d).getByRole('checkbox', { name: /Page Down/ }))
        await d.click(settings(d).getByRole('button', { name: 'Close', exact: true }))
        await d.pause(400)
      },
    },
    {
      narration: 'F1 opens Help, and Esc closes it again. Ctrl+F jumps to the search box, wherever you are, so you can start typing a word at once.',
      run: async d => {
        await d.press('F1')
        await d.pause(1500)
        await d.press('Escape')
        await d.press('Control+f')
        await d.pause(1200)
      },
    },
    {
      narration:
        'Ctrl plus and Ctrl minus resize the reading text. Outside a text box, Up and Down arrows, Home and End scroll it. So do Page Up and Page Down, unless you are presenting a lesson with that Lessons setting on.',
      run: async d => {
        await d.click(d.page.locator('.reading-pane__title'))
        await d.press('Control+=')
        await d.press('Control+=')
        await d.pause(700)
        await d.press('Control+-')
        await d.press('Control+-')
        await d.press('PageDown')
        await d.pause(800)
        await d.press('Home')
        await d.pause(500)
      },
    },
    {
      narration:
        'While presenting, Ctrl+Enter sends the selected verses to the monitor or projector, and B blanks it and brings it back. With a lesson open, N goes to the next step and P to the one before.',
      tv: true,
      run: async d => {
        await d.click('Present ▶')
        await d.pause(600)
        await d.press('Control+Enter')
        await d.pause(1200)
        await d.press('b')
        await d.pause(1200)
        await d.press('b')
        await d.pause(600)
        await d.click(step(d, 1))
        await d.pause(900)
        await d.press('n')
        await d.pause(1200)
        await d.press('p')
        await d.pause(1200)
      },
    },
    {
      narration:
        'T opens the teacher view while you present, and Esc leaves it. Ctrl+C copies the selected verses. Ctrl+Space plays or pauses the audio, when it is set up.',
      tv: true,
      run: async d => {
        await d.press('t')
        await d.pause(1800)
        await d.press('Escape')
      },
    },
    {
      narration:
        'Esc clears the selected verses. All the shortcuts are in Help, under Keyboard shortcuts, and the choices above are under Settings.',
      run: async d => {
        await d.click(stop(d))
        await d.click(d.page.locator('.reading-pane__title'))
        await d.press('Escape')
        await d.pause(500)
        await helpAt(d, 'Keyboard shortcuts')
        await d.point(d.page.getByRole('dialog', { name: 'Help' }).getByRole('heading', { name: 'Settings', exact: true }))
      },
    },
  ],
}
