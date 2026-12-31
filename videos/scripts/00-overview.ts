import type { Director, VideoScript } from '../tool/model'
import { writeDemoLesson } from '../tool/demo'
import { ROOT } from '../tool/app'
import { workFolder } from '../tool/workFolder'
import { clickWord, displayBar, dragWords, helpAt, myWork, noAudio, openMyWork, searchBox, sectionName, study, verseBox, verseInBrowse, verseNumber, viewButton, book, chapterButton } from './ui'

const JOHN = 43
const strip = (d: Director) => d.page.locator('.lesson-strip')

export const overview: VideoScript = {
  async setup(d) {
    await noAudio(d, workFolder(ROOT, ['_overview']))
    // A sample lesson for Open... to find.
    await d.stubDialogs({ open: writeDemoLesson(d.work) })
  },
  scenes: [
    {
      narration:
        'Bible Display is for showing the King James Bible on a monitor or projector while you teach. You choose the verses on your computer, and the people in front of you see only what you send.',
    },
    {
      narration:
        'This video is a quick tour of everything it does, and there is a short video on each part. Everything is in one window: find on the left, read in the middle, and study on the right.',
    },
    {
      narration:
        'To find a verse, type it in the verse box and press Enter: jn 3:16 is John chapter 3, verse 16. Ranges, lists and whole chapters work too. Short forms like jn work, and book names are suggested.',
      run: async d => {
        await d.type(verseBox(d), 'jn 3:16', { enter: true })
        await d.pause(800)
      },
    },
    {
      narration:
        'To find words, press Ctrl+F and type them. Results appear as you type, and a click opens one. You can search for words, for an exact phrase, or with patterns. Press Esc in the search box to start again.',
      run: async d => {
        await d.press('Control+f')
        await d.type(searchBox(d), 'still waters')
        await d.pause(700)
        await d.click(d.page.locator('.search-hit').first())
        await d.pause(800)
      },
    },
    {
      narration:
        'Or browse. Click a book, then a chapter, then a verse. Ctrl+click adds more verses, and Shift+click selects a range. Browse is handy when you do not know the reference.',
      run: async d => {
        await d.click(book(d, JOHN))
        await d.click(chapterButton(d, 3))
        await d.click(verseInBrowse(d, 16))
        await d.pause(800)
      },
    },
    {
      narration:
        'The reading pane in the middle shows the chapter, with your selected verses marked. Selected verses shows only those. The arrows open the chapters before and after. Moving around never changes what you have selected.',
      run: async d => {
        await d.click(viewButton(d, 'Selected verses'))
        await d.pause(1200)
        await d.click(viewButton(d, 'Chapter'))
        await d.pause(500)
        await d.click(d.page.getByTitle('Next chapter'))
        await d.click(d.page.getByTitle('Previous chapter'))
        await d.pause(400)
      },
    },
    {
      narration:
        'Click a word to see its Strong\'s entry in the Study column: the Hebrew or Greek word behind the English. Words that have a Strong\'s number are underlined with dots as you move over them.',
      run: async d => {
        await clickWord(d, '43.3.16', 'God')
        await d.point(sectionName(d, 'Strong\'s'))
        await d.pause(1200)
      },
    },
    {
      narration:
        'Used in, above the entry, lists every verse with that same word. The Bible dictionary tells you about people and places, two commentaries explain the verse you clicked, and Topics finds verses by subject, such as forgiveness.',
      run: async d => {
        await d.point(study(d, "Strong's").getByRole('button', { name: /^Used in/ }))
        await d.point(sectionName(d, 'Dictionary'))
        await d.point(sectionName(d, 'Commentary'))
        await d.point(sectionName(d, 'Topics'))
      },
    },
    {
      narration:
        'Notes keeps your own private thoughts on a verse. Compare, above the text, puts another translation beside the King James Version, verse by verse.',
      run: async d => {
        await d.point(sectionName(d, 'Notes'))
        await d.pause(1500)
        await d.click(d.page.locator('.compare-menu__button'))
        await d.click(d.page.getByRole('dialog', { name: 'Compare translations' }).getByLabel(/Berean/))
        await d.pause(1800)
        await d.click(d.page.getByRole('dialog', { name: 'Compare translations' }).getByLabel('Show other translations'))
        await d.press('Escape')
      },
    },
    {
      narration:
        'When you are ready, click Present. The monitor or projector shows the selected verses. From then on it follows what you choose, until you click Stop. Blank hides the verses for a moment, and pressing B brings them back.',
      tv: true,
      run: async d => {
        await d.click('Present ▶')
        await d.pause(1200)
      },
    },
    {
      narration:
        'The Maps section has 81 Bible maps. Pick one and click Show on display, and the map appears on the monitor or projector. Open puts a map in a tab beside the text instead.',
      tv: true,
      run: async d => {
        await d.click(d.page.locator('.maps__item').first())
        await d.pause(500)
        await d.click(d.page.getByRole('button', { name: 'Show on display', exact: true }))
        await d.pause(1500)
      },
    },
    {
      narration:
        'Harmony puts the life of Christ in order. Double-click an event, and what Matthew, Mark, Luke and John each tell of it opens side by side.',
      tv: true,
      run: async d => {
        await d.click(sectionName(d, 'Harmony'))
        await d.type(study(d, 'Harmony').getByLabel('Search events'), 'five thousand')
        await d.click(study(d, 'Harmony').locator('.maps__all').getByRole('button', { name: 'Feeding the five thousand' }), { double: true })
        await d.pause(1800)
      },
    },
    {
      narration:
        'Bible Display can read a chapter aloud, and mark each verse as it is read. Set up audio gives you a reading to download, or you can choose your own recordings. Then play and pause from the bar at the bottom of the reading pane, or press Ctrl+Space.',
      run: async d => {
        await d.click(d.page.getByRole('tablist', { name: 'Reading pane' }).getByRole('tab').first())
        await d.point('Set up audio…')
      },
    },
    {
      narration:
        'Click a verse number, and Cross-references lists related verses, the strongest links first. Click one to show it. The plus button beside a verse adds it to your selection instead.',
      tv: true,
      run: async d => {
        await d.click(verseNumber(d, JOHN, 3, 16))
        await d.pause(900)
        await d.click(d.page.locator('.crossrefs__open').first())
        await d.pause(1200)
      },
    },
    {
      narration: 'To highlight words, drag across them in the reading pane and choose a color. You can also make them bold or underline them. The highlight stays, and shows on the display too. Remove all takes it away again.',
      tv: true,
      run: async d => {
        await dragWords(d, 2, 5)
        await d.pause(500)
        await d.click(d.page.getByRole('toolbar', { name: 'Highlight selected words' }).getByRole('button', { name: 'Bold', exact: true }))
        await d.click(d.page.getByRole('toolbar', { name: 'Highlight selected words' }).getByRole('button', { name: 'Highlight #ffd84a' }))
        await d.pause(1200)
      },
    },
    {
      narration:
        'A lesson is a list of passages, maps and slides to step through in class, each with a private note. Open My Work, choose Lesson, and open a lesson, or build one.',
      run: async d => {
        await openMyWork(d, 'Lesson')
        await d.click(myWork(d).getByRole('button', { name: 'Open…', exact: true }))
        await d.pause(800)
      },
    },
    {
      narration:
        'Add to lesson adds the selected verses as a step. New slide makes a slide of your own, and you can add slides you already have in PowerPoint. Drag a step to move it, and right-click one to add a note.',
      run: async d => {
        await d.click('Add to lesson')
        await d.pause(900)
        await d.point(myWork(d).getByRole('button', { name: 'New slide…', exact: true }))
        await d.point(myWork(d).getByRole('button', { name: 'Add slides from a file…', exact: true }))
      },
    },
    {
      narration:
        'Export saves a lesson as a Word document or a PDF, with the verses and the maps, and your notes if you want them. Handout makes a page for the class, with blanks to fill in and your own questions.',
      run: async d => {
        await d.click(myWork(d).getByRole('button', { name: 'Export…', exact: true }))
        await d.pause(900)
        await d.point(d.page.getByRole('dialog', { name: 'Export lesson' }).getByLabel('Include my notes'))
        await d.pause(600)
        await d.click(d.page.getByRole('dialog', { name: 'Export lesson' }).getByRole('button', { name: 'Cancel', exact: true }))
        await d.point(myWork(d).getByRole('button', { name: 'Handout…', exact: true }))
      },
    },
    {
      narration:
        'To teach, click a step, then press N for the next step and P for the one before. The strip above the text shows your note, and only you see it.',
      tv: true,
      run: async d => {
        await d.click(myWork(d).locator('.lesson-step__open').first())
        await d.pause(800)
        await d.point(strip(d))
        await d.press('n')
        await d.pause(1500)
      },
    },
    {
      narration:
        'While you are presenting a lesson, Page Down and Page Up step through it too, so a presentation clicker works. You can turn this off in Settings.',
      tv: true,
      run: async d => {
        await d.press('PageDown')
        await d.pause(1500)
        // The next step is a map: go back to the passage before the next scenes need the text.
        await d.press('PageUp')
        await d.pause(900)
      },
    },
    {
      narration:
        'Teacher view puts what the class sees, your note, the next step and the time on one screen. Click it, or press T. Press Esc to go back.',
      tv: true,
      run: async d => {
        await d.click('Teacher view')
        await d.pause(2500)
        await d.press('Escape')
      },
    },
    {
      narration:
        'My Work also has a reading plan that takes you through the whole Bible in a year, and memory verses to practice alone or with the class.',
      run: async d => {
        await openMyWork(d, 'Plan')
        await d.pause(1500)
        await openMyWork(d, 'Memory')
        await d.pause(1200)
        await openMyWork(d, 'Lesson')
      },
    },
    {
      narration:
        'Right-click the reading pane to save the selected verses as a list or as text, print them, or add them to Recent. A saved verse list can be opened again later from the Lesson tab.',
      run: async d => {
        await d.click(d.page.locator('.reading-pane__scroll'), { right: true })
        await d.pause(1500)
        await d.press('Escape')
      },
    },
    {
      narration: 'Export saves the whole Bible, or passages you choose, as a PDF or plain text.',
      run: async d => {
        await d.click(d.page.locator('.toolbar').getByRole('button', { name: 'Export…', exact: true }))
        await d.pause(1500)
        await d.click(d.page.getByRole('button', { name: 'Close export' }))
      },
    },
    {
      narration:
        'Settings chooses what a click does, for cross-references, search results and verses in Browse, and a few things about audio and lessons. Every change is saved at once.',
      run: async d => {
        await d.click('Settings')
        await d.pause(500)
        await d.point(d.page.getByRole('group', { name: 'A cross-reference' }))
        await d.pause(900)
        await d.click(d.page.getByRole('button', { name: 'Close settings' }))
      },
    },
    {
      narration:
        'When you are finished, click Stop, and the monitor or projector closes. For a short video on each of these subjects, open Help and look under Videos.',
      run: async d => {
        await d.click(displayBar(d).getByRole('button', { name: 'Stop' }))
        await helpAt(d, 'Videos')
      },
    },
  ],
}
