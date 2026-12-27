import type { Director, VideoScript } from '../tool/model'
import { helpAt, verseBox } from './ui'

const bar = (d: Director) => d.page.getByRole('toolbar', { name: 'Display' })
const follow = (d: Director) => bar(d).getByRole('checkbox', { name: 'Follow', exact: true })

export const presenting: VideoScript = {
  async setup(d) {
    // John 3:1-21 selected, ready to present.
    await verseBox(d).fill('jn 3:1-21')
    await verseBox(d).press('Enter')
    await d.page.locator('.reading__verse.is-selected').first().waitFor()
  },
  scenes: [
    {
      narration:
        'This video shows how to present on a monitor or projector: sending verses to it, keeping your reading private, blanking it, and changing the size of the text.',
    },
    {
      narration:
        'Select the verses you want, here John 3, verses 1 to 21, and click Present. The monitor or projector opens and shows them. With a second screen connected, it fills that screen.',
      tv: true,
      run: async d => {
        await d.click('Present ▶')
        await d.pause(1200)
      },
    },
    {
      narration:
        'If you only have one monitor, the monitor or projector opens in a window on your own screen, like this, so you can practise before the class.',
      tv: true,
      run: async d => d.pause(1500),
    },
    {
      narration:
        'The bar under the buttons says what is on display. The small picture under Display, in the Study column, shows what the monitor or projector looks like.',
      tv: true,
      run: async d => {
        await d.point(d.page.locator('.present-bar__shown'))
        await d.point(d.page.locator('.section--display'))
      },
    },
    {
      narration:
        'Follow starts ticked. That means whatever you open goes to the monitor or projector at once. Type Psalm 23 and press Enter, and the monitor or projector changes with you.',
      tv: true,
      run: async d => {
        await d.point(follow(d))
        await d.type(verseBox(d), 'ps 23', { enter: true })
        await d.pause(1500)
      },
    },
    {
      narration:
        'Untick Follow to look ahead in private. Now open Romans 8, verses 28 to 39. You see it, but the monitor or projector stays exactly as it was.',
      tv: true,
      run: async d => {
        await d.click(follow(d))
        await d.type(verseBox(d), 'rom 8:28-39', { enter: true })
        await d.pause(1800)
      },
    },
    {
      narration:
        'When you are ready, click Send to display. Ctrl+Enter does the same. The monitor or projector changes to what you have in front of you.',
      tv: true,
      run: async d => {
        await d.click('Send to display')
        await d.pause(1500)
      },
    },
    {
      narration:
        'Tick Follow again, and the monitor or projector goes back to following you. Your choice is remembered, even after you stop presenting.',
      tv: true,
      run: async d => {
        await d.click(follow(d))
        await d.pause(900)
      },
    },
    {
      narration:
        'Press B to blank the monitor or projector. It shows the Bible Display logo while you talk. Press B again to bring the verses back, as long as you are presenting. If you would rather have a blank screen than the logo, choose it in Settings.',
      tv: true,
      run: async d => {
        await d.press('b')
        await d.pause(1800)
        await d.press('b')
        await d.pause(800)
      },
    },
    {
      narration: 'The A plus and A minus buttons make the text on the monitor or projector bigger or smaller.',
      tv: true,
      run: async d => {
        await d.click('A+')
        await d.pause(900)
        await d.click('A+')
        await d.pause(900)
        await d.click('A−')
        await d.pause(900)
      },
    },
    {
      narration:
        'The arrow buttons scroll the monitor or projector, and so does the mouse wheel over the small picture. Page Down and the arrow keys scroll only your own reading pane.',
      tv: true,
      run: async d => {
        await d.click('▼')
        await d.pause(700)
        await d.click('▼')
        await d.pause(900)
        await d.click('▲')
        await d.pause(900)
      },
    },
    {
      narration:
        'If you have more than one screen connected, a list beside Present chooses which one shows the monitor or projector. Automatic picks the first extra screen, and your choice is remembered.',
      tv: true,
      run: async d => {
        const list = d.page.locator('.toolbar__monitor')
        if ((await list.count()) > 0) await d.point(list)
        await d.pause(600)
      },
    },
    {
      narration: 'When you are finished, click Stop, and the monitor or projector closes. You will find all of this in Help, under Presenting on a second monitor.',
      run: async d => {
        await d.click(bar(d).getByRole('button', { name: 'Stop' }))
        await helpAt(d, 'Presenting on a second monitor')
      },
    },
  ],
}
