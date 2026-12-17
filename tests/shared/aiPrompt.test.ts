import { describe, expect, it } from 'vitest'
import { lessonPrompt } from '../../src/shared/aiPrompt'
import { parseLesson } from '../../src/shared/lesson'

describe('lessonPrompt', () => {
  const prompt = lessonPrompt(['The Exodus and Conquest of Canaan', 'Palestine in the time of Christ'])

  it('starts with a line to fill in', () => {
    expect(prompt.split('\n')[0]).toBe('Write a Bible lesson on ___ for ___, using the King James Version.')
  })

  it('lists every map title, and explains the format', () => {
    expect(prompt).toContain('- The Exodus and Conquest of Canaan')
    expect(prompt).toContain('- Palestine in the time of Christ')
    for (const text of ['Lesson: ', 'map: ', '> ', 'jn 3:16-18', 'one code block']) expect(prompt).toContain(text)
  })

  it('says not to use maps when there are none', () => {
    expect(lessonPrompt([])).toContain('The maps you may use:\n(none: do not use map: steps)\n')
  })

  it('has an example that reads as a lesson', () => {
    const example = prompt.split('```')[1]
    const lesson = parseLesson(example)
    expect(lesson.title).toBe('The Exodus')
    expect(lesson.steps.length).toBeGreaterThanOrEqual(3)
  })
})
