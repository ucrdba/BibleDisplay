import type { Director, VideoScript } from '../tool/model'
import { sectionName, verseBox, verseNumber } from './ui'

const JOHN = 43

/** The Commentary section, or its "In its own window" strip while it is popped out. */
const commentary = (d: Director) => d.page.getByRole('region', { name: 'Commentary', exact: true })

export const popouts: VideoScript = {
  async setup(d) {
    await verseBox(d).fill('jn 3:16')
    await verseBox(d).press('Enter')
    await verseNumber(d, JOHN, 3, 16).waitFor()
    await verseNumber(d, JOHN, 3, 16).click()
  },
  scenes: [
    {
      narration:
        'This video shows how to open a section of the study window in its own window: for example, Commentary on a second screen.',
      run: async d => {
        await d.point(sectionName(d, 'Commentary'))
        await d.pause(600)
      },
    },
    {
      narration:
        "Click the pop-out button beside the section's name. The section opens in its own window, and you can move it wherever you like.",
      popout: true,
      run: async d => {
        await d.click(d.page.getByRole('button', { name: 'Pop out Commentary', exact: true }))
        await d.pause(1200)
      },
    },
    {
      narration: 'Where the section was, the column says In its own window. Show brings that window to the front.',
      popout: true,
      run: async d => {
        await d.point(commentary(d).getByText('In its own window', { exact: true }))
        await d.pause(600)
        await d.click(commentary(d).getByRole('button', { name: 'Show', exact: true }))
      },
    },
    {
      narration: 'It works just as it did in the column. Click a verse number, and the commentary follows it.',
      popout: true,
      run: async d => {
        await d.click(verseNumber(d, JOHN, 3, 17))
        await d.pause(1200)
      },
    },
    {
      narration:
        'Pop-out windows stay in front of the study window, and Bible Display remembers where they were, so they open there next time, but never on the monitor or projector.',
      popout: true,
    },
    {
      narration: 'To put the section back, click Bring back, or just close its window.',
      run: async d => {
        await d.click(commentary(d).getByRole('button', { name: 'Bring back', exact: true }))
        await d.point(sectionName(d, 'Commentary'))
        await d.pause(800)
      },
    },
  ],
}
