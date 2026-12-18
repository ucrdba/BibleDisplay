import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import type { ControlApi } from '../../src/shared/api'

/** Made-up Recent entries: never the user's own. */
export const DEMO_RECENT = ['rom 8:28', 'isa 40:31', 'mt 5:3-12', 'ps 23']

/** A sample lesson for the lesson videos. */
export const DEMO_LESSON = [
  'Lesson: The Good Shepherd',
  'ps 23',
  '> Read it together, slowly.',
  'jn 10:11-16',
  '> Ask: what does a good shepherd do for his sheep?',
  'map: Palestine in the time of Christ',
  '> Point out Bethlehem, where David kept his father\'s sheep.',
  'lk 15:3-7',
  '> The shepherd goes after the one that is lost.',
].join('\r\n')

/** What a chatbot might answer to the AI prompt, for video 12: a short lesson in a code block, with one deliberate bad step. */
export const DEMO_CHATBOT_ANSWER = [
  'Sure! Here is a short lesson on the lost sheep for a children\'s class, using the King James Version.',
  '',
  '```text',
  'Lesson: The Lost Sheep',
  '> About twenty minutes. Start with a song.',
  'luke 15:3-7',
  '> Ask: how would you feel if you lost something you loved?',
  'mt 18:12-14',
  'map: Palestine in the time of Christ',
  '> Show where shepherds kept their flocks.',
  'luke 15:99',
  'jn 10:11-16',
  '```',
  '',
  'I hope this helps your class! Let me know if you would like more questions.',
].join('\n')

/** Writes the sample lesson as "The Good Shepherd.txt" in dir and returns its path. */
export function writeDemoLesson(dir: string): string {
  const file = join(dir, 'The Good Shepherd.txt')
  writeFileSync(file, `${DEMO_LESSON}\r\n`)
  return file
}

/** Adds the demo Recent entries and highlights through the app's own API, then reloads so the window shows them. */
export async function seedDemo(page: Page): Promise<void> {
  await page.evaluate(async recent => {
    const api = (window as unknown as { bible: { control: ControlApi } }).bible.control
    for (const input of recent) await api.addRecent(input)
    // Genesis 1:1 "In the beginning" and John 3:16 "God" (character positions within the verse).
    await api.addHighlights([{ bookId: 1, chapter: 1, verse: 1, start: 0, end: 16 }], '#ffd84a')
    await api.addHighlights([{ bookId: 43, chapter: 3, verse: 16, start: 4, end: 7 }], '#8fd18f')
  }, DEMO_RECENT)
  await page.reload()
}

/** The LibriVox recording holding Psalm 23 (public domain), for video 08; null when it is not on this machine. */
export function findDemoAudio(root: string, documents: string): string | null {
  const name = 'bible_052_kjv_64kb.mp3'
  for (const dir of [join(root, 'data', 'source', 'audio'), join(documents, 'Bible Display Audio')]) {
    if (existsSync(join(dir, name))) return join(dir, name)
  }
  return null
}

/** Copies the recording into <work>/audio and returns that folder. */
export function copyDemoAudio(file: string, work: string): string {
  const dir = join(work, 'audio')
  mkdirSync(dir, { recursive: true })
  copyFileSync(file, join(dir, 'bible_052_kjv_64kb.mp3'))
  return dir
}
