import { describe, expect, it } from 'vitest'
import { classTime, isClassEnd } from '../../src/shared/classClock'

const now = (h: number, m: number, s = 0) => new Date(2026, 11, 27, h, m, s)

describe('the time left in class', () => {
  it('rounds the minutes up, and stands out for the last five', () => {
    expect(classTime('10:45', now(10, 22))).toEqual({ text: '23 minutes left', soon: false })
    expect(classTime('10:45', now(10, 22, 30))).toEqual({ text: '23 minutes left', soon: false })
    expect(classTime('10:45', now(10, 39))).toEqual({ text: '6 minutes left', soon: false })
    expect(classTime('10:45', now(10, 40))).toEqual({ text: '5 minutes left', soon: true })
    expect(classTime('10:45', now(10, 44, 59))).toEqual({ text: '1 minute left', soon: true })
  })

  it('says when class is over, and by how much', () => {
    expect(classTime('10:45', now(10, 45))).toEqual({ text: 'Class is over', soon: true })
    expect(classTime('10:45', now(10, 45, 59)).text).toBe('Class is over')
    expect(classTime('10:45', now(10, 46)).text).toBe('1 minute over')
    expect(classTime('10:45', now(11, 45, 59)).text).toBe('60 minutes over')
  })

  it('shows only the end time more than three hours before it or an hour after', () => {
    expect(classTime('10:45', now(7, 45)).text).toBe('180 minutes left')
    for (const t of [now(7, 44), now(11, 46), now(20, 0)]) expect(classTime('10:45', t)).toEqual({ text: expect.stringMatching(/^Class ends 10:45/), soon: false })
  })

  it('works over midnight', () => {
    expect(classTime('00:15', now(23, 50)).text).toBe('25 minutes left')
    expect(classTime('23:50', now(0, 5)).text).toBe('15 minutes over')
  })

  it('takes only a real time', () => {
    for (const good of ['00:00', '10:45', '23:59']) expect(isClassEnd(good)).toBe(true)
    for (const bad of ['', '24:00', '9:30', '10:60', '10:45:00', null, 1045]) expect(isClassEnd(bad)).toBe(false)
  })
})
