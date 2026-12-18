import type { Director, VideoScript } from '../tool/model'
import { dragWords, helpAt, verseBox } from './ui'

const toolbar = (d: Director) => d.page.getByRole('toolbar', { name: 'Highlight selected words' })

export const highlights: VideoScript = {
  async setup(d) {
    await verseBox(d).fill('ps 23:1')
    await verseBox(d).press('Enter')
    await d.page.locator('.reading__verse.is-selected').first().waitFor()
  },
  scenes: [
    {
      narration: 'This video shows how to highlight words in the reading pane, so they stand out.',
    },
    {
      narration:
        'Drag across the words you want, with the mouse. A small toolbar appears under them, with colors to choose from.',
      run: async d => {
        await dragWords(d, 2, 5)
        await toolbar(d).waitFor()
        await d.pause(800)
      },
    },
    {
      narration:
        'Click a color, and the words are highlighted. You can also choose your own color, and click Apply color. Highlights are saved.',
      run: async d => {
        await d.click(toolbar(d).getByRole('button', { name: 'Highlight #ffd84a' }))
        await d.pause(1200)
      },
    },
    {
      narration:
        'In the reading pane, the color goes behind the words, like a marker. Highlights are saved, so they are there the next time you open the verse.',
      run: async d => {
        await d.point(d.page.locator('.reading-pane .reading__verse.is-selected').first())
        await d.pause(600)
      },
    },
    {
      narration:
        'You can use as many colors as you like. Drag across some other words, and click a different color.',
      run: async d => {
        await dragWords(d, 7, 9)
        await d.click(toolbar(d).getByRole('button', { name: 'Highlight #6ad36a' }))
        await d.pause(1000)
      },
    },
    {
      narration:
        'When you present, the highlight shows on the monitor or projector too. There the letters themselves take the color.',
      tv: true,
      run: async d => {
        await d.click('Present ▶')
        await d.pause(1500)
      },
    },
    {
      narration:
        'To remove a highlight, drag across the words again, and click Remove highlight. It goes from the monitor or projector at once.',
      tv: true,
      run: async d => {
        await dragWords(d, 2, 5)
        await toolbar(d).waitFor()
        await d.click(toolbar(d).getByRole('button', { name: 'Remove highlight' }))
        await d.pause(1500)
      },
    },
    {
      narration: 'Click Stop when you are done. You will find all of this in Help, under Highlight words.',
      run: async d => {
        await d.click(d.page.getByRole('toolbar', { name: 'Display' }).getByRole('button', { name: 'Stop' }))
        await helpAt(d, 'Highlight words')
      },
    },
  ],
}
