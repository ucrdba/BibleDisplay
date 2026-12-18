import type { Director, VideoScript } from '../tool/model'
import { join } from 'node:path'
import { writeDemoLesson } from '../tool/demo'
import { helpAt, verseBox } from './ui'

const lists = (d: Director) => d.page.getByRole('region', { name: 'Lists' })
const dialog = (d: Director) => d.page.getByRole('dialog', { name: 'Export lesson' })

export const lessonsExport: VideoScript = {
  async setup(d) {
    // Open the sample lesson before filming starts, and say where Export will save it.
    await verseBox(d).waitFor()
    const head = lists(d).getByRole('button', { name: /^\W*Lists$/ })
    if ((await head.getAttribute('aria-expanded')) === 'false') await head.click()
    await lists(d).getByRole('tab', { name: 'Lesson' }).click()
    await d.stubDialogs({ open: writeDemoLesson(d.work) })
    await lists(d).getByRole('button', { name: 'Open…', exact: true }).click()
    await d.stubDialogs({ save: join(d.work, 'The Good Shepherd.docx') })
  },
  scenes: [
    {
      narration:
        'This video shows how to save a lesson as a Word document or a PDF: your own teaching notes, or a handout for the class.',
    },
    {
      narration: 'Open the lesson in the Lesson tab, then click Export, next to Save As. The Export lesson window opens.',
      run: async d => {
        await d.click(lists(d).getByRole('button', { name: 'Export…', exact: true }))
        await d.pause(900)
      },
    },
    {
      narration:
        'Choose Word if you want to change the text afterwards, or PDF for a file that looks the same everywhere. Each passage comes with its verses, and each map as a picture.',
      run: async d => {
        await d.point(dialog(d).getByLabel('Word (.docx)'))
        await d.pause(900)
        await d.point(dialog(d).getByLabel('PDF'))
        await d.pause(900)
      },
    },
    {
      narration:
        'Include my notes puts your notes under each step, for you as the teacher. Untick it to make a handout for the class without them.',
      run: async d => {
        await d.click(dialog(d).getByLabel('Include my notes'))
        await d.pause(700)
        await d.click(dialog(d).getByLabel('Include my notes'))
      },
    },
    {
      narration:
        'Open it when saved opens the file straight away, in Word or in your PDF reader. Click Export, choose where to save it, and the app tells you it is saved.',
      run: async d => {
        await d.point(dialog(d).getByLabel('Open it when saved'))
        await d.click(dialog(d).getByRole('button', { name: 'Export…', exact: true }))
        await d.pause(1500)
        await d.point(dialog(d).getByText(/^Saved:/))
      },
    },
    {
      narration:
        'A step marked with a warning cannot be shown, so it appears as not found, and the app asks before saving. You will find this in Help, under Lessons and the Recent list.',
      run: async d => {
        await d.click(dialog(d).getByRole('button', { name: 'Close', exact: true }))
        await helpAt(d, 'Lessons and the Recent list')
      },
    },
  ],
}
