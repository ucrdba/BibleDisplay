import { join } from 'node:path'
import type { Director, VideoScript } from '../tool/model'
import { ROOT } from '../tool/app'
import { workFolder } from '../tool/workFolder'
import { displayBar, helpAt, openMyWork, openPassage, verseText } from './ui'

const memory = (d: Director) => d.page.locator('.memory')
const practice = (d: Director) => d.page.getByRole('dialog', { name: 'Practice' })
const cards = (d: Director) => d.page.getByRole('dialog', { name: 'Print cards' })

export const memoryVerses: VideoScript = {
  async setup(d) {
    await d.stubDialogs({ save: join(workFolder(ROOT, ['_work', '24']), 'Memory verses.docx') })
    await openPassage(d, 'jn 3:16; ps 23')
  },
  scenes: [
    {
      narration:
        'This video shows how to learn verses by heart, alone or with the class.',
    },
    {
      narration:
        'Select a verse, or a passage of up to 12 verses. Open My Work, click Memory, then click Add these verses.',
      run: async d => {
        await openMyWork(d, 'Memory')
        await d.pause(500)
        await d.click('Add these verses')
        await d.pause(600)
      },
    },
    {
      narration:
        'You can also right-click a verse, and choose Add to memory verses.',
      run: async d => {
        await d.click(verseText(d, '43.3.17'), { right: true })
        await d.click(d.page.getByRole('menuitem', { name: 'Add to memory verses' }))
        await d.pause(500)
      },
    },
    {
      narration:
        'Click Practice beside a verse. Read it aloud, then click Hide more. A few words go, and you say the verse again. Each time, more words go.',
      run: async d => {
        await d.click('Practice John 3:16')
        await d.pause(1800)
        await d.click('Hide more')
        await d.pause(1500)
        await d.click('Hide more')
        await d.pause(900)
      },
    },
    {
      narration:
        'The Right arrow key hides more too, and the Left arrow goes back. When every word is gone, say the whole verse.',
      run: async d => {
        await d.press('ArrowRight')
        await d.pause(500)
        await d.press('ArrowLeft')
        await d.pause(500)
        for (let i = 0; i < 3; i++) await d.press('ArrowRight')
      },
    },
    {
      narration:
        'Show all lets you check it. Then click I knew it, or Not yet. A verse you know comes back tomorrow, then after three days, a week, and up to four months. One you do not know comes back tomorrow.',
      run: async d => {
        await d.click(practice(d).getByRole('button', { name: 'Show all' }))
        await d.pause(2200)
        await d.point(practice(d).getByRole('button', { name: 'Not yet' }))
        await d.click(practice(d).getByRole('button', { name: 'I knew it' }))
        await d.pause(500)
      },
    },
    {
      narration:
        'The list shows what is due today, and when the others come back. Practice due verses goes through today\'s, one after another.',
      run: async d => {
        await d.point(memory(d).locator('.memory-verse', { hasText: 'John 3:16' }))
        await d.pause(700)
        await d.point('Practice due verses')
      },
    },
    {
      narration:
        'With the class, click Present first. Then click Practice beside a verse, and Practice with the class. They see the passage on the monitor or projector.',
      tv: true,
      run: async d => {
        await d.click('Present ▶')
        await d.click(memory(d).getByRole('button', { name: /^Practice Psalms? 23/ }))
        await d.click(practice(d).getByRole('button', { name: 'Practice with the class' }))
        await d.pause(900)
      },
    },
    {
      narration:
        'Click Hide more, or use a presentation clicker. The class sees blanks, while you still see every word. Finish puts back what was on the monitor or projector before.',
      tv: true,
      run: async d => {
        await d.click('Hide more')
        await d.pause(1500)
        await d.click('Hide more')
        await d.pause(2500)
        await d.click(practice(d).getByRole('button', { name: 'Finish' }))
        await d.pause(500)
      },
    },
    {
      narration:
        'Print cards saves the verses you tick as cards to cut out, in Word or as a PDF.',
      run: async d => {
        await d.click(practice(d).getByRole('button', { name: 'Close' }))
        await d.click(displayBar(d).getByRole('button', { name: 'Stop' }))
        await d.click('Print cards…')
        await d.pause(700)
        await d.click(cards(d).getByRole('button', { name: 'Close' }))
      },
    },
    {
      narration:
        'You will find all of this in Help, under Memory verses.',
      run: async d => {
        await helpAt(d, 'Memory verses')
      },
    },
  ],
}
