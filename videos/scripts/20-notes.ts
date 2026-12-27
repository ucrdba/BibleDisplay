import { join } from 'node:path'
import type { Director, VideoScript } from '../tool/model'
import { ROOT } from '../tool/app'
import { workFolder } from '../tool/workFolder'
import { helpAt, openPassage, sectionName, study, verseBox, verseText } from './ui'

const notes = (d: Director) => study(d, 'Notes')
const button = (d: Director, name: string) => notes(d).getByRole('button', { name, exact: true })
const menuItem = (d: Director, name: string) => d.page.getByRole('menuitem', { name, exact: true })
/** Types into the note that is open, at a readable speed. */
const write = async (d: Director, text: string) => {
  await notes(d).locator('textarea').waitFor()
  await d.page.keyboard.type(text, { delay: 70 })
}

export const notesVideo: VideoScript = {
  async setup(d) {
    const file = join(workFolder(ROOT, ['_work', '20']), 'My notes.txt')
    await d.stubDialogs({ save: file, open: file })
    await openPassage(d, 'jn 3:16')
    // Two sections folded, so the notes have room.
    await sectionName(d, 'Maps').click()
    await sectionName(d, "Strong's").click()
  },
  scenes: [
    {
      narration:
        'This video shows how to keep your own private notes on verses, find them again, and keep a safe copy.',
    },
    {
      narration:
        'Right-click a verse, here John 3:16, and choose Add note. The Notes section opens, ready for you to type. Notes save by themselves.',
      run: async d => {
        await d.click(verseText(d, '43.3.16'), { right: true })
        await d.click(menuItem(d, 'Add note…'))
        await write(d, 'See Romans 5:8. God loved us before we ever loved him.')
        await d.pause(400)
      },
    },
    {
      narration:
        'A small pencil marks the verse where a note starts. Click it to see the note. Click the note itself to change it, and press Esc when you are done.',
      run: async d => {
        await d.press('Escape')
        await d.click(d.page.locator('.reading__note').first())
        await d.pause(700)
        await d.click(notes(d).locator('.notes__text').first())
        await d.pause(700)
        await d.press('Escape')
      },
    },
    {
      narration:
        'A Bible reference in a note is a link. Click it, here Romans 5:8, and the verse opens.',
      run: async d => {
        await d.click(notes(d).locator('.notes__ref').first())
        await d.pause(1200)
      },
    },
    {
      narration:
        'A note can be on a whole passage. Select it first, here Psalm 23, then right-click a verse in it and choose Add note. If you want the note on that one verse, click Only, beside the name of the passage.',
      run: async d => {
        await d.type(verseBox(d), 'ps 23', { enter: true })
        await d.click(verseText(d, '19.23.1'), { right: true })
        await d.click(menuItem(d, 'Add note…'))
        await write(d, 'Read this one aloud together.')
        await d.point(notes(d).getByRole('button', { name: /^Only/ }))
        await d.pause(500)
        await d.press('Escape')
      },
    },
    {
      narration:
        'Delete, beside a note, removes it. If you did not mean to, click Undo, and it comes back.',
      run: async d => {
        await d.click(button(d, 'Delete').first())
        await d.pause(900)
        await d.click(button(d, 'Undo'))
        await d.pause(500)
      },
    },
    {
      narration:
        'All notes lists every note, in Bible order. Type a word in the box to find the ones that have it.',
      run: async d => {
        await d.click(button(d, 'All notes'))
        await d.pause(900)
        await d.type(notes(d).getByLabel('Search notes'), 'loved')
        await d.pause(900)
        await notes(d).getByLabel('Search notes').fill('')
      },
    },
    {
      narration:
        'Save all notes writes them to a text file, to keep on a USB stick or take to another computer. Bring in notes adds the ones you do not have from such a file. It never changes or deletes a note.',
      run: async d => {
        await d.click(button(d, 'Save all notes…'))
        await d.pause(1500)
        await d.click(button(d, 'Bring in notes…'))
        await d.pause(1200)
      },
    },
    {
      narration:
        'Bible Display also makes a copy each day you use it, and keeps the last ten. Automatic copies opens their folder. They are only on this computer, so save a copy somewhere else too.',
      run: async d => {
        await d.point(button(d, 'Automatic copies'))
      },
    },
    {
      narration:
        'Your notes are private. They are never on the monitor or projector, or in anything you print or export. You will find this in Help, under Notes on verses.',
      run: async d => {
        await d.pause(2500)
        await helpAt(d, 'Notes on verses')
      },
    },
  ],
}
