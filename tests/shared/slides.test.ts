import { NOTHING_SHOWN, shownLabel } from '../../src/shared/presenting'
import { describe, expect, it } from 'vitest'
import { formatLesson, normalizeKeptLesson, parseLesson, type LessonStep } from '../../src/shared/lesson'
import { emptySlide, isPictureName, nextPlace, normalizeSlide, picturesIn, slideLabel, toDisplaySlide, type SlideStep } from '../../src/shared/slides'

const PIC = `${'ab'.repeat(32)}.png`
const slide = (over: Partial<SlideStep> = {}): SlideStep => ({ ...emptySlide(), heading: 'Mercy', points: ['One', 'Two'], ...over })
const verse: LessonStep = { kind: 'passage', text: 'jn 3:16', note: '' }

describe('a slide in the lesson file', () => {
  const lesson = (steps: LessonStep[]) => ({ title: 'T', opening: '', steps })

  it('is written and read back the same', () => {
    const steps = [slide({ reveal: true, bullets: false, note: 'Wait\nfor them' }), verse, slide({ layout: 'left', picture: PIC }), slide({ heading: '', points: [], layout: 'picture', picture: PIC })]
    expect(parseLesson(formatLesson(lesson(steps)))).toEqual(lesson(steps))
  })
  it('is written as the spec says', () => {
    expect(formatLesson(lesson([slide({ reveal: true, note: 'Pairs' })]))).toBe(
      'Lesson: T\r\nslide: Mercy\r\n# slide: layout=words bullets=on reveal=on\r\n- One\r\n- Two\r\n> Pairs\r\n',
    )
  })
  it('can be typed by hand, without the choices', () => {
    expect(parseLesson('Lesson: T\nslide: Mercy\n- One\n-  Two').steps).toEqual([slide()])
  })
  it('takes "- " lines only under a slide', () => {
    expect(parseLesson('Lesson: T\njn 3:16\n- One').steps).toEqual([verse, { kind: 'passage', text: '- One', note: '' }])
  })
  it('keeps its handout questions', () => {
    const step = slide({ handout: { blanks: [], whole: false, questions: [{ text: 'Why?', lines: 2, answer: '' }] } })
    expect(parseLesson(formatLesson(lesson([step]))).steps).toEqual([step])
  })
  it('leaves a lesson without slides as it was', () => {
    const text = 'Lesson: T\r\n> Open\r\njn 3:16\r\n> Note\r\nmap: Palestine\r\n'
    expect(formatLesson(parseLesson(text))).toBe(text)
  })
})

describe('normalizeSlide', () => {
  it('shows everything when the layout is unknown or does not suit the picture', () => {
    expect(normalizeSlide({ layout: 'free', picture: PIC }).layout).toBe('right')
    expect(normalizeSlide({ layout: 'words', picture: PIC }).layout).toBe('right')
    expect(normalizeSlide({ layout: 'left', picture: null }).layout).toBe('words')
  })
  it('refuses picture names that are not the store’s', () => {
    for (const bad of ['../user.db', `${'ab'.repeat(32)}.exe`, `x/${PIC}`, `${PIC}\n`, 5]) expect(isPictureName(bad)).toBe(false)
    expect(normalizeSlide({ picture: '../user.db' }).picture).toBeNull()
  })
  it('drops a slide with nothing on it from a kept lesson', () => {
    const kept = normalizeKeptLesson({ lesson: { title: 'T', steps: [{ kind: 'slide' }, slide()] } })
    expect(kept?.lesson.steps).toEqual([slide()])
  })
})

describe('nextPlace', () => {
  const steps = [verse, slide({ reveal: true }), slide()]
  const walk = (dir: 1 | -1, at: { step: number; out: number } | null) => {
    const seen: string[] = []
    for (let p = nextPlace(steps, at, dir); p; p = nextPlace(steps, p, dir)) seen.push(`${p.step}/${p.out}`)
    return seen
  }
  it('goes through the points, then on', () => expect(walk(1, null)).toEqual(['0/0', '1/0', '1/1', '1/2', '2/0']))
  it('goes back the same way, with every point out at first', () => expect(walk(-1, { step: 2, out: 0 })).toEqual(['1/2', '1/1', '1/0', '0/0']))
  it('stays before the first step', () => expect(nextPlace(steps, null, -1)).toBeNull())
  it('copes with points taken away since', () => expect(nextPlace(steps, { step: 1, out: 9 }, 1)).toEqual({ step: 2, out: 0 }))
})

it('says what the display draws', () => {
  expect(toDisplaySlide(slide({ reveal: true }), 1)).toMatchObject({ points: ['One', 'Two'], out: 1 })
  expect(toDisplaySlide(slide(), 0).out).toBe(2)
  expect(toDisplaySlide(slide({ layout: 'picture', picture: PIC }), 0)).toMatchObject({ heading: '', points: [] })
  expect(slideLabel(slide({ heading: '' }))).toBe('One')
  expect(picturesIn([slide({ picture: PIC }), slide({ picture: PIC }), verse])).toEqual([PIC])
})

it('is named on the presenting bar, though the class does not see the name of a picture', () => {
  const page = toDisplaySlide({ ...emptySlide(), heading: 'Mercy – 2', layout: 'picture', picture: `${'ab'.repeat(32)}.png` }, 0)
  expect(page.heading).toBe('')
  expect(shownLabel({ ...NOTHING_SHOWN, slide: page }, false)).toBe('Slide: Mercy – 2')
})
