// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import { readingDates, type ReadingPlan } from '../../src/shared/readingPlan'
import { settle } from '../helpers/renderHook'
import { all, button, click, closeStudyWindow, find, openStudyWindow, press, title } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date(2027, 0, 5, 9)) // Tuesday
})
afterEach(() => {
  closeStudyWindow()
  vi.useRealTimers()
})

/** John 1 to 8 a day from January 1; Sundays free, so not on January 3. */
const PLAN: ReadingPlan = {
  order: 'straight',
  start: '2027-01-01',
  freeDay: 0,
  days: readingDates('2027-01-01', 0, 8).map((date, i) => ({ date, passages: [{ bookId: 43, from: (i % 4) + 1, to: (i % 4) + 1 }], read: false })),
}
const open = async (more: Partial<ControlApi> = {}, plan: ReadingPlan | null = PLAN) => {
  const api = await openStudyWindow({ getPlan: async () => plan, ...more })
  if (!button('Plan')) await click(find('section[aria-label="My Work"] .section__head button'))
  await click(button('Plan'))
  await settle()
  return api
}
type Api = Awaited<ReturnType<typeof open>>
const kept = (api: Api) => api.setPlan.mock.calls.at(-1)![0]
const today = () => find('.plan-today')!.textContent!
const day = (date: string) => find(`.plan-day[data-date="${date}"]`)!
const box = (date: string) => day(date).querySelector('input')!
const set = (selector: string, value: string) =>
  settle(() => {
    const el = find<HTMLInputElement | HTMLSelectElement>(selector)!
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
  })

describe('starting a plan', () => {
  it('suggests the next January 1, says what it gives, and starts it', async () => {
    const api = await open({}, null)
    expect(find<HTMLInputElement>('.plan-choices input[type="date"]')!.value).toBe('2028-01-01')
    await set('.plan-choices input[type="date"]', '2027-01-04')
    await settle()
    expect(find('.plan [role="status"]')!.textContent).toBe('60 readings, January 4, 2027 to March 4, 2027. About 11 minutes a day.')
    await click(button('Start plan'))
    expect(kept(api)).toMatchObject({ order: 'together', start: '2027-01-04', freeDay: null })
    expect(today()).toContain('Today, Tuesday, January 5')
    expect(today()).toContain('Psalms 2')
  })
  it('begins at a verse that is typed, only from Genesis to Revelation, and says when the place is not there', async () => {
    const api = await open({}, null)
    const place = () => find<HTMLInputElement>('.plan-choices input[type="text"]')!
    expect(place().disabled).toBe(true)
    await set('.plan-choices select', 'straight')
    expect(place().disabled).toBe(false)
    await set('.plan-choices input[type="text"]', 'ex 12:14')
    await settle()
    expect(find('.plan [role="status"]')!.textContent).toContain('60 readings from Exodus 12:14, January 1, 2028')
    await set('.plan-choices input[type="text"]', 'ex 99')
    expect(find('.plan [role="alert"]')!.textContent).toContain('Exodus')
    expect(button('Start plan')!.hasAttribute('disabled')).toBe(true)
    await set('.plan-choices input[type="text"]', 'ex 12')
    await settle()
    await click(button('Start plan'))
    expect(kept(api)).toMatchObject({ order: 'straight', begin: { bookId: 2, chapter: 12, verse: 1 } })
  })
  it('does not say the whole Bible was read when it began later', async () => {
    const days = PLAN.days.map(d => ({ ...d, read: true }))
    await open({}, { ...PLAN, days, begin: { bookId: 2, chapter: 12, verse: 14 } })
    expect(today()).toContain('You have read from Exodus 12:14 to the end of the Bible.')
  })
  it('asks for a date when there is none, and offers to try again when it fails', async () => {
    let works = false
    const { fakePlan } = await import('../helpers/fakeControlApi')
    await open({ makePlan: async c => (works ? fakePlan(c) : Promise.reject(new Error('no'))) }, null)
    expect(find('.plan [role="alert"]')!.textContent).toContain("Couldn't make the plan.")
    works = true
    await click(button('Retry'))
    await settle()
    expect(button('Start plan')!.hasAttribute('disabled')).toBe(false)
    await set('.plan-choices input[type="date"]', '')
    expect(button('Start plan')!.hasAttribute('disabled')).toBe(true)
  })
  it('asks before a new plan clears the ticks, and Cancel keeps the old one', async () => {
    const api = await open()
    await click(box('2027-01-01'))
    await click(button('New plan…'))
    expect(find('.confirm-row')!.textContent).toContain('Start a new plan? Your 1 tick will be cleared.')
    await click(button('New plan'))
    expect(button('Start plan')).toBeTruthy()
    await click(button('Cancel'))
    expect(box('2027-01-01').checked).toBe(true)
    expect(api.setPlan).toHaveBeenCalledTimes(1)
  })
})

describe('following a plan', () => {
  it('shows today, ticks it and keeps the tick', async () => {
    const api = await open()
    expect(today()).toContain('John 4')
    await click(find('.plan-today input'))
    expect(kept(api).days.filter(d => d.read).map(d => d.date)).toEqual(['2027-01-05'])
    expect(box('2027-01-05').checked).toBe(true)
    expect(find('.plan')!.textContent).toContain('1 of 8 read')
  })
  it('says how far behind, moves the unread days, and takes that back', async () => {
    const api = await open()
    expect(find('.plan-behind')!.textContent).toContain('3 days behind')
    await click(button('Move the unread days to start today'))
    expect(find('.plan-behind')).toBeNull()
    expect(today()).toContain('John 1')
    expect(find('.plan')!.textContent).toContain('The plan now ends on January 13, 2027.')
    await click(button('Undo'))
    expect(kept(api)).toEqual(PLAN)
    expect(button('Undo')).toBeUndefined()
  })
  it('knows a free day, the time before the start, and the end', async () => {
    vi.setSystemTime(new Date(2027, 0, 3, 9))
    await open()
    expect(today()).toContain('Free day. Next, on Monday, January 4: John 3')
    closeStudyWindow()
    vi.setSystemTime(new Date(2026, 11, 30, 9))
    await open()
    expect(today()).toContain('The plan begins on Friday, January 1.')
    closeStudyWindow()
    await open({}, { ...PLAN, days: PLAN.days.map(d => ({ ...d, read: true })) })
    expect(today()).toContain('You have read the whole Bible.')
  })
  it('goes on to the next day at midnight', async () => {
    await open()
    vi.setSystemTime(new Date(2027, 0, 6, 0, 0, 1))
    await settle(() => vi.advanceTimersByTime(31_000))
    expect(today()).toContain('Wednesday, January 6')
    expect(day('2027-01-06').className).toContain('is-today')
  })
  it('opens a passage for the user alone: not on the display, not in Recent, not ticked', async () => {
    const api = await open()
    await click(button('Present ▶') ?? button('Present'))
    api.present.mockClear()
    api.addRecent?.mockClear()
    await click([...day('2027-01-02').querySelectorAll('button')][0])
    await settle()
    expect(title()).toBe('John 2')
    expect(api.present).not.toHaveBeenCalled()
    if (api.addRecent) expect(api.addRecent).not.toHaveBeenCalled()
    expect(api.setPlan).not.toHaveBeenCalled()
  })
  it('says when a tick could not be saved, and keeps it on the screen', async () => {
    const setPlan = vi.fn(async () => {})
    setPlan.mockRejectedValueOnce(new Error('full'))
    await open({ setPlan })
    await click(box('2027-01-01'))
    expect(find('.plan [role="alert"]')!.textContent).toBe("Couldn't save your plan.")
    expect(box('2027-01-01').checked).toBe(true)
    await click(box('2027-01-02'))
    expect(find('.plan [role="alert"]')).toBeNull()
  })
})

describe('editing a plan', () => {
  const dates = (p: ReadingPlan) => p.days.map(d => `${d.date.slice(5)}${d.read ? ' read' : ''}`)
  const said = () => find('.plan-choices [role="status"]')!.textContent
  it('gives the unread readings new dates with another free day, keeps the ticks, and can be undone', async () => {
    const api = await open()
    await click(box('2027-01-01'))
    const before = kept(api)
    await click(button('Edit plan…'))
    expect(find<HTMLInputElement>('.plan-choices input')!.value).toBe('2027-01-05')
    expect(find<HTMLSelectElement>('.plan-choices select')!.value).toBe('0')
    await set('.plan-choices input', '2027-01-07')
    await set('.plan-choices select', '5') // Fridays: January 8 and 15
    expect(said()).toBe('Your ticks are kept. 7 readings left, the last on January 14, 2027.')
    await click(button('Save changes'))
    expect(kept(api).freeDay).toBe(5)
    expect(dates(kept(api))).toEqual(['01-01 read', '01-07', '01-09', '01-10', '01-11', '01-12', '01-13', '01-14'])
    expect(kept(api).days.map(d => d.passages)).toEqual(PLAN.days.map(d => d.passages))
    await click(button('Undo'))
    expect(kept(api)).toEqual(before)
  })
  it('changes nothing on Cancel, and does not go back before today', async () => {
    const api = await open()
    await click(button('Edit plan…'))
    await set('.plan-choices input', '2027-01-04')
    expect(find('.plan-choices [role="alert"]')!.textContent).toBe('Choose today or a later day.')
    expect(button('Save changes')!.hasAttribute('disabled')).toBe(true)
    await set('.plan-choices input', '')
    expect(button('Save changes')!.hasAttribute('disabled')).toBe(true)
    // Past the last date a plan can hold.
    await set('.plan-choices input', '2199-12-30')
    expect(button('Save changes')!.hasAttribute('disabled')).toBe(true)
    await click(button('Cancel'))
    expect(api.setPlan).not.toHaveBeenCalled()
    expect(find('.plan-today')).not.toBeNull()
  })
  it('starts from the next reading when nothing is due yet, and is off once all is read', async () => {
    await open({}, { ...PLAN, days: PLAN.days.map((d, i) => ({ ...d, read: i < 6 })) })
    await click(button('Edit plan…'))
    expect(find<HTMLInputElement>('.plan-choices input')!.value).toBe('2027-01-08')
    closeStudyWindow()
    await open({}, { ...PLAN, days: PLAN.days.map(d => ({ ...d, read: true })) })
    expect(button('Edit plan…')!.hasAttribute('disabled')).toBe(true)
  })
})

describe('printing', () => {
  it('saves the plan with its choices, and Esc closes the window without clearing anything', async () => {
    const exportPlan = vi.fn(async () => ({ kind: 'saved' as const, fileName: 'Our church.docx', openError: null }))
    const api = await open({ exportPlan })
    await click(button('Print plan…'))
    await set('.plan-print input[type="text"]', 'Our church')
    await click(all('.plan-print label').find(l => l.textContent!.startsWith('Day numbers'))!.querySelector('input'))
    await click(all('.plan-print label').find(l => l.textContent!.startsWith('Word'))!.querySelector('input'))
    await click(button('Save…'))
    expect((exportPlan.mock.calls as unknown[][])[0][0]).toEqual({ plan: PLAN, title: 'Our church', numbers: true, format: 'docx', open: true })
    expect(find('.plan-print [role="status"]')!.textContent).toBe('Saved: Our church.docx')
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ planTitle: 'Our church' }))
    await press('Escape')
    expect(find('.plan-print')).toBeNull()
  })
  it('prints a chosen plan without starting it', async () => {
    const api = await open({}, null)
    await click(button('Print plan…'))
    await click(button('Save…'))
    expect(api.exportPlan.mock.calls[0][0].plan.days).toHaveLength(60)
    expect(api.setPlan).not.toHaveBeenCalled()
  })
})
