import type { Director, VideoScript } from '../tool/model'
import { helpAt, openPassage, verseBox, viewButton } from './ui'

const menu = (d: Director) => d.page.getByRole('dialog', { name: 'Compare translations' })
const compare = (d: Director) => d.page.locator('.compare-menu__button')
const column = (d: Director, name: string) => d.page.locator('.compare').getByRole('group', { name, exact: true })
const missing = (d: Director) => d.page.getByRole('dialog', { name: 'Verses not in a translation' })

export const compareVideo: VideoScript = {
  async setup(d) {
    await openPassage(d, 'jn 3:16')
  },
  scenes: [
    {
      narration:
        'This video shows how to read another translation beside the King James Version, verse by verse.',
    },
    {
      narration:
        'Click Compare, above the text, and tick a translation, here the Berean Standard Bible. It opens beside the King James Version, with each verse level with its partner.',
      run: async d => {
        await d.click(compare(d))
        await d.pause(500)
        await d.click(menu(d).getByLabel(/Berean/))
        await d.pause(900)
        await d.press('Escape')
      },
    },
    {
      narration:
        'There are three to choose from: the American Standard Version of 1901, the World English Bible, and the Berean Standard Bible. You can tick more than one, and your ticks are remembered.',
      run: async d => {
        await d.click(compare(d))
        await d.point(menu(d).getByLabel(/American/))
        await d.click(menu(d).getByLabel(/World English/))
        await d.pause(2500)
        await d.click(menu(d).getByLabel(/World English/))
        await d.press('Escape')
      },
    },
    {
      narration:
        'Strong\'s, highlights, notes, search and audio work with the King James text. In the other columns you can drag across words and copy them.',
      run: async d => {
        await d.point(column(d, 'KJV').locator('[data-verse-key="43.3.16"]'))
        await d.pause(1500)
        await d.point(column(d, 'Berean').locator('.reading__text').nth(15))
      },
    },
    {
      narration:
        'When you present, the class sees the same columns. One other translation is easiest to read from the back of the room.',
      tv: true,
      run: async d => {
        await d.click('Present ▶')
        await d.pause(1500)
      },
    },
    {
      narration:
        'To compare on your own, open Compare and untick The class sees them too. With Follow ticked, the monitor or projector goes back to the King James Version at once.',
      tv: true,
      run: async d => {
        await d.click(compare(d))
        await d.click(menu(d).getByLabel('The class sees them too'))
        await d.pause(2200)
        await d.click(menu(d).getByLabel('The class sees them too'))
        await d.press('Escape')
      },
    },
    {
      narration:
        'Some translations leave out a verse that the King James Version has. Its place says Not in this translation, as it does here for John 5, verse 4.',
      tv: true,
      run: async d => {
        await d.type(verseBox(d), 'jn 5:3-6', { enter: true })
        await d.click(viewButton(d, 'Selected verses'))
        await d.point(d.page.locator('.compare').getByText('Not in this translation').first())
        await d.pause(900)
        await d.click(viewButton(d, 'Chapter'))
      },
    },
    {
      narration:
        'Verses not in a translation, at the bottom of the Compare menu, lists them all. Click one to open its chapter, or copy the list.',
      run: async d => {
        await d.click(compare(d))
        await d.click(menu(d).getByRole('button', { name: 'Verses not in a translation…' }))
        await d.pause(1800)
        await d.point(missing(d).getByRole('button', { name: 'Copy list' }))
        await d.click(missing(d).getByRole('button', { name: 'Close' }))
      },
    },
    {
      narration:
        'To go back to the King James Version alone, open Compare and untick Show other translations. Tick it again, and the same ones come back.',
      run: async d => {
        await d.click(compare(d))
        await d.click(menu(d).getByLabel('Show other translations'))
        await d.pause(1800)
        await d.click(menu(d).getByLabel('Show other translations'))
        await d.pause(500)
        await d.press('Escape')
      },
    },
    {
      narration:
        'You will find all of this in Help, under Comparing translations.',
      run: async d => {
        await helpAt(d, 'Comparing translations')
      },
    },
  ],
}
