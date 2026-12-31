import { join } from 'node:path'
import type { Director, VideoScript } from '../tool/model'
import { ROOT } from '../tool/app'
import { workFolder } from '../tool/workFolder'
import { helpAt, openMyWork, verseBox } from './ui'

const plan = (d: Director) => d.page.locator('.plan')
const dialog = (d: Director) => d.page.getByRole('dialog', { name: 'Print plan' })
/** A date as the date box takes it, some days from today. */
const day = (offset: number) => {
  const t = new Date()
  t.setDate(t.getDate() + offset)
  return [t.getFullYear(), t.getMonth() + 1, t.getDate()].map(n => String(n).padStart(2, '0')).join('-')
}

export const readingPlan: VideoScript = {
  async setup(d) {
    await d.stubDialogs({ save: join(workFolder(ROOT, ['_work', '23']), 'Reading plan.docx') })
    await verseBox(d).waitFor()
  },
  scenes: [
    {
      narration:
        'This video shows the yearly reading plan, which takes you through the whole Bible in a year, about 11 minutes a day.',
    },
    {
      narration:
        'Open My Work, and click Plan. First choose the order: the Old and New Testament together, or straight through from Genesis to Revelation.',
      run: async d => {
        await openMyWork(d, 'Plan')
        await d.pause(700)
        await d.point(plan(d).getByLabel('Order'))
      },
    },
    {
      narration:
        'Already reading somewhere? Choose Genesis to Revelation, and type the place in Begin at, such as Exodus 12, verse 14. The plan starts there, and goes on to the end of Revelation.',
      run: async d => {
        const order = plan(d).getByLabel('Order')
        const begin = plan(d).getByLabel('Begin at')
        await d.point(order)
        await order.selectOption('straight')
        await d.pause(600)
        await d.type(begin, 'ex 12:14')
        await d.point(plan(d).getByRole('status').filter({ hasText: 'from Exodus 12:14' }))
        await d.pause(2500)
        // The rest of the video follows a plan of the whole Bible.
        await d.click(begin)
        await begin.fill('')
        await d.point(order)
        await order.selectOption('together')
      },
    },
    {
      narration:
        'Then choose the day to start, and a free day each week if you want one. This plan starts two days ago, to show what happens when you fall behind. Click Start plan.',
      run: async d => {
        await d.point(plan(d).getByLabel('Free day'))
        await d.click(plan(d).getByLabel('Start on'))
        await plan(d).getByLabel('Start on').fill(day(-2))
        await d.pause(2500)
        await d.click('Start plan')
      },
    },
    {
      narration:
        'Today\'s readings are at the top. Click one to open it. Only you see it: the monitor or projector does not change.',
      run: async d => {
        await d.click(d.page.locator('.plan-today').getByRole('button').first())
        await d.pause(1200)
      },
    },
    {
      narration:
        'Tick Read when you are done. The plan keeps count of how many days you have read.',
      run: async d => {
        await d.click(d.page.locator('.plan-today').getByLabel('Read'))
        await d.point(plan(d).getByText('1 of 365 read'))
        await d.pause(500)
      },
    },
    {
      narration:
        'If you fall behind, it says how many days. Go to the first one shows the first day you have not read, so you can catch up.',
      run: async d => {
        await d.point(d.page.locator('.plan-behind'))
        await d.pause(900)
        await d.click('Go to the first one')
        await d.pause(900)
      },
    },
    {
      narration:
        'Or click Move the unread days to start today. They get new dates, and nothing is skipped. The plan then ends later.',
      run: async d => {
        await d.click('Move the unread days to start today')
        await d.pause(1500)
      },
    },
    {
      narration:
        'Print plan saves the whole year as a file to print, in Word or as a PDF, with a box to tick beside each reading. Type your own title, and choose dates or day numbers. Your own ticks are never printed.',
      run: async d => {
        await d.click('Print plan…')
        await d.type(dialog(d).getByLabel('Title'), 'Our class reads the Bible')
        await d.point(dialog(d).getByLabel(/^Day numbers/))
        await d.click(dialog(d).getByRole('button', { name: 'Save…' }))
        await d.pause(1200)
        await d.click(dialog(d).getByRole('button', { name: 'Close' }))
      },
    },
    {
      narration:
        'You will find all of this in Help, under Yearly reading plan.',
      run: async d => {
        await helpAt(d, 'Yearly reading plan')
      },
    },
  ],
}
