import type { Director, VideoScript } from '../tool/model'
import { writeDemoLesson } from '../tool/demo'
import { displayBar, myWork as lists, openMyWork } from './ui'

const step = (d: Director, n: number) => lists(d).locator('.lesson-step__open').nth(n - 1)
const strip = (d: Director) => d.page.locator('.lesson-strip')
const stop = (d: Director) => displayBar(d).getByRole('button', { name: 'Stop' })

export const lessonsTeach: VideoScript = {
  async setup(d) {
    // Open the sample lesson before filming starts.
    await d.stubDialogs({ open: writeDemoLesson(d.work) })
    await openMyWork(d, 'Lesson', false)
    await lists(d).getByRole('button', { name: 'Open…', exact: true }).click()
    await step(d, 4).waitFor()
  },
  scenes: [
    {
      narration:
        'This video shows how to teach from a lesson: stepping through it with the keyboard or a clicker, with your notes in front of you.',
    },
    {
      narration: 'Here is a lesson called The Good Shepherd. Each line is one step: a passage, or a map. Click the first step to open it.',
      run: async d => {
        await d.point(lists(d).locator('.lesson__title'))
        await d.click(step(d, 1))
      },
    },
    {
      narration: 'The strip above the text shows where you are, step one of four, and your note for this step. Only you see it. It never goes to the monitor or projector.',
      run: async d => d.point(strip(d)),
    },
    {
      narration: 'Now click Present. The monitor or projector shows the step you are on.',
      tv: true,
      run: async d => {
        await d.click('Present ▶')
        await d.pause(800)
      },
    },
    {
      narration: 'Press N for the next step. The monitor or projector changes with you.',
      tv: true,
      run: async d => {
        await d.press('n')
        await d.pause(1500)
      },
    },
    {
      narration: 'A map step opens the map, here Palestine in the time of Christ, and shows it on the monitor or projector too.',
      tv: true,
      run: async d => {
        await d.press('n')
        await d.pause(1500)
      },
    },
    {
      narration:
        'Press P to go back a step. Page Down and Page Up step through the lesson too, as long as you are not typing in a text box, so a presentation clicker works: most clickers send those keys.',
      tv: true,
      run: async d => {
        await d.press('p')
        await d.pause(1200)
        await d.press('PageDown')
        await d.pause(1200)
        await d.press('PageDown')
        await d.pause(1200)
      },
    },
    {
      narration: 'Press B to blank the monitor or projector while you talk, and B again to bring it back.',
      tv: true,
      run: async d => {
        await d.press('b')
        await d.pause(1800)
        await d.press('b')
        await d.pause(800)
      },
    },
    {
      narration:
        'Teacher view, or the T key, fills this window with your note, the next step and the time. It has its own video. Esc brings you back here.',
      tv: true,
      run: async d => {
        await d.click('Teacher view')
        await d.pause(2500)
        await d.press('Escape')
      },
    },
    {
      narration: 'When you are done, click Stop. You will find all of this in Help, under Lessons.',
      run: async d => d.click(stop(d)),
    },
  ],
}
