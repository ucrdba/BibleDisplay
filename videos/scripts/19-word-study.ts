import type { Director, VideoScript } from '../tool/model'
import { clickWord, helpAt, helpHeading, openPassage, sectionName, study, verseBox, verseNumber } from './ui'

const strongs = (d: Director) => study(d, "Strong's")
const dictionary = (d: Director) => study(d, 'Dictionary')
const commentary = (d: Director) => study(d, 'Commentary')

/** Right-clicks a word of a verse, the way clickWord clicks one. */
async function rightClickWord(d: Director, verseKey: string, word: string): Promise<void> {
  const verse = d.page.locator(`.reading-pane [data-verse-key="${verseKey}"]`)
  await verse.evaluate((el, w) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const at = (n.textContent ?? '').indexOf(w)
      if (at < 0) continue
      const r = document.createRange()
      r.setStart(n, at)
      r.setEnd(n, at + w.length)
      const b = r.getBoundingClientRect()
      const m = document.createElement('div')
      m.id = 'video-word-target'
      m.style.cssText = `position:fixed;pointer-events:none;left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px`
      document.body.appendChild(m)
      return
    }
    throw new Error(`No word "${w}" in this verse.`)
  }, word)
  const marker = d.page.locator('#video-word-target')
  await d.point(marker)
  const box = (await marker.boundingBox())!
  await d.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' })
  await marker.evaluate(el => el.remove())
  await d.pause(500)
}

export const wordStudy: VideoScript = {
  async setup(d) {
    // Maps folded, so Strong's has room for its list.
    await openPassage(d, '1 cor 13:4')
    await sectionName(d, 'Maps').click()
  },
  scenes: [
    {
      narration:
        'This video shows three ways to look deeper into a verse: a word study, the Bible dictionary, and the commentaries.',
    },
    {
      narration:
        'Click a word to see its Strong\'s entry, here charity, in First Corinthians 13. Then click Used in 106 verses, and every verse with that Greek word is listed.',
      run: async d => {
        await clickWord(d, '46.13.4', 'Charity')
        await d.pause(900)
        await d.click(strongs(d).getByRole('button', { name: 'Used in 106 verses' }))
        await d.pause(900)
      },
    },
    {
      narration:
        'Translated shows how the King James Bible puts that word into English, and how many times. Click charity 28 to list only those verses. Click it again for all of them.',
      run: async d => {
        await d.click(strongs(d).getByRole('button', { name: 'charity 28' }))
        await d.pause(2200)
        await d.click(strongs(d).getByRole('button', { name: 'charity 28' }))
        await d.pause(600)
      },
    },
    {
      narration:
        'Click a verse in the list to open it, or the plus button to add it to your selection. The list stays, so you can go through the verses one by one.',
      run: async d => {
        await d.click(strongs(d).locator('.word-study__open').nth(1))
        await d.pause(1500)
      },
    },
    {
      narration:
        'The Bible dictionary explains people, places and things. Right-click a name, here Nicodemus in John 3, and choose Look up. The article opens in the Dictionary section.',
      run: async d => {
        await d.type(verseBox(d), 'jn 3:1', { enter: true })
        await rightClickWord(d, '43.3.1', 'Nicodemus')
        await d.click(d.page.getByRole('menuitem', { name: 'Look up “Nicodemus”' }))
        await d.pause(900)
      },
    },
    {
      narration:
        'Choose Easton\'s dictionary or Smith\'s. At the top of an article on a person you often see what the name means. You can also type a name in the box to look it up.',
      run: async d => {
        await d.point(dictionary(d).getByText(/Meaning \(Hitchcock\)/))
        await d.pause(500)
        await d.click(dictionary(d).getByRole('button', { name: "Smith's" }))
        await d.pause(900)
        await d.click(dictionary(d).getByRole('button', { name: "Easton's" }))
        await d.type(dictionary(d).getByRole('combobox'), 'ephah', { enter: true })
        await d.pause(500)
      },
    },
    {
      narration:
        'Verses in an article are links, and so are the names of other articles. Back returns to the article before.',
      run: async d => {
        await d.point(dictionary(d).locator('.dictionary__link').first())
        await d.pause(700)
        await d.click(dictionary(d).getByRole('button', { name: '‹ Back' }))
        await d.pause(700)
      },
    },
    {
      narration:
        'The Commentary section explains the verse you last clicked, here John 3:16. Choose JFB for short notes on most verses, or Matthew Henry for one note on a group of verses.',
      run: async d => {
        await d.click(verseNumber(d, 43, 3, 16))
        await d.pause(500)
        await d.click(commentary(d).getByRole('button', { name: 'Matthew Henry' }))
        await d.pause(1500)
        await d.click(commentary(d).getByRole('button', { name: 'JFB' }))
      },
    },
    {
      narration:
        'The buttons with an arrow open other commentaries in your web browser, at the same chapter, so they need the internet. You can add your own in Settings.',
      run: async d => {
        await d.point(commentary(d).getByRole('button', { name: /^Guzik/ }))
        await d.point(commentary(d).getByRole('button', { name: /^Chuck Smith/ }))
      },
    },
    {
      narration:
        'The list, the dictionary and the commentaries are for you. They never go to the monitor or projector. You will find them in Help, under Strong\'s concordance, Commentary and Bible dictionary.',
      run: async d => {
        await helpAt(d, "Strong's concordance")
        await d.pause(700)
        await d.point(helpHeading(d, 'Commentary'))
        await d.pause(500)
        await d.point(helpHeading(d, 'Bible dictionary'))
      },
    },
  ],
}
