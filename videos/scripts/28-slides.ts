import { join } from 'node:path'
import type { Director, VideoScript } from '../tool/model'
import { ROOT } from '../tool/app'
import { writeDemoLesson } from '../tool/demo'
import { workFolder } from '../tool/workFolder'
import { displayBar, helpAt, myWork, openMyWork, sectionName } from './ui'

const ASSETS = join(ROOT, 'videos', 'assets')
const step = (d: Director, n: number) => myWork(d).locator('.lesson-step__open').nth(n - 1)
const slideWindow = (d: Director) => d.page.locator('.slide-window')
const lessonButton = (d: Director, name: string) => myWork(d).getByRole('button', { name, exact: true })

/** Clicks a button that asks Windows for a file, and answers with this one: Windows' own window is not filmed. */
async function chooseFile(d: Director, button: ReturnType<typeof lessonButton>, file: string): Promise<void> {
  const asked = d.page.waitForEvent('filechooser')
  await d.click(button)
  await (await asked).setFiles(file)
}

export const slidesVideo: VideoScript = {
  async setup(d) {
    // Open the sample lesson before filming starts.
    await d.stubDialogs({ open: writeDemoLesson(d.work), save: join(workFolder(ROOT, ['_work', '28']), 'The Good Shepherd.lesson') })
    // Saving a .txt lesson that has gained pictures explains itself in a box of Windows' own, which would wait for a person.
    await d.app.evaluate(({ dialog }) => {
      dialog.showMessageBox = (async () => ({ response: 0, checkboxChecked: false })) as typeof dialog.showMessageBox
    })
    await openMyWork(d, 'Lesson', false)
    // Browse and Search are folded, so the whole lesson shows.
    for (const name of ['Browse', 'Search']) await sectionName(d, name).click()
    await lessonButton(d, 'Open…').click()
    await step(d, 4).waitFor()
  },
  scenes: [
    {
      narration:
        'This video shows how to put your own slides in a lesson, between the verses and the maps: a question, an outline, a picture, or slides you already have in PowerPoint.',
    },
    {
      narration:
        'Open your lesson in the Lesson tab, and click New slide. Type a heading, then your points, one to a line. What the class will see is shown beside it.',
      run: async d => {
        await d.click(lessonButton(d, 'New slide…'))
        await d.type(slideWindow(d).getByLabel('Heading'), 'Who is the shepherd?')
        await d.type(slideWindow(d).getByLabel('Text, one point to a line'), 'He knows his sheep\nHe finds the lost\nHe gives his life')
        await d.point(slideWindow(d).locator('.slide-window__preview'))
      },
    },
    {
      narration:
        'Click Choose picture to add a picture from your computer, or paste one. Layout puts it on the right, on the left or below the words, or shows the picture only.',
      run: async d => {
        await chooseFile(d, slideWindow(d).getByRole('button', { name: 'Choose picture…' }), join(ASSETS, 'One sheep.png'))
        await slideWindow(d).locator('.slide__picture img').waitFor()
        await d.pause(900)
        await d.point(slideWindow(d).getByLabel('Layout'))
      },
    },
    {
      narration:
        'Tick Show one point at a time to bring the points up one by one as you teach. Then click Add, and the slide is a step in your lesson.',
      run: async d => {
        await d.click(slideWindow(d).getByLabel('Show one point at a time'))
        await d.pause(500)
        await d.click(slideWindow(d).getByRole('button', { name: 'Add', exact: true }))
        await d.pause(900)
      },
    },
    {
      narration:
        'Drag the slide to where you want it, here to the top. To change it later, right-click it and choose Edit slide.',
      run: async d => {
        await d.drag(step(d, 5), step(d, 1))
        await d.pause(700)
        await d.click(step(d, 1), { right: true })
        await d.point(d.page.getByRole('menuitem', { name: 'Edit slide…' }))
        await d.press('Escape')
      },
    },
    {
      narration:
        'For slides you already have, click Add slides from a file, and choose your PowerPoint file. Each slide becomes a step, and your PowerPoint notes become your private notes. PowerPoint must be on the computer where you add it.',
      run: async d => {
        await chooseFile(d, lessonButton(d, 'Add slides from a file…'), join(ASSETS, 'The Lost Sheep.pptx'))
        await step(d, 8).waitFor({ timeout: 60_000 })
        await d.point(step(d, 6))
        await d.pause(500)
      },
    },
    {
      narration:
        'If you use another program, save the slides there as a PDF or as pictures, and add those the same way. Sound, video and animations do not play.',
      run: async d => d.point(lessonButton(d, 'Add slides from a file…')),
    },
    {
      narration:
        'To teach, click the slide and then Present. The class sees the heading first. Each time you press N, one more point appears. P takes one away.',
      tv: true,
      run: async d => {
        await d.click(step(d, 1))
        await d.click('Present ▶')
        await d.pause(1200)
        await d.press('n')
        await d.pause(900)
        await d.press('n')
        await d.pause(900)
        await d.press('p')
        await d.pause(700)
      },
    },
    {
      narration:
        'In Teacher view, the points the class has not seen yet are gray, under your note. So you always know what comes next.',
      tv: true,
      run: async d => {
        await d.click('Teacher view')
        await d.pause(800)
        await d.point(d.page.locator('.teacher__points'))
        await d.pause(1200)
        await d.press('Escape')
      },
    },
    {
      narration:
        'After the last point, N goes on to the next step, whether it is a verse, a map or another slide. A presentation clicker works too.',
      tv: true,
      run: async d => {
        await d.press('n')
        await d.pause(500)
        await d.press('n')
        await d.pause(700)
        await d.press('n')
        await d.pause(1500)
      },
    },
    {
      narration:
        'Click Save. A lesson with pictures is saved as one lesson file, with the pictures inside, so you can share it. The other teacher needs version 0.1.44 or later to open it.',
      run: async d => {
        await d.click(lessonButton(d, 'Save'))
        await d.pause(900)
      },
    },
    {
      narration: 'Click Stop when you are done. You will find all of this in Help, under Your own slides.',
      run: async d => {
        await d.click(displayBar(d).getByRole('button', { name: 'Stop' }))
        await helpAt(d, 'Your own slides')
      },
    },
  ],
}
