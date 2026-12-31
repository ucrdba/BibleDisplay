// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import type { KeptLesson } from '../../src/shared/lesson'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import type { DisplayState, RefGroup } from '../../src/shared/types'
import { FAKE_AUDIO_STATE, fakeGroups } from '../helpers/fakeControlApi'
import { EXODUS } from '../helpers/fakeMaps'
import { settle } from '../helpers/renderHook'
import { fakeAudios } from '../helpers/fakeAudio'
import { all, button, click, closeStudyWindow, find, openStudyWindow, press, show, type, VERSE_BOX } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'idle', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
vi.mock('../../src/renderer/src/control/audioElement', async () => {
  const { FakeAudio } = await import('../helpers/fakeAudio')
  return { createAudioElement: () => new FakeAudio() }
})
beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 27, 10, 22) }))
afterEach(() => {
  closeStudyWindow()
  vi.useRealTimers()
})

const LESSON: KeptLesson = {
  lesson: {
    title: 'The Exodus',
    opening: 'Pray first.',
    steps: [
      { kind: 'passage', text: 'ps 23:1-2', note: 'Read slowly.\nAsk who the shepherd is.' },
      { kind: 'map', name: EXODUS.title, view: null, note: 'Trace the route.' },
      { kind: 'passage', text: 'ps 999', note: '' },
      { kind: 'passage', text: 'jn 3:16', note: '' },
    ],
  },
  path: null,
  dirty: false,
}
type Api = Awaited<ReturnType<typeof openStudyWindow>>
const sent = (api: Api) => (api.present.mock.lastCall![0] as DisplayState).groups.map(g => g.label)
const teacher = () => find('.teacher')
const part = (name: string) => find(`.teacher section[aria-label="${name}"]`)
const inTeacher = (label: string) => (all('.teacher button') as HTMLButtonElement[]).find(b => b.textContent?.trim() === label || b.title === label)

async function teach(overrides: Partial<ControlApi> = {}) {
  const api = await openStudyWindow({
    getLesson: vi.fn(async () => LESSON),
    getMapCatalog: vi.fn(async () => [EXODUS]),
    getStudyPrefs: vi.fn(async () => DEFAULT_STUDY_PREFS),
    ...overrides,
  })
  await click(button('Present ▶'))
  await click(button('Teacher view'))
  return api
}

describe('opening and closing the teacher view', () => {
  it('can be opened only while presenting, with the button or T, but not by typing', async () => {
    await openStudyWindow()
    ;(document.activeElement as HTMLElement).blur()
    await press('t')
    expect(teacher()).toBeNull()
    expect(button('Teacher view')).toBeUndefined()
    await click(button('Present ▶'))
    find(VERSE_BOX)!.focus()
    await press('t', {}, find(VERSE_BOX)!)
    expect(teacher()).toBeNull()
    find(VERSE_BOX)!.blur()
    await press('t')
    expect(teacher()).not.toBeNull()
    // The window behind cannot be used, but it is still there.
    expect(find('.control')!.hasAttribute('inert')).toBe(true)
    await click(button('Back to study window'))
    expect(teacher()).toBeNull()
    expect(find('.control')!.hasAttribute('inert')).toBe(false)
  })

  it('goes back with Esc, which clears nothing and is not the first of two', async () => {
    const api = await openStudyWindow()
    await show('jn 3:16')
    await click(button('Present ▶'))
    await click(button('Teacher view'))
    const times = api.present.mock.calls.length
    await press('Escape')
    expect(teacher()).toBeNull()
    // Still held down.
    await press('Escape', { repeat: true })
    expect(find<HTMLInputElement>(VERSE_BOX)!.value).toBe('jn 3:16')
    expect(api.present.mock.calls.length).toBe(times)
    expect(sent(api)).toEqual(['John 3:16'])
    await press('Escape')
    expect(find<HTMLInputElement>(VERSE_BOX)!.value).toBe('')
    expect(document.activeElement).not.toBe(find(VERSE_BOX))
    await press('Escape')
    expect(document.activeElement).toBe(find(VERSE_BOX))
  })

  it('goes to the verse box with /, and the class sees no change', async () => {
    const api = await openStudyWindow()
    await show('jn 3:16')
    await click(button('Present ▶'))
    await click(button('Teacher view'))
    const times = api.present.mock.calls.length
    await press('/')
    expect(teacher()).toBeNull()
    const box = find<HTMLInputElement>(VERSE_BOX)!
    expect(document.activeElement).toBe(box)
    expect([box.value, box.selectionStart, box.selectionEnd]).toEqual(['jn 3:16', 0, 7])
    expect(api.present.mock.calls.length).toBe(times)
  })

  it('closes when the display closes, and does not come back with the next one', async () => {
    let ended = () => {}
    await teach({ onPresentingEnded: vi.fn((cb: () => void) => ((ended = cb), () => {})) })
    expect(teacher()).not.toBeNull()
    await settle(() => ended())
    expect(teacher()).toBeNull()
    await click(button('Present ▶'))
    expect(teacher()).toBeNull()
  })

  it('gives way to Help and to Search', async () => {
    await teach()
    await press('F1')
    expect(teacher()).toBeNull()
    expect(find('.help, [aria-label="Help"]')).not.toBeNull()
    await press('Escape')
    expect(teacher()).toBeNull()
    await press('t')
    await press('f', { ctrlKey: true })
    expect(teacher()).toBeNull()
  })
})

describe('teaching from it', () => {
  it('shows the note, the step and the next one, and N, P and the buttons step the lesson', async () => {
    const api = await teach()
    expect(find('.teacher__step')!.textContent).toBe('4 steps · The Exodus')
    expect(part('My note')!.textContent).toContain('Pray first.')
    expect(part('Next')!.textContent).toContain('Psalms 23:1-2')
    await press('n')
    expect(sent(api)).toEqual(['Psalms 23:1-2'])
    expect(find('.teacher__step')!.textContent).toBe('Step 1 of 4 · The Exodus')
    expect(find('.teacher__words p')!.textContent).toBe('Read slowly.\nAsk who the shepherd is.')
    expect(part('The class sees')!.textContent).toContain('Psalms 23:1-2')
    // The next one is a map.
    expect(part('Next')!.querySelector('img')!.alt).toBe(EXODUS.title)
    await click(inTeacher('Next ›'))
    expect((api.present.mock.lastCall![0] as DisplayState).map!.id).toBe(EXODUS.id)
    // The one after it does not exist: known before getting there.
    expect(part('Next')!.querySelector('.warn')).not.toBeNull()
    await press('n')
    expect(part('My note')!.querySelector('.warn')).not.toBeNull()
    await press('PageDown')
    expect(sent(api)).toEqual(['John 3:16'])
    expect(part('My note')!.textContent).toContain('No note for this step')
    expect(part('Next')!.textContent).toBe('Last step')
    expect(inTeacher('Next ›')!.disabled).toBe(true)
    await press('p')
    await press('p')
    expect(find('.teacher__step')!.textContent).toBe('Step 2 of 4 · The Exodus')
  })

  it('never shows the verses of another step as the next', async () => {
    const waiting: { text: string; done(): void }[] = []
    const lesson = { ...LESSON.lesson, steps: ['ps 1:1', 'ps 2:1', 'ps 3:1'].map(text => ({ kind: 'passage' as const, text, note: '' })) }
    await teach({
      getLesson: vi.fn(async () => ({ ...LESSON, lesson })),
      loadGroups: vi.fn((refs: RefGroup[]) => new Promise(done => waiting.push({ text: refs[0].label, done: () => done(fakeGroups(refs)) }))) as ControlApi['loadGroups'],
    })
    const finish = (label: string) => settle(() => waiting.filter(w => w.text === label).forEach(w => w.done()))
    await finish('Psalms 1:1')
    expect(find('.teacher__verses')!.textContent).not.toBe('')
    await press('n')
    expect(part('Next')!.textContent).toContain('Psalms 2:1')
    expect(find('.teacher__verses')!.textContent).toBe('')
    await press('n')
    expect(part('Next')!.textContent).toContain('Psalms 3:1')
    await finish('Psalms 2:1')
    expect(find('.teacher__verses')!.textContent).toBe('')
    await finish('Psalms 3:1')
    expect(find('.teacher__verses')!.textContent).not.toBe('')
  })

  it('scrolls the display with the arrows, blanks it, and does not send', async () => {
    const api = await teach()
    await press('n')
    api.scroll.mockClear()
    await press('ArrowDown')
    expect(api.scroll).toHaveBeenLastCalledWith({ kind: 'lineDown' })
    await click(inTeacher('Scroll the display down'))
    expect(api.scroll).toHaveBeenLastCalledWith({ kind: 'pageDown' })
    await press('b')
    expect((api.present.mock.lastCall![0] as DisplayState).blank).toBe(true)
    expect(find('.teacher__shown')!.textContent).toContain('blank')
    await press('b')
    const times = api.present.mock.calls.length
    await press('Enter', { ctrlKey: true })
    expect(api.present.mock.calls.length).toBe(times)
  })

  it('keeps its place in the lesson when something else is on the display', async () => {
    const api = await teach()
    await press('n')
    await press('/')
    await show('rom 8:28')
    expect(sent(api)).toEqual(['Romans 8:28'])
    await click(button('Teacher view'))
    expect(find('.teacher__shown')!.textContent).toBe('Romans 8:28')
    expect(find('.teacher__step')!.textContent).toContain('Step 1 of 4')
    expect(part('Next')!.querySelector('img')).not.toBeNull()
  })

  it('without a lesson shows only the display and the clock', async () => {
    await teach({ getLesson: vi.fn(async () => null) })
    expect(part('The class sees')).not.toBeNull()
    expect(part('My note')).toBeNull()
    expect(part('Next')).toBeNull()
    expect(inTeacher('Next ›')).toBeUndefined()
    expect(find('.class-clock__time')!.textContent).toMatch(/^10:22/)
  })

  it('remembers the size of the note', async () => {
    const api = await teach()
    await click(inTeacher('Bigger note'))
    expect(find('.teacher__words')!.style.fontSize).toBe('32px')
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ teacherNoteSize: 32 }))
  })
})

describe('the clock', () => {
  it('is set by a click, kept with Enter, left with Esc, and cleared', async () => {
    const api = await teach()
    const times = api.present.mock.calls.length
    const left = () => find('.class-clock__left')!
    expect(left().textContent).toBe('Set when class ends')
    await click(left())
    await type('.class-clock input', '10:45')
    await press('Enter', {}, find('.class-clock input')!)
    expect(left().textContent).toBe('23 minutes left')
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ classEnds: '10:45' }))
    await click(left())
    await type('.class-clock input', '11:00')
    await press('Escape', {}, find('.class-clock input')!)
    expect(teacher()).not.toBeNull()
    expect(left().textContent).toBe('23 minutes left')
    // A click elsewhere keeps it.
    await click(left())
    await type('.class-clock input', '10:25')
    await settle(() => inTeacher('Blank')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })))
    expect(left().textContent).toBe('3 minutes left')
    expect(left().className).toContain('is-soon')
    await click(left())
    await click(inTeacher('Clear'))
    expect(left().textContent).toBe('Set when class ends')
    expect(api.present.mock.calls.length).toBe(times)
  })
})

describe('working with the verses the class sees', () => {
  const inPicture = (verse: string) => find(`.teacher__picture [data-verse-key="${verse}"] [data-offset]`)!
  const textOf = (verse: string) => document.createTreeWalker(inPicture(verse), NodeFilter.SHOW_TEXT).nextNode()!
  const mouse = (el: Element, kind: string, init: MouseEventInit = {}) =>
    settle(() => el.dispatchEvent(new MouseEvent(kind, { bubbles: true, cancelable: true, clientX: 5, clientY: 5, ...init })))
  const under = (verse: string) => {
    const node = textOf(verse)
    Object.assign(document, { caretPositionFromPoint: () => ({ offsetNode: node, offset: 1 }) })
    Range.prototype.getClientRects = () => [new DOMRect(0, 0, 10, 10)] as unknown as DOMRectList
  }
  const clickOn = async (verse: string) => {
    window.getSelection()!.removeAllRanges()
    under(verse)
    await mouse(inPicture(verse), 'mouseup')
  }
  const drag = async (verse: string) => {
    const node = textOf(verse)
    Range.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 10, 10)
    window.getSelection()!.setBaseAndExtent(node, 0, node, 3)
    await mouse(inPicture(verse), 'mouseup')
  }
  const menu = async (verse: string) => {
    window.getSelection()!.removeAllRanges()
    under(verse)
    await mouse(inPicture(verse), 'contextmenu')
    return (all('.teacher [role="menuitem"]') as HTMLButtonElement[]).map(b => b.textContent!)
  }
  const choose = (label: string) => click((all('.teacher [role="menuitem"]') as HTMLButtonElement[]).find(b => b.textContent === label))
  const toolbar = () => find('.teacher .hl-toolbar')
  const JOHN = { getLesson: vi.fn(async () => null) }
  const teachJohn = async (overrides: Partial<ControlApi> = {}) => {
    const api = await openStudyWindow({ ...JOHN, ...overrides })
    await show('jn 3:16')
    await click(button('Present ▶'))
    await click(button('Teacher view'))
    api.present.mockClear()
    return api
  }
  const audio = (timed: (bookId: number) => boolean): Partial<ControlApi> => ({
    getAudioState: async () => ({ ...FAKE_AUDIO_STATE, librivox: { ...FAKE_AUDIO_STATE.librivox, count: 1189, ready: true } }),
    getChapterAudio: vi.fn(async c => ({
      source: 'librivox' as const, filling: false, voice: 'LibriVox', fixKey: 'x', fixedVerses: [],
      verseStarts: timed(c.bookId) ? Array.from({ length: 40 }, (_, i) => i * 10) : null,
      parts: [{ url: `bible-audio://${c.bookId}-${c.chapter}.mp3`, start: 0, end: 400 }],
    })),
  })

  it('colors, bolds and underlines words, and Esc lets go of them before it goes back', async () => {
    const api = await teachJohn()
    await drag('43.3.16')
    expect(toolbar()).not.toBeNull()
    // Only one toolbar: not another in the study window behind.
    expect(all('.hl-toolbar')).toHaveLength(1)
    const words = [{ bookId: 43, chapter: 3, verse: 16, start: 0, end: 3 }]
    await press('b', { ctrlKey: true })
    expect(api.toggleWordMark).toHaveBeenLastCalledWith(words, 'bold')
    expect(toolbar()).not.toBeNull()
    await click(toolbar()!.querySelector<HTMLElement>('.swatch'))
    expect(api.addHighlights).toHaveBeenLastCalledWith(words, expect.any(String))
    expect(toolbar()).toBeNull()
    expect(sent(api)).toEqual(['John 3:16'])
    await drag('43.3.16')
    await press('Escape')
    expect(toolbar()).toBeNull()
    expect(teacher()).not.toBeNull()
    await press('Escape')
    expect(teacher()).toBeNull()
    expect(find<HTMLInputElement>(VERSE_BOX)!.value).toBe('jn 3:16')
  })

  it('shows the entry of a clicked word in place of the note until the note or the next step is asked for', async () => {
    const api = await teach()
    await press('n')
    const times = api.present.mock.calls.length
    await clickOn('19.23.1')
    expect(part("Strong's")!.textContent).toContain('G2316')
    expect(part('My note')!.hidden).toBe(true)
    expect(api.present.mock.calls.length).toBe(times)
    await click(inTeacher('Show my note'))
    expect(part("Strong's")).toBeNull()
    expect(part('My note')!.hidden).toBe(false)
    await clickOn('19.23.1')
    await press('n')
    expect(part("Strong's")).toBeNull()
  })

  it('has the entry beside the picture when there is no lesson', async () => {
    await teachJohn()
    await clickOn('43.3.16')
    expect(part("Strong's")!.textContent).toContain('about G2316')
    await click(inTeacher('Close'))
    expect(part("Strong's")).toBeNull()
  })

  it('offers what can be done with a verse, and nothing that would change what the class sees', async () => {
    const api = await teachJohn()
    const items = await menu('43.3.16')
    expect(items).toEqual(expect.arrayContaining(['Copy', 'Copy verses', 'Add note…', 'Add to memory verses']))
    for (const label of ['Clear', 'Print…', 'Add to lesson', 'Save verse list…']) expect(items).not.toContain(label)
    await press('Escape')
    expect(all('.teacher [role="menuitem"]')).toHaveLength(0)
    expect(teacher()).not.toBeNull()
    await menu('43.3.16')
    await choose('Add to memory verses')
    expect(api.setMemory).toHaveBeenCalled()
    expect(teacher()).not.toBeNull()
    expect(find('.teacher [role="status"]')!.textContent).not.toBe('')
    await menu('43.3.16')
    await choose('Add note…')
    expect(teacher()).toBeNull()
    expect(find('section[aria-label="Notes"] textarea')).not.toBeNull()
    expect(api.present).not.toHaveBeenCalled()
  })

  it('has the audio bar, and plays from a verse', async () => {
    const api = await teachJohn(audio(() => true))
    expect(find('.teacher .audio-bar')).not.toBeNull()
    expect(await menu('43.3.16')).toContain('Play from verse 16')
    await choose('Play from verse 16')
    expect(fakeAudios.at(-1)!.src).toContain('43-3')
    expect(fakeAudios.at(-1)!.currentTime).toBeCloseTo(149.85)
    expect(fakeAudios.at(-1)!.paused).toBe(false)
    expect(api.present).not.toHaveBeenCalled()
  })

  it('opens the chapter first when another one is being read, and offers it only with verse times', async () => {
    const api = await teachJohn(audio(b => b !== 45))
    await press('Escape')
    await click(find('.reading-pane button[title="Next chapter"]'))
    await press('t')
    expect(await menu('43.3.16')).toContain('Play from verse 16')
    await choose('Play from verse 16')
    expect(fakeAudios.at(-1)!.src).toContain('43-3')
    expect(fakeAudios.at(-1)!.currentTime).toBeCloseTo(149.85)
    expect(fakeAudios.at(-1)!.paused).toBe(false)
    expect(api.present).not.toHaveBeenCalled()
    await press('/')
    await show('rom 8:28')
    await click(find('.reading-pane button[title="Next chapter"]'))
    await click(button('Teacher view'))
    expect((await menu('45.8.28')).join()).not.toContain('Play')
  })

  it('plays a verse the class sees that is not among the selected ones, in the chapter already in the bar', async () => {
    const api = await teachJohn(audio(() => true))
    await press('Escape')
    await click(find('.present-bar__follow input'))
    await click(button('Selected verses'))
    await show('jn 3:1-2')
    api.present.mockClear()
    await click(button('Teacher view'))
    await menu('43.3.16')
    await choose('Play from verse 16')
    expect(fakeAudios.at(-1)!.currentTime).toBeCloseTo(149.85)
    expect(fakeAudios.at(-1)!.paused).toBe(false)
    expect(api.present).not.toHaveBeenCalled()
  })
})
