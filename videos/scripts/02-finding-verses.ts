import type { VideoScript } from '../tool/model'
import { helpAt, passageItem, verseBox } from './ui'

export const findingVerses: VideoScript = {
  scenes: [
    {
      narration:
        'This video shows how to type verses into the verse box at the top of the window, and how to look after the passages you have picked.',
    },
    {
      narration:
        'Click the verse box and type a book and a verse, like jn 3:16. Then press Enter. The chapter opens with that verse selected, and marked in blue.',
      run: async d => {
        await d.type(verseBox(d), 'jn 3:16', { enter: true })
        await d.pause(800)
      },
    },
    {
      narration: 'You can use the full name, John, a short form, jn, or just the first letters of a name.',
      run: async d => {
        await d.type(verseBox(d), 'john 3:16', { enter: true })
        await d.pause(800)
      },
    },
    {
      narration:
        'As you start a book name, a list of books appears. Press the arrow keys to move in it, and Tab or Enter to choose one.',
      run: async d => {
        await d.type(verseBox(d), 'ro')
        await d.pause(900)
        await d.press('ArrowDown')
        await d.pause(500)
        await d.press('Tab')
        await d.pause(500)
      },
    },
    {
      narration: 'A period works like a colon. gen 1.1 is the same as gen 1:1, which can be quicker to type.',
      run: async d => {
        await d.type(verseBox(d), 'gen 1.1', { enter: true })
        await d.pause(900)
      },
    },
    {
      narration: 'A dash makes a range. jn 1:3-5 selects verses 3 to 5.',
      run: async d => {
        await d.type(verseBox(d), 'jn 1:3-5', { enter: true })
        await d.pause(800)
      },
    },
    {
      narration: 'Type only a chapter to select all of it. ps 23 selects the whole of Psalm 23.',
      run: async d => {
        await d.type(verseBox(d), 'ps 23', { enter: true })
        await d.pause(800)
      },
    },
    {
      narration: 'Separate verses with a comma. jn 3:16, 18 selects verses 16 and 18 of the same chapter.',
      run: async d => {
        await d.type(verseBox(d), 'jn 3:16, 18', { enter: true })
        await d.pause(800)
      },
    },
    {
      narration: 'A range can cross from one chapter to the next. jn 1:50-2:3 goes from John chapter 1, verse 50, to chapter 2, verse 3.',
      run: async d => {
        await d.type(verseBox(d), 'jn 1:50-2:3', { enter: true })
        await d.pause(800)
      },
    },
    {
      narration:
        'Two dots after a verse mean: to the end of the chapter. lk 1:18.. selects Luke chapter 1 from verse 18 to its last verse.',
      run: async d => {
        await d.type(verseBox(d), 'lk 1:18..', { enter: true })
        await d.pause(800)
      },
    },
    {
      narration:
        'You can pick several passages at once. Separate them with commas or semicolons. Each passage is listed above the text.',
      run: async d => {
        await d.type(verseBox(d), 'jn 1:3-5, mk 3:1-3; luke 1:2', { enter: true })
        await d.pause(800)
      },
    },
    {
      narration: 'Click a passage in that list to go to it. Click the ✕ beside a passage to take it out of your selection.',
      run: async d => {
        await d.click(passageItem(d, 2).locator('.link-btn'))
        await d.pause(600)
        await d.click(passageItem(d, 3).locator('.icon-btn'))
        await d.pause(600)
      },
    },
    {
      narration:
        'If part of what you type is not right, that part is underlined, and the reason is shown under the box. The parts that are right still show.',
      run: async d => {
        await d.type(verseBox(d), 'jn 3:16, xyz 2', { enter: true })
        await d.pause(2200)
      },
    },
    {
      narration:
        'To start over, click Clear, or press Esc. That empties the verse box and the selected verses. The chapter stays open.',
      run: async d => {
        await d.click('Clear')
        await d.pause(1500)
      },
    },
    {
      narration: 'All the ways to type verses are listed in Help, under Typing verses. There are more examples there, such as ps 23.1.3.4 for verses 1, 3 and 4 of Psalm 23.',
      run: async d => helpAt(d, 'Typing verses'),
    },
  ],
}
