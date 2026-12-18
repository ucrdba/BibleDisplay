import type { Director, VideoScript } from '../tool/model'
import { dragBy, helpAt, verseBox } from './ui'

const maps = (d: Director) => d.page.getByRole('region', { name: 'Maps', exact: true })
const viewer = (d: Director) => d.page.locator('.map-viewer')

export const mapsVideo: VideoScript = {
  async setup(d) {
    await verseBox(d).fill('gen 12')
    await verseBox(d).press('Enter')
    await d.page.locator('.reading__verse.is-selected').first().waitFor()
  },
  scenes: [
    {
      narration: 'This video shows the Bible maps: finding one, looking around it, and showing it on the monitor or projector.',
    },
    {
      narration:
        'While you read a chapter that has maps, here Genesis 12, they are listed first in the Maps section, under For and the name of the chapter.',
      run: async d => {
        await d.point(maps(d).locator('.maps__chapter'))
        await d.pause(600)
      },
    },
    {
      narration:
        'Below them are all 81 maps, by period. Type part of a name in the filter box, such as Christ, to shorten the list.',
      run: async d => {
        await d.type(maps(d).getByRole('searchbox', { name: 'Filter maps' }), 'Christ')
        await d.pause(900)
      },
    },
    {
      narration:
        'Click a map to see a small picture of it. Then click Open, or double-click the map, and it opens in a tab beside the text.',
      run: async d => {
        await d.click(maps(d).locator('.maps__item', { hasText: 'Palestine in the time of Christ' }).first())
        await d.pause(900)
        await d.click(maps(d).getByRole('button', { name: 'Open', exact: true }))
        await d.pause(1200)
      },
    },
    {
      narration:
        'Turn the mouse wheel to zoom in, or use the plus and minus buttons. Then drag the map to move around it.',
      run: async d => {
        await d.click(d.page.getByTitle('Zoom in'))
        await d.click(d.page.getByTitle('Zoom in'))
        await d.pause(500)
        await dragBy(d, viewer(d), -260, -120)
        await d.pause(700)
      },
    },
    {
      narration: 'The button with the arrows, called Whole map, shows the whole map again.',
      run: async d => {
        await d.click(d.page.getByTitle('Whole map'))
        await d.pause(1000)
      },
    },
    {
      narration:
        'Click Present while the map is in front, and the monitor or projector shows the map just as you see it. With Follow ticked, it moves when you zoom or drag.',
      tv: true,
      run: async d => {
        await d.click('Present ▶')
        await d.pause(1200)
        await d.click(d.page.getByTitle('Zoom in'))
        await d.pause(1200)
        await d.click(d.page.getByTitle('Whole map'))
        await d.pause(800)
      },
    },
    {
      narration:
        'While you are presenting, Show on display opens another map and sends it at once. Pick a map, and click Show on display.',
      tv: true,
      run: async d => {
        await d.click(maps(d).locator('.maps__item').first())
        await d.pause(600)
        await d.click(maps(d).getByRole('button', { name: 'Show on display', exact: true }))
        await d.pause(1500)
      },
    },
    {
      narration: 'The scroll and text size buttons are greyed out while a map is on the monitor or projector, because they work on verses.',
      tv: true,
      run: async d => {
        await d.point('A+')
        await d.pause(500)
      },
    },
    {
      narration: 'Add to lesson, above the map, adds it to your lesson as a step. The lesson videos show how.',
      tv: true,
      run: async d => d.point('Add to lesson'),
    },
    {
      narration: 'Press Esc, or click the chapter\'s tab, to bring the text forward again. The monitor or projector follows, as long as Follow is ticked.',
      tv: true,
      run: async d => {
        await d.press('Escape')
        await d.pause(1500)
      },
    },
    {
      narration: 'The map stays open in its own tab, so click that tab to go back to it. The cross beside the tab closes the map.',
      tv: true,
      run: async d => {
        await d.click(d.page.getByRole('tab', { name: /^Map:/ }))
        await d.pause(1200)
        await d.click(d.page.getByRole('button', { name: 'Close map' }))
        await d.pause(900)
      },
    },
    {
      narration: 'Click Stop when you are done. You will find all of this in Help, under Maps.',
      run: async d => {
        await d.click(d.page.getByRole('toolbar', { name: 'Display' }).getByRole('button', { name: 'Stop' }))
        await helpAt(d, 'Maps')
      },
    },
  ],
}
