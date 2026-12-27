import type { Director, VideoScript } from '../tool/model'
import { ROOT } from '../tool/app'
import { workFolder } from '../tool/workFolder'
import { columnFold, dragBy, noAudio, sectionName } from './ui'

const rollUp = (d: Director, column: 'find' | 'study') => d.page.locator('aside.panel--side').nth(column === 'find' ? 0 : 1).locator('.panel__roll')

export const firstStart: VideoScript = {
  async setup(d) {
    // As on a new computer: no audio yet.
    await noAudio(d, workFolder(ROOT, ['_first-start']))
  },
  scenes: [
    {
      narration:
        'This video shows what you see when you open Bible Display for the first time, and where things are. We start with the program already open.',
    },
    {
      narration:
        'To install it, run the Bible Display setup file. It shows the license and lets you choose the folder. The installer is not filmed here.',
    },
    {
      narration:
        'Bible Display opens one window, the study window. This is where you work. The monitor or projector, your second screen, shows nothing from Bible Display until you click Present, and then it shows only what you send.',
      run: async d => d.point(d.page.locator('.toolbar')),
    },
    {
      narration:
        'On the left is Find. It has three sections: Browse, to pick books, chapters and verses; Search, to find words; and My Work, for your lessons, recent verses, reading plan and memory verses. My Work starts closed.',
      run: async d => {
        await d.point(sectionName(d, 'Browse'))
        await d.point(sectionName(d, 'Search'))
        await d.point(sectionName(d, 'My Work'))
      },
    },
    {
      narration:
        'The middle is for reading. The verses you choose appear here. On the right is Study. It has the Bible maps, a harmony of the Gospels, Strong\'s, cross-references, your notes, commentaries and a dictionary.',
      run: async d => {
        await d.point(d.page.locator('.reading-pane__title'))
        for (const name of ['Maps', 'Harmony', 'Strong\'s', 'Cross-references', 'Notes', 'Commentary', 'Dictionary']) {
          await d.point(sectionName(d, name))
        }
      },
    },
    {
      narration:
        'Click a section\'s name to fold it away, and click it again to open it. The « and » buttons fold a whole column: « folds Find away, and the same button, now », brings it back.',
      run: async d => {
        await d.click(sectionName(d, 'Search'))
        await d.pause(600)
        await d.click(sectionName(d, 'Search'))
        await d.pause(400)
        await d.click(columnFold(d, 'find'))
        await d.pause(700)
        await d.click(columnFold(d, 'find'))
      },
    },
    {
      narration:
        'Roll up all, at the top of a column, folds every section to its name. Click Open again, and the ones you had open come back.',
      run: async d => {
        await d.click(rollUp(d, 'study'))
        await d.pause(1300)
        await d.click(rollUp(d, 'study'))
        await d.pause(500)
      },
    },
    {
      narration:
        'Put the sections of the Study column in your own order: drag one by its name, here Commentary up above Notes. Or right-click the name for Move up and Move down. The order is remembered.',
      run: async d => {
        // To the top edge of Notes, so it lands above.
        const [from, to] = [(await sectionName(d, 'Commentary').boundingBox())!, (await sectionName(d, 'Notes').boundingBox())!]
        await dragBy(d, sectionName(d, 'Commentary'), 0, to.y + 3 - (from.y + from.height / 2))
        await d.pause(1500)
        await d.click(sectionName(d, 'Commentary'), { right: true })
        await d.point(d.page.getByRole('menuitem', { name: 'Move up' }))
        await d.press('Escape')
      },
    },
    {
      narration:
        'Dark and Light change the look of this window only. The button names the look you will get, and the monitor or projector does not change.',
      run: async d => {
        await d.click('Dark')
        await d.pause(900)
        await d.click('Light')
        await d.pause(500)
      },
    },
    {
      narration: 'If you ever need help, click ? Help, or press F1. This is written down in Help, in the section called The window.',
      run: async d => d.point('? Help'),
    },
  ],
}
