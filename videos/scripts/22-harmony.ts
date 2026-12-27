import type { Director, VideoScript } from '../tool/model'
import { helpAt, openPassage, sectionName, study, verseText } from './ui'

const harmony = (d: Director) => study(d, 'Harmony')
const view = (d: Director) => d.page.locator('.harmony-view')
const event = (d: Director, title: string) => harmony(d).locator('.maps__all').getByRole('button', { name: title })

export const harmonyVideo: VideoScript = {
  async setup(d) {
    await openPassage(d, 'mk 6:41')
  },
  scenes: [
    {
      narration:
        'This video shows the harmony of the Gospels: the life of Christ in order, with what Matthew, Mark, Luke and John each tell, side by side.',
    },
    {
      narration:
        'Click Harmony, in the Study column, to open the section. The events of the chapter you are reading are at the top, here Mark 6.',
      run: async d => {
        await d.click(sectionName(d, 'Harmony'))
        await d.point(harmony(d).getByText('For Mark 6'))
        await d.pause(500)
      },
    },
    {
      narration:
        'To find an event, type words from its name, such as five thousand. Or type a reference, such as mk 6:41.',
      run: async d => {
        await d.type(harmony(d).getByLabel('Search events'), 'five thousand')
        await d.pause(1500)
      },
    },
    {
      narration:
        'Double-click an event to open it. The accounts are side by side, here from all four Gospels. The name at the top of each one opens its chapter.',
      run: async d => {
        await d.click(event(d, 'Feeding the five thousand'), { double: true })
        await d.pause(1200)
        await d.point(view(d).getByRole('button', { name: 'John 6:1-13' }))
      },
    },
    {
      narration:
        'Untick a Gospel to leave it out. Tick it to bring it back.',
      run: async d => {
        await d.click(view(d).getByLabel('Luke', { exact: true }))
        await d.pause(700)
        await d.click(view(d).getByLabel('Luke', { exact: true }))
      },
    },
    {
      narration:
        'Next event and Previous event go through the life of Christ, one event at a time.',
      run: async d => {
        await d.click('Next event ›')
        await d.pause(1200)
        await d.click('‹ Previous event')
        await d.pause(500)
      },
    },
    {
      narration:
        'When you present, the class sees the accounts you have ticked. Two are easier to read from the back of the room than four.',
      tv: true,
      run: async d => {
        await d.click('Present ▶')
        await d.pause(1200)
        await d.click(view(d).getByLabel('Luke', { exact: true }))
        await d.click(view(d).getByLabel('John', { exact: true }))
        await d.pause(1200)
      },
    },
    {
      narration:
        'Add to lesson adds each account you have ticked as a step of its own.',
      run: async d => {
        await d.click('Add to lesson')
        await d.pause(900)
      },
    },
    {
      narration:
        'You can start from the text too. Right-click a verse in one of the Gospels, and choose Show in harmony.',
      run: async d => {
        await d.click(d.page.getByRole('tab', { name: 'Mark 6' }))
        await d.click(verseText(d, '41.6.48'), { right: true })
        await d.click(d.page.getByRole('menuitem', { name: 'Show in harmony' }))
        await d.pause(1200)
      },
    },
    {
      narration:
        'The order is from A. T. Robertson\'s harmony. Others put some events in a different order. You will find this in Help, under Harmony of the Gospels.',
      run: async d => {
        await d.point(harmony(d).locator('.harmony__credit'))
        await d.pause(1500)
        await helpAt(d, 'Harmony of the Gospels')
      },
    },
  ],
}
