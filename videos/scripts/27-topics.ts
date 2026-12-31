import type { Director, VideoScript } from '../tool/model'
import { displayBar, helpAt, openPassage, sectionName, study, verseNumber } from './ui'

const topics = (d: Director) => study(d, 'Topics')
const subjectBox = (d: Director) => topics(d).getByRole('combobox')
const pointAbout = (d: Director, words: string) => topics(d).locator('.topics__point', { hasText: words }).first()

export const topicsVideo: VideoScript = {
  async setup(d) {
    // The sections above are folded, so Topics has the room.
    await openPassage(d, 'jn 3:16')
    for (const name of ['Maps', "Strong's", 'Cross-references', 'Commentary']) {
      const head = sectionName(d, name)
      if ((await head.getAttribute('aria-expanded')) === 'true') await head.click()
    }
  },
  scenes: [
    {
      narration: 'This video shows how to find verses by subject, such as forgiveness, even where the verses do not use that word.',
    },
    {
      narration:
        "Click Topics, in the Study column, to open the section. It has two books that list verses by subject: Nave's Topical Bible and Torrey's New Topical Textbook.",
      run: async d => {
        await d.click(sectionName(d, 'Topics'))
        await d.pause(500)
        await d.point(topics(d).getByRole('button', { name: "Nave's" }))
        await d.point(topics(d).getByRole('button', { name: "Torrey's" }))
      },
    },
    {
      narration:
        'Type a subject in the box, here prayer, and choose it from the list. Each line is a point about the subject, with the verses for it.',
      run: async d => {
        await d.click(topics(d).getByRole('button', { name: "Torrey's" }))
        await d.type(subjectBox(d), 'prayer')
        await d.click(topics(d).getByRole('option', { name: 'Prayer', exact: true }))
        await d.pause(700)
      },
    },
    {
      narration: 'Click the small arrow beside a point, and its verses are written out right there. Click it again to put them away.',
      run: async d => {
        const arrow = pointAbout(d, 'God hears').getByRole('button', { name: 'Verses written out' })
        await d.click(arrow)
        await d.pause(2500)
        await d.click(arrow)
        await d.pause(400)
      },
    },
    {
      narration: 'Click a reference to open it in the reading pane. The subject stays where it is, so you can go on to the next one.',
      run: async d => {
        await d.click(pointAbout(d, 'God hears').locator('.dictionary__link').first())
        await d.pause(1800)
      },
    },
    {
      narration: 'In a long subject the headings are folded. Show points opens one, and tells you how many points are under it.',
      run: async d => {
        await d.click(topics(d).getByRole('button', { name: /^Show \d+ points?$/ }).first())
        await d.pause(1500)
      },
    },
    {
      narration:
        "Choose Nave's to see the same subject in the other book. If only one of them has the subject, you see that one, and it says so.",
      run: async d => {
        await d.click(topics(d).getByRole('button', { name: "Nave's" }))
        await d.pause(1800)
      },
    },
    {
      narration:
        'It works the other way round too. Click the number of a verse, here John 3:16, and Subjects for John 3:16 lists what both books have it under. Click one, and it opens at that verse.',
      run: async d => {
        const john = d.page.getByRole('list', { name: 'Selected passages' })
        await d.type(d.page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23'), 'jn 3', { enter: true })
        await john.waitFor()
        await d.click(verseNumber(d, 43, 3, 16))
        await d.point(topics(d).getByRole('button', { name: /Subjects for John 3:16/ }))
        await d.click(topics(d).locator('.topics__cited .dictionary__link').nth(1))
        await d.pause(1500)
      },
    },
    {
      narration:
        'The plus button beside a point adds all its verses to your selection. Then you can present them, or put them in a lesson with Add to lesson.',
      run: async d => {
        await d.click(topics(d).locator('.topics__point.is-marked').getByRole('button', { name: 'Add all these verses to the selection' }))
        await d.pause(1000)
        await d.point(d.page.getByRole('list', { name: 'Selected passages' }))
        await d.point('Add to lesson')
      },
    },
    {
      narration: 'When you present, the class sees only the verses. The subjects and points are for you.',
      tv: true,
      run: async d => {
        await d.click('Present ▶')
        await d.pause(1500)
      },
    },
    {
      narration:
        'These are older books, and each has the views of its author. Click Stop when you are done. You will find all of this in Help, under Topics.',
      run: async d => {
        await d.click(displayBar(d).getByRole('button', { name: 'Stop' }))
        await helpAt(d, 'Topics')
      },
    },
  ],
}
