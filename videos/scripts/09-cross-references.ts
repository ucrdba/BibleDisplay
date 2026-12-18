import type { VideoScript } from '../tool/model'
import { helpAt, sectionName, verseBox, verseNumber } from './ui'

const JOHN = 43

export const crossReferences: VideoScript = {
  async setup(d) {
    await verseBox(d).fill('jn 3:16')
    await verseBox(d).press('Enter')
    await verseNumber(d, JOHN, 3, 16).waitFor()
  },
  scenes: [
    {
      narration: 'This video shows cross-references: other verses that speak about the same thing as the verse you are reading.',
    },
    {
      narration:
        'Click the number of the verse you want, here John 3:16. In the Study column, the Cross-references section lists related verses.',
      run: async d => {
        await d.click(verseNumber(d, JOHN, 3, 16))
        await d.point(sectionName(d, 'Cross-references'))
        await d.pause(900)
      },
    },
    {
      narration:
        'They are ranked by the votes of the readers of OpenBible.info, so the strongest links come first. Ten are listed, and Show all lists the rest.',
      run: async d => {
        await d.point(d.page.locator('.crossrefs__open').first())
        await d.point(d.page.locator('.crossrefs__more'))
      },
    },
    {
      narration:
        'Each line shows the reference and the words of that verse, so you can tell what it says before you open it.',
      run: async d => {
        await d.point(d.page.locator('.crossrefs__text').nth(1))
        await d.pause(500)
      },
    },
    {
      narration:
        'Click a reference to open it in the reading pane, in place of your selected verses. The list stays on John 3:16.',
      run: async d => {
        await d.click(d.page.locator('.crossrefs__open').first())
        await d.pause(1500)
      },
    },
    {
      narration:
        'The plus button beside a reference adds it to the verses you have selected instead, so you can show them together.',
      run: async d => {
        await d.click(d.page.locator('.crossrefs__add').nth(1))
        await d.pause(1500)
      },
    },
    {
      narration:
        'In Settings you can choose what a click does. If a click adds the verse, the plus buttons are hidden.',
      run: async d => {
        await d.click('Settings')
        await d.pause(500)
        await d.point(d.page.getByRole('group', { name: 'A cross-reference' }))
        await d.pause(900)
        await d.click(d.page.getByRole('button', { name: 'Close settings' }))
      },
    },
    {
      narration:
        'While you are presenting with Follow ticked, clicking a reference sends it to the monitor or projector at once. The list stays on your first verse.',
      tv: true,
      run: async d => {
        await d.click('Present ▶')
        await d.pause(800)
        await d.click(d.page.locator('.crossrefs__open').nth(2))
        await d.pause(1500)
      },
    },
    {
      narration: 'Click Stop when you are done. You will find all of this in Help, under Cross-references.',
      run: async d => {
        await d.click(d.page.getByRole('toolbar', { name: 'Display' }).getByRole('button', { name: 'Stop' }))
        await helpAt(d, 'Cross-references')
      },
    },
  ],
}
