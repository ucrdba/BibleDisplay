import { join } from 'node:path'
import type { Director, VideoScript } from '../tool/model'
import { ROOT } from '../tool/app'
import { workFolder } from '../tool/workFolder'
import { helpAt, helpHeading, verseBox } from './ui'

const menuItem = (d: Director, name: string) => d.page.getByRole('menuitem', { name, exact: true })
const exportDialog = (d: Director) => d.page.getByRole('dialog', { name: 'Export' })
const verse = (d: Director) => d.page.locator('.reading__verse').first()

let folder = ''

export const saving: VideoScript = {
  async setup(d) {
    // Files go in a git-ignored folder under the repo; workFolder refuses a path holding the user's Windows name.
    folder = workFolder(ROOT, ['_work', '14'])
    await verseBox(d).fill('ps 23, jn 3:16-18')
    await verseBox(d).press('Enter')
    await d.page.locator('.reading__verse.is-selected').first().waitFor()
  },
  scenes: [
    {
      narration:
        'This video shows how to save the verses you have selected, print them, and export all or part of the Bible as a PDF or a text file. First, select some verses.',
    },
    {
      narration:
        'To paste the verses somewhere else, such as Word or an email, press Ctrl+C. Or right-click the text and choose Copy verses. The reference and the verse numbers come too. In Word, press Ctrl+V.',
      run: async d => {
        await d.click(verse(d), { right: true })
        await d.point(menuItem(d, 'Copy verses'))
        await d.pause(2500)
        // Not clicked: it would replace what is on this computer's clipboard.
        await d.press('Escape')
      },
    },
    {
      narration:
        'Right-click the reading pane. Save verse list keeps the references as a text file, and Save verse text keeps the headings and the full words of each verse, to paste elsewhere. A note at the top confirms the file name.',
      run: async d => {
        await d.stubDialogs({ save: join(folder, 'Verse list.txt') })
        await d.click(verse(d), { right: true })
        await d.click(menuItem(d, 'Save verse list…'))
        await d.pause(1500)
        await d.stubDialogs({ save: join(folder, 'Verse text.txt') })
        await d.click(verse(d), { right: true })
        await d.click(menuItem(d, 'Save verse text…'))
        await d.pause(1500)
      },
    },
    {
      narration:
        'Print opens your computer\'s print dialog for the selected passages, with the words of Jesus in red. Choose Microsoft Print to PDF there if you would rather have a file. We will not print now.',
      run: async d => {
        await d.click(verse(d), { right: true })
        await d.point(menuItem(d, 'Print…'))
        await d.pause(6000)
        await d.press('Escape')
        await d.pause(500)
      },
    },
    {
      narration:
        'To save more, click Export at the top. Choose Books, with buttons for the Whole Bible, either Testament or the Gospels, or tick books one by one. Or choose Passages, and type references such as Psalm 23.',
      run: async d => {
        await d.click(d.page.locator('.toolbar').getByRole('button', { name: 'Export…', exact: true }))
        await d.click(exportDialog(d).getByRole('button', { name: 'Whole Bible', exact: true }))
        await d.click(exportDialog(d).getByRole('button', { name: 'Gospels', exact: true }))
        await d.click(exportDialog(d).getByRole('radio', { name: 'Passages' }))
        await d.type(exportDialog(d).getByRole('textbox', { name: 'Passages' }), 'ps 23, jn 3:16-18')
        await d.pause(500)
      },
    },
    {
      narration:
        'Then choose the format: PDF, or Plain text. A PDF can be Standard or Large print. Large print of the whole Bible warns you that it can run to thousands of pages. Then Export asks where to save it.',
      run: async d => {
        await d.click(exportDialog(d).getByRole('radio', { name: 'Books' }))
        await d.click(exportDialog(d).getByRole('button', { name: 'Whole Bible', exact: true }))
        await d.click(exportDialog(d).getByRole('radio', { name: 'Plain text' }))
        await d.click(exportDialog(d).getByRole('radio', { name: 'PDF' }))
        await d.click(exportDialog(d).getByRole('radio', { name: 'Large print' }))
        await d.point(exportDialog(d).locator('.export-warning'))
        await d.pause(4500)
        await d.click(exportDialog(d).getByRole('button', { name: 'Close export' }))
        await d.pause(400)
      },
    },
    {
      narration: 'You will find all of this in Help. Saving and printing is one section, and Exporting the Bible is the next.',
      run: async d => {
        await helpAt(d, 'Saving and printing')
        await d.point(helpHeading(d, 'Exporting the Bible'))
      },
    },
  ],
}
