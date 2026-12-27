import type { VideoScript } from '../tool/model'
import { book, chapterButton, clickWith, helpAt, openMyWork, verseInBrowse } from './ui'

const JOHN = 43

export const browsing: VideoScript = {
  scenes: [
    {
      narration: 'This video shows how to pick books, chapters and verses by clicking, with no typing. It is a good way to read through a book, or to pick verses when you are not sure of the reference.',
    },
    {
      narration:
        'Browse is the first section of the Find column. It has three lists side by side: Books, Chapters and Verses.',
      run: async d => {
        const heads = d.page.locator('.browse__head')
        await d.point(heads.nth(0))
        await d.point(heads.nth(1))
        await d.point(heads.nth(2))
      },
    },
    {
      narration:
        'The Chapters and Verses lists follow the book and chapter you choose, so you always see the numbers for the book that is open.',
      run: async d => {
        await d.click(book(d, 41))
        await d.pause(900)
        await d.point(d.page.locator('.browse__head').nth(1))
      },
    },
    {
      narration:
        'Click a book, here John, and then a chapter. The chapter opens in the reading pane. This does not change which verses are selected, so you can look around without losing your place.',
      run: async d => {
        await d.click(book(d, JOHN))
        await d.pause(500)
        await d.click(chapterButton(d, 3))
        await d.pause(700)
      },
    },
    {
      narration: 'Click a verse to select it. It is highlighted in the list, and marked in blue in the text.',
      run: async d => {
        await d.click(verseInBrowse(d, 16))
        await d.pause(900)
      },
    },
    {
      narration: 'Ctrl+click adds another verse to the selection, or takes one away.',
      run: async d => {
        await clickWith(d, 'Control', 'Ctrl+click', verseInBrowse(d, 18))
        await d.pause(900)
      },
    },
    {
      narration: 'Shift+click selects a whole range, from the last verse you clicked to this one.',
      run: async d => {
        await clickWith(d, 'Shift', 'Shift+click', verseInBrowse(d, 22))
        await d.pause(900)
      },
    },
    {
      narration: 'To select a whole chapter, double-click it in the Chapters list. A dot beside a book or a chapter shows that it has selected verses.',
      run: async d => {
        await d.click(chapterButton(d, 5), { double: true })
        await d.pause(1000)
      },
    },
    {
      narration:
        'The verses you choose here are kept in the Recent list too. Open My Work and click Recent to find them again.',
      run: async d => {
        await openMyWork(d, 'Recent')
        await d.pause(1500)
      },
    },
    {
      narration:
        'If you would rather a plain click add verses, open Settings. Under A verse in Browse, choose Add it to the selection. The choice is saved, and you can change it back at any time.',
      run: async d => {
        await d.click('Settings')
        await d.pause(500)
        await d.point(d.page.getByRole('group', { name: 'A verse in Browse' }))
        await d.pause(1500)
        await d.click(d.page.getByRole('button', { name: 'Close settings' }))
      },
    },
    {
      narration: 'You will find all of this in Help, under Browse.',
      run: async d => helpAt(d, 'Browse'),
    },
  ],
}
