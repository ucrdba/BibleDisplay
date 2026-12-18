import type { VideoScript } from '../tool/model'
import { columnFold, sectionName } from './ui'

export const firstStart: VideoScript = {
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
        'On the left is Find. It has three sections: Browse, to pick books, chapters and verses; Search, to find words; and Lists, for your lessons and your recent verses. Lists starts closed.',
      run: async d => {
        await d.point(sectionName(d, 'Browse'))
        await d.point(sectionName(d, 'Search'))
        await d.point(sectionName(d, 'Lists'))
      },
    },
    {
      narration:
        'The middle is for reading. The verses you choose appear here. On the right is Study. It has Strong\'s, cross-references and the Bible maps.',
      run: async d => {
        await d.point(d.page.locator('.reading-pane__title'))
        await d.point(sectionName(d, 'Strong\'s'))
        await d.point(sectionName(d, 'Cross-references'))
        await d.point(sectionName(d, 'Maps'))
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
