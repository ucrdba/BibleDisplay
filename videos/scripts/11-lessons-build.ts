import { join } from 'node:path'
import type { Director, VideoScript } from '../tool/model'
import { ROOT } from '../tool/app'
import { workFolder } from '../tool/workFolder'
import { helpAt, myWork as lists, openMyWork, verseBox } from './ui'

const tab = (d: Director, name: 'Recent' | 'Plan' | 'Memory') => lists(d).getByRole('tab', { name })
const step = (d: Director, n: number) => lists(d).locator('.lesson-step__open').nth(n - 1)
const menuItem = (d: Director, name: string) => d.page.getByRole('menuitem', { name, exact: true })

/** Types a passage in the verse box and adds it to the lesson. */
async function addPassage(d: Director, text: string): Promise<void> {
  await d.type(verseBox(d), text, { enter: true })
  await d.page.locator('.reading__verse.is-selected').first().waitFor()
  await d.click('Add to lesson')
  await d.pause(500)
}

export const lessonsBuild: VideoScript = {
  async setup(d) {
    // The lesson file goes in a git-ignored folder under the repo; workFolder refuses a path holding the user's Windows name.
    const dir = workFolder(ROOT, ['_work', '11'])
    await d.stubDialogs({ save: join(dir, 'Easter Sunday.txt'), open: join(dir, 'Easter Sunday.txt') })
    await verseBox(d).waitFor()
  },
  scenes: [
    {
      narration:
        'This video shows how to build a lesson: a list of passages, maps and slides that you step through in class. Each step can have a private note, and the whole lesson is one file you can share.',
    },
    {
      narration:
        'Open My Work in the Find column. It has four tabs: Lesson, Recent, Plan and Memory. Plan and Memory have their own videos. Click Lesson, then click New to start an empty lesson. It begins as Untitled lesson.',
      run: async d => {
        await openMyWork(d, 'Lesson')
        for (const name of ['Recent', 'Plan', 'Memory'] as const) await d.point(tab(d, name))
        await d.click(lists(d).getByRole('button', { name: 'New', exact: true }))
        await d.pause(500)
      },
    },
    {
      narration: 'Double-click the title to rename the lesson. Type a name, such as Easter Sunday, and press Enter. You can rename it again at any time, the same way.',
      run: async d => {
        await d.click(lists(d).locator('.lesson__title'), { double: true })
        await d.type(lists(d).getByLabel('Lesson title'), 'Easter Sunday', { enter: true })
        await d.pause(500)
      },
    },
    {
      narration:
        'Now add passages. Type one in the verse box, here Matthew 28, verses 1 to 10, and press Enter. Then click Add to lesson, at the top of the reading pane. Do the same for each passage.',
      run: async d => {
        await addPassage(d, 'mt 28:1-10')
        await addPassage(d, 'jn 20:1-18')
        await addPassage(d, 'lk 24:13-35')
      },
    },
    {
      narration:
        'A step can be a map too. Open a map from the Maps section, here Palestine in the time of Christ, and click Add to lesson on its tab. It is added just as you have zoomed it.',
      run: async d => {
        const maps = d.page.getByRole('region', { name: 'Maps', exact: true })
        await d.click(maps.locator('.maps__item', { hasText: 'Palestine in the time of Christ' }).first())
        await d.click(maps.getByRole('button', { name: 'Open', exact: true }))
        await d.pause(900)
        await d.click('Add to lesson')
        await d.pause(600)
      },
    },
    {
      narration:
        'A step can also be a slide of your own, such as a question or a picture. New slide makes one, and Add slides from a file brings in slides you already have. Slides have their own video.',
      run: async d => {
        await d.point(lists(d).getByRole('button', { name: 'New slide…', exact: true }))
        await d.pause(500)
        await d.point(lists(d).getByRole('button', { name: 'Add slides from a file…', exact: true }))
      },
    },
    {
      narration:
        'To add a note, right-click a step and choose Add note. Type it and press Enter to keep it. Only you see notes: they never go to the monitor or projector. Click a note later to change it.',
      run: async d => {
        await d.click(step(d, 1), { right: true })
        await d.click(menuItem(d, 'Add note'))
        await d.type(lists(d).getByLabel('Step note'), 'Ask: who came to the tomb first?', { enter: true })
        await d.pause(600)
      },
    },
    {
      narration:
        'Drag a step to move it, here the map up to second place. To remove a step, select it and press the Delete key, or right-click it and choose Delete. Here the Luke passage goes.',
      run: async d => {
        await d.drag(step(d, 4), step(d, 2))
        await d.pause(600)
        await d.click(step(d, 4))
        await d.press('Delete')
        await d.pause(700)
      },
    },
    {
      narration:
        'Click Save. A new lesson asks where to keep it, as a plain text file. A dot after the title means unsaved changes. Save again later, and it goes straight to the same file.',
      run: async d => {
        await d.point(lists(d).locator('.lesson__title'))
        await d.click(lists(d).getByRole('button', { name: 'Save', exact: true }))
        await d.pause(900)
      },
    },
    {
      narration: 'Open brings a lesson file back later, for you or for a friend you shared it with. You will find all of this in Help, under Lessons and the Recent list.',
      run: async d => {
        await d.click(lists(d).getByRole('button', { name: 'Open…', exact: true }))
        await d.pause(800)
        await helpAt(d, 'Lessons and the Recent list')
      },
    },
  ],
}
