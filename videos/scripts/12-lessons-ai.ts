import type { Director, VideoScript } from '../tool/model'
import { DEMO_CHATBOT_ANSWER } from '../tool/demo'
import { helpAt, verseBox } from './ui'

const lists = (d: Director) => d.page.getByRole('region', { name: 'Lists' })
const step = (d: Director, n: number) => lists(d).locator('.lesson-step__open').nth(n - 1)

export const lessonsAi: VideoScript = {
  async setup(d) {
    await verseBox(d).waitFor()
    const head = lists(d).getByRole('button', { name: /Lists/ })
    if ((await head.getAttribute('aria-expanded')) === 'false') await head.click()
    await lists(d).getByRole('tab', { name: 'Lesson' }).click()
  },
  scenes: [
    {
      narration:
        'This video shows how to have a chatbot write the first draft of a lesson, and how to bring it into Bible Display. You stay in charge: you check the lesson before you teach it.',
    },
    {
      narration:
        'In the Lesson tab, click Copy AI prompt. It copies instructions for a chatbot, which tell it the plain text format and which maps it may use. The app then tells you what to do next.',
      run: async d => {
        await d.click(lists(d).getByRole('button', { name: 'Copy AI prompt', exact: true }))
        await d.pause(1500)
        await d.point(lists(d).getByText(/^Copied\./))
      },
    },
    {
      narration:
        'Open any chatbot, such as ChatGPT, Claude or Gemini, and paste the prompt. Fill in the first line with your topic and your class, and send it. When it answers, copy its whole answer.',
      run: async d => {
        await d.point(lists(d).getByText(/^Copied\./))
        await d.pause(2500)
      },
    },
    {
      narration:
        'Back in Bible Display, click Paste lesson. If the answer has a lesson in a box of text, the app takes just that. The steps appear, with a dot by the title because it is not saved yet.',
      run: async d => {
        await d.setClipboard(DEMO_CHATBOT_ANSWER)
        await d.click(lists(d).getByRole('button', { name: 'Paste lesson', exact: true }))
        await d.pause(1200)
      },
    },
    {
      narration:
        'A warning mark beside a step means the app could not read it: a verse that does not exist, or a map it cannot find. Point at the mark to see why. Here the chatbot made up a verse.',
      run: async d => {
        await d.point(lists(d).locator('.lesson-step .warn').first())
        await d.pause(1500)
      },
    },
    {
      narration:
        'Delete a step like that, or add the right passage yourself with Add to lesson. To delete it, click it and press the Delete key. The rest of the lesson stays as the chatbot wrote it.',
      run: async d => {
        await d.click(step(d, 4))
        await d.press('Delete')
        await d.pause(900)
      },
    },
    {
      narration:
        'Chatbots make mistakes, and the app only checks that references and maps exist, not what the notes say. Read the lesson before you teach it. You will find this in Help, under Lessons and the Recent list.',
      run: async d => helpAt(d, 'Lessons and the Recent list'),
    },
  ],
}
