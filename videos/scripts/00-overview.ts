import type { Director, VideoScript } from '../tool/model'
import { writeDemoLesson } from '../tool/demo'
import { clickWord, dragWords, helpAt, searchBox, sectionName, verseBox, verseInBrowse, verseNumber, viewButton, book, chapterButton } from './ui'

const JOHN = 43
const strip = (d: Director) => d.page.locator('.lesson-strip')

export const overview: VideoScript = {
  async setup(d) {
    // A sample lesson for Open... to find.
    await d.stubDialogs({ open: writeDemoLesson(d.work) })
  },
  scenes: [
    {
      narration:
        'Bible Display is for showing the King James Bible on a monitor or projector while you teach. You choose the verses on your computer, and the people in front of you see only what you send. This video is a quick tour of everything it does. There is a short video on each part. Everything is in one window: find on the left, read in the middle, and study on the right.',
    },
    {
      narration:
        'To find a verse, type it in the verse box at the top and press Enter. jn 3:16 is John chapter 3, verse 16. You can type ranges, lists and whole chapters too. Short forms work, like jn for John, and the verse box suggests book names as you type.',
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
        'Click a word to see its Strong\'s entry in the Study column: the Hebrew or Greek word behind the English. Words that have a Strong\'s number are tinted as you move over them.',
      run: async d => {
        await clickWord(d, '43.3.16', 'God')
        await d.point(sectionName(d, 'Strong\'s'))
        await d.pause(1200)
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
        'Bible Display can read a chapter aloud. Set up audio gives you a reading to download, or you can choose your own recordings. Then play and pause from the bar at the bottom of the reading pane, or press Ctrl+Space.',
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
      narration: 'To highlight words, drag across them in the reading pane and choose a color. The highlight stays, and shows on the display too. Remove highlight takes it away again.',
      tv: true,
      run: async d => {
        await dragWords(d, 2, 5)
        await d.pause(500)
        await d.click(d.page.getByRole('toolbar', { name: 'Highlight selected words' }).getByRole('button', { name: 'Highlight #ffd84a' }))
        await d.pause(1200)
      },
    },
    {
      narration:
        'A lesson is a list of passages and maps to step through in class, each with a private note. Open Lists, choose Lesson, and open a lesson or build one: Add to lesson adds the selected verses as a step. Drag a step to move it, and right-click one to add a note.',
      run: async d => {
        await d.click(sectionName(d, 'Lists'))
        await d.click(d.page.getByRole('region', { name: 'Lists' }).getByRole('button', { name: 'Open…', exact: true }))
        await d.pause(800)
        await d.click('Add to lesson')
        await d.pause(900)
      },
    },
    {
      narration:
        'A chatbot can write a lesson for you. Copy AI prompt puts instructions on the clipboard. Paste them into any chatbot, copy its answer, and click Paste lesson. Then check what it wrote: a warning mark shows a reference that does not exist.',
      run: async d => {
        const lists = d.page.getByRole('region', { name: 'Lists' })
        await d.click(lists.getByRole('button', { name: 'Copy AI prompt', exact: true }))
        await d.pause(500)
        await d.point(lists.getByRole('button', { name: 'Paste lesson', exact: true }))
      },
    },
    {
      narration:
        'To teach, click a step, then press N for the next step and P for the one before. The strip above the text shows your note, and only you see it. Page Down and Page Up step through the lesson too, so a presentation clicker works.',
      tv: true,
      run: async d => {
        await d.click(d.page.getByRole('region', { name: 'Lists' }).locator('.lesson-step__open').first())
        await d.pause(800)
        await d.point(strip(d))
        await d.press('n')
        await d.pause(1500)
      },
    },
    {
      narration:
        'Right-click the reading pane to save the selected verses as a list or as text, print them, or add them to Recent. Export saves the whole Bible, or passages you choose, as a PDF or plain text. A saved verse list can be opened again later from the Lesson tab.',
      run: async d => {
        await d.click(d.page.locator('.reading-pane__scroll'), { right: true })
        await d.pause(1500)
        await d.press('Escape')
        await d.click('Export…')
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
        await d.click(d.page.getByRole('toolbar', { name: 'Display' }).getByRole('button', { name: 'Stop' }))
        await helpAt(d, 'Videos')
      },
    },
  ],
}
