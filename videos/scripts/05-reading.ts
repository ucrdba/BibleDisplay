import type { VideoScript } from '../tool/model'
import { clickWith, clickWord, helpAt, sectionName, verseBox, verseNumber, viewButton } from './ui'

const JOHN = 43

export const reading: VideoScript = {
  async setup(d) {
    // John 3:14-18 selected, to read.
    await verseBox(d).fill('jn 3:14-18')
    await verseBox(d).press('Enter')
    await verseNumber(d, JOHN, 3, 16).waitFor()
  },
  scenes: [
    {
      narration: 'This video shows how to read in the middle of the window: moving about, choosing verses, looking up a word, and changing the text size.',
    },
    {
      narration: 'Everything here is for you at the computer. Nothing changes on the monitor or projector until you present.',
    },
    {
      narration:
        'The Chapter button shows the whole chapter. The verses you have selected, here John 3, verses 14 to 18, are marked in blue.',
      run: async d => {
        await d.point(viewButton(d, 'Chapter'))
        await d.point(d.page.locator('.reading__verse.is-selected').first())
      },
    },
    {
      narration: 'The Selected verses button shows only the verses you selected, whichever chapters they are from. Chapter brings the whole chapter back.',
      run: async d => {
        await d.click(viewButton(d, 'Selected verses'))
        await d.pause(1300)
        await d.click(viewButton(d, 'Chapter'))
        await d.pause(400)
      },
    },
    {
      narration:
        'The ‹ and › buttons open the chapter before and the chapter after. Moving around never changes what you have selected.',
      run: async d => {
        await d.click(d.page.getByTitle('Next chapter'))
        await d.pause(1200)
        await d.click(d.page.getByTitle('Previous chapter'))
        await d.pause(900)
      },
    },
    {
      narration:
        'To scroll, use the mouse wheel, or the keys. Page Down and Page Up move a page, and Home and End go to the top and the bottom.',
      run: async d => {
        await d.click(d.page.locator('.reading-pane__title'))
        await d.press('PageDown')
        await d.pause(700)
        await d.press('PageDown')
        await d.pause(700)
        await d.press('Home')
        await d.pause(700)
      },
    },
    {
      narration: 'The arrow keys move a little. These keys work when the cursor is not in a text box.',
      run: async d => {
        await d.press('ArrowDown')
        await d.pause(300)
        await d.press('ArrowDown')
        await d.pause(300)
        await d.press('ArrowUp')
        await d.pause(600)
      },
    },
    {
      narration: 'Click a verse number to select just that verse, and no other.',
      run: async d => {
        await d.click(verseNumber(d, JOHN, 3, 16))
        await d.pause(900)
      },
    },
    {
      narration: 'Ctrl+click on a verse number adds a verse, or takes it away. Shift+click selects the range from the last one you clicked.',
      run: async d => {
        await clickWith(d, 'Control', 'Ctrl+click', verseNumber(d, JOHN, 3, 18))
        await d.pause(700)
        await clickWith(d, 'Shift', 'Shift+click', verseNumber(d, JOHN, 3, 20))
        await d.pause(900)
      },
    },
    {
      narration:
        'Click a word to see its Strong\'s entry in the Study column: the Hebrew or Greek word behind it. Here is God, in John 3:16. This works on words that have a Strong\'s number.',
      run: async d => {
        await clickWord(d, '43.3.16', 'God')
        await d.point(sectionName(d, 'Strong\'s'))
        await d.pause(900)
      },
    },
    {
      narration:
        'Tick Show on display if you want the entry on the monitor or projector too, under the verses, while you are presenting.',
      run: async d => {
        await d.point(d.page.getByLabel('Show on display'))
        await d.pause(900)
      },
    },
    {
      narration:
        'Text style opens a window where you choose how the text looks. The Reading tab is for this window, and the Display tab is for the monitor or projector.',
      run: async d => {
        await d.click('Text style')
        await d.pause(500)
        const dialog = d.page.getByRole('dialog', { name: 'Text style' })
        await d.click(dialog.getByRole('tab', { name: 'Display' }))
        await d.pause(900)
        await d.click(dialog.getByRole('tab', { name: 'Reading' }))
      },
    },
    {
      narration:
        'On the Reading tab you can change the font, the size and the layout. Change the size, and the text changes at once. Close the window when you are done.',
      run: async d => {
        const dialog = d.page.getByRole('dialog', { name: 'Text style' })
        await d.type(dialog.getByLabel('Size'), '26')
        await d.pause(1500)
        await d.click(dialog.getByRole('button', { name: 'Close text style' }))
        await d.pause(900)
      },
    },
    {
      narration: 'There is a quicker way too. Ctrl and plus make the reading text bigger, and Ctrl and minus make it smaller.',
      run: async d => {
        await d.press('Control+=')
        await d.pause(700)
        await d.press('Control+=')
        await d.pause(900)
        await d.press('Control+-')
        await d.pause(900)
      },
    },
    {
      narration: 'You will find this in Help, under Reading, Strong\'s concordance and Text style.',
      run: async d => helpAt(d, 'Reading'),
    },
  ],
}
