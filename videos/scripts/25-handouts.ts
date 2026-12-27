import { join } from 'node:path'
import type { Director, VideoScript } from '../tool/model'
import { writeDemoLesson } from '../tool/demo'
import { ROOT } from '../tool/app'
import { workFolder } from '../tool/workFolder'
import { helpAt, myWork, openMyWork, verseBox } from './ui'

const handout = (d: Director) => d.page.getByRole('dialog', { name: 'Handout' })
const button = (d: Director, name: string) => handout(d).getByRole('button', { name, exact: true })
/** A word of a verse in the handout, by its place in the verse. */
const word = (d: Director, verse: string, text: string) => handout(d).locator(`.handout-word[data-verse="${verse}"]`, { hasText: text }).first()
let folder = ''

export const handouts: VideoScript = {
  async setup(d) {
    folder = workFolder(ROOT, ['_work', '25'])
    await verseBox(d).waitFor()
    await openMyWork(d, 'Lesson', false)
    await d.stubDialogs({ open: writeDemoLesson(folder) })
    await myWork(d).getByRole('button', { name: 'Open…', exact: true }).click()
    await myWork(d).locator('.lesson-step__open').first().waitFor()
  },
  scenes: [
    {
      narration:
        'This video shows how to make a handout from a lesson: the verses with blanks to fill in, your own questions, and a separate answer sheet for you.',
    },
    {
      narration:
        'Open your lesson in the Lesson tab, then click Handout.',
      run: async d => {
        await d.click(myWork(d).getByRole('button', { name: 'Handout…', exact: true }))
        await d.pause(500)
      },
    },
    {
      narration:
        'Click a word to leave it blank. Click it again to bring it back.',
      run: async d => {
        await d.click(word(d, '19.23.1', 'shepherd'))
        await d.pause(500)
        await d.click(word(d, '19.23.1', 'want'))
        await d.click(word(d, '19.23.1', 'want'))
      },
    },
    {
      narration:
        'Or let Bible Display choose some. Pick Few, Some or Many, then click Suggest blanks. It never takes away the ones you chose.',
      run: async d => {
        await d.point(handout(d).getByLabel('How many blanks'))
        await d.click(button(d, 'Suggest blanks'))
        await d.pause(900)
      },
    },
    {
      narration:
        'Under each passage, Leave whole prints it without any blanks. Clear blanks takes them away, so you can start that passage again.',
      run: async d => {
        await d.point(handout(d).getByLabel(/^Leave whole/).first())
        await d.pause(900)
        await d.point(handout(d).getByRole('button', { name: /^Clear blanks/ }).first())
      },
    },
    {
      narration:
        'Add question puts a question under a passage, a map or the whole lesson. Choose how many lines it gets to write on. An answer you type shows only on your answer sheet.',
      run: async d => {
        await d.click(handout(d).getByRole('button', { name: /^Add question/ }).first())
        await d.page.keyboard.type('Who is the shepherd?', { delay: 60 })
        await d.point(handout(d).getByLabel('Lines for question 1'))
        await d.type(handout(d).getByLabel('Answer 1'), 'The LORD')
        await d.pause(400)
      },
    },
    {
      narration:
        'Word list prints the missing words, in mixed-up order. Untick it for a harder handout.',
      run: async d => {
        await d.point(handout(d).getByLabel('Word list'))
        await d.pause(500)
      },
    },
    {
      narration:
        'Save handout saves the page for the class, in Word or as a PDF. Save answer sheet saves yours, as a separate file. Your private notes are on neither.',
      run: async d => {
        await d.stubDialogs({ save: join(folder, 'The Good Shepherd - handout.docx') })
        await d.click(button(d, 'Save handout…'))
        await d.pause(1500)
        await d.stubDialogs({ save: join(folder, 'The Good Shepherd - answers.docx') })
        await d.click(button(d, 'Save answer sheet…'))
        await d.pause(900)
      },
    },
    {
      narration:
        'The blanks and questions are part of the lesson. Close the handout, then click Save in the Lesson tab to keep them for next time.',
      run: async d => {
        await d.click(button(d, 'Close'))
        await d.click(myWork(d).getByRole('button', { name: 'Save', exact: true }))
        await d.pause(700)
      },
    },
    {
      narration:
        'You will find all of this in Help, under Student handouts.',
      run: async d => {
        await helpAt(d, 'Student handouts')
      },
    },
  ],
}
