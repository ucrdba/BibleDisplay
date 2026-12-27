import type { Director, VideoScript } from '../tool/model'
import { writeDemoLesson } from '../tool/demo'
import { displayBar, helpAt, myWork, openMyWork, verseBox } from './ui'

const teacher = (d: Director) => d.page.getByRole('region', { name: 'Teacher view' })
const part = (d: Director, name: string) => teacher(d).getByRole('region', { name, exact: true })
const step = (d: Director, n: number) => myWork(d).locator('.lesson-step__open').nth(n - 1)
/** A time some minutes from now, as the time box takes it. */
const inMinutes = (n: number) => {
  const t = new Date(Date.now() + n * 60_000)
  return [t.getHours(), t.getMinutes()].map(x => String(x).padStart(2, '0')).join(':')
}

export const teacherView: VideoScript = {
  async setup(d) {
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
