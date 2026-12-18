import type { VideoScript } from '../tool/model'
import { helpAt, searchBox, searchMode, searchScope, verseBox } from './ui'

export const searching: VideoScript = {
  scenes: [
    {
      narration: 'This video shows how to find verses by the words in them: a word, a phrase, or a pattern.',
    },
    {
      narration:
        'Press Ctrl+F, or open Search in the Find column. The cursor goes to the search box, ready for you to type. It works wherever you are in the window, as long as no other window is open on top.',
      run: async d => {
        await d.press('Control+f')
        await d.pause(600)
      },
    },
    {
      narration:
        'Type the words you want, here still waters. Results appear as you type, with the matching words in bold.',
      run: async d => {
        await d.type(searchBox(d), 'still waters')
        await d.pause(1000)
      },
    },
    {
      narration:
        'A line above the results says how many matches there are. Only one verse in the whole Bible has both of these words, so there is just one result here.',
      run: async d => {
        await d.point(d.page.locator('.search__status'))
        await d.pause(600)
      },
    },
    {
      narration:
        'Click a result to open it. Its chapter opens in the reading pane with that verse selected. To open several results, Ctrl+click or Shift+click them, then press Enter.',
      run: async d => {
        await d.click(d.page.locator('.search-hit').filter({ hasText: /23:2/ }).first())
        await d.pause(900)
      },
    },
    {
      narration:
        'The first list under the search box chooses how the words are matched. All words needs every word, in any order. Any word needs at least one.',
      run: async d => {
        await d.point(searchMode(d))
        await d.pause(600)
      },
    },
    {
      narration: 'Exact phrase wants the words side by side, in order. The first and last word can be partial, like still wat.',
      run: async d => {
        await searchMode(d).selectOption('phrase')
        await d.pause(500)
        await d.type(searchBox(d), 'still wat')
        await d.pause(1500)
      },
    },
    {
      narration:
        'The second list limits the search to the Old Testament, the New Testament, the Gospels, or one book.',
      run: async d => {
        await d.point(searchScope(d))
        await searchScope(d).selectOption('nt')
        await d.pause(1500)
        await searchScope(d).selectOption('bible')
        await d.pause(400)
      },
    },
    {
      narration:
        'In All words, a star at the end of a word finds longer words too: faith* also finds faithful. Capital letters do not matter, but use the King James spelling, such as loveth.',
      run: async d => {
        await d.point(searchMode(d))
        await searchMode(d).selectOption('all')
        await d.pause(400)
        await d.type(searchBox(d), 'faith*')
        await d.pause(1800)
      },
    },
    {
      narration: 'Press Esc in the search box to clear the search and start again.',
      run: async d => {
        await d.press('Escape')
        await d.pause(1200)
      },
    },
    {
      narration:
        'There is a shortcut too. In the verse box at the top, type a question mark and then your words, like ?still waters, and press Enter. That searches for those words.',
      run: async d => {
        await d.type(verseBox(d), '?still waters', { enter: true })
        await d.pause(1800)
      },
    },
    {
      narration:
        'The last choice, Regex, is for exact patterns that the others cannot find. For example, faith.*love finds verses where love comes after faith. You do not need it for everyday searching.',
      run: async d => {
        await d.point(searchMode(d))
        await searchMode(d).selectOption('regex')
        await d.pause(500)
        await d.type(searchBox(d), 'faith.*love')
        await d.pause(1500)
      },
    },
    {
      narration: 'Help explains searching under Search, and there is a step by step guide to patterns under Regex searches.',
      run: async d => helpAt(d, 'Search'),
    },
  ],
}
