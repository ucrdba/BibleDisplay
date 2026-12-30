// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LessonStep } from '../../src/shared/lesson'
import type { Presentation } from '../../src/shared/types'
import { inOrder, useSlidesFromFile } from '../../src/renderer/src/control/useSlidesFromFile'
import { jpegRotation, keptSize } from '../../src/renderer/src/control/slidePictures'
import { renderHook, settle } from '../helpers/renderHook'

vi.mock('../../src/renderer/src/control/slidePictures', async original => ({
  ...(await original<object>()),
  preparePicture: vi.fn(async (b: Uint8Array) => {
    if (b[0] === 0) throw new Error('not a picture')
    return b
  }),
}))

const file = (name: string, first = 1) => {
  const f = new File([new Uint8Array([first])], name)
  // jsdom's File has no arrayBuffer.
  return Object.assign(f, { arrayBuffer: async () => new Uint8Array([first]).buffer })
}
const addAll = vi.fn((_: LessonStep[]) => {})
const addPicture = vi.fn(async (_: Uint8Array): Promise<string | null> => `${'ab'.repeat(32)}.png`)
const pdf = { count: 3, page: vi.fn(async (n: number) => new Uint8Array([n])), close: vi.fn() }
const openPresentation = vi.fn(async (_: Uint8Array, _name: string): Promise<Presentation> => ({ kind: 'error', message: 'No PowerPoint' }))
const names = () => addAll.mock.calls[0]?.[0].map(s => s.kind === 'slide' && s.heading)
const start = (room = 500, openPdf = vi.fn(async (_: Uint8Array) => pdf)) => renderHook(() => useSlidesFromFile({ addPicture, room: () => room, addAll, openPresentation, openPdf }))
beforeEach(() => vi.clearAllMocks())

describe('useSlidesFromFile', () => {
  it('makes a slide of every page of a PDF, all added together', async () => {
    const h = start()
    await settle(() => void h.current.add([file('Gimel.pdf')]))
    expect(addAll).toHaveBeenCalledTimes(1)
    expect(names()).toEqual(['Gimel – 1', 'Gimel – 2', 'Gimel – 3'])
    expect(addAll.mock.calls[0][0][0]).toMatchObject({ kind: 'slide', layout: 'picture' })
    expect(pdf.close).toHaveBeenCalled()
    expect(h.current.progress).toBeNull()
  })
  it('takes pictures in the order of their numbers', async () => {
    expect(inOrder([file('Slide10.png'), file('Slide2.png'), file('Slide1.png')]).map(f => f.name)).toEqual(['Slide1.png', 'Slide2.png', 'Slide10.png'])
  })
  it('adds nothing when one picture cannot be read', async () => {
    const h = start()
    await settle(() => void h.current.add([file('a.png'), file('b.png', 0)]))
    expect(addAll).not.toHaveBeenCalled()
    expect(h.current.error).toBe('"b.png" could not be read as a picture. Nothing was added.')
  })
  it('adds nothing when they do not all fit', async () => {
    const h = start(2)
    await settle(() => void h.current.add([file('Gimel.pdf')]))
    expect(addAll).not.toHaveBeenCalled()
    expect(h.current.error).toContain('only 2 more will fit')
  })
  it('adds nothing when it is canceled', async () => {
    let go = () => {}
    pdf.page.mockImplementationOnce(() => new Promise(r => (go = () => r(new Uint8Array([1])))))
    const h = start()
    await settle(() => void h.current.add([file('Gimel.pdf')]))
    expect(h.current.progress).toBe('Adding page 1 of 3…')
    await settle(() => h.current.cancel())
    await settle(() => go())
    expect(addAll).not.toHaveBeenCalled()
    expect(h.current.progress).toBeNull()
  })
  it('says why a PDF cannot be opened', async () => {
    const h = start(500, vi.fn(async (_: Uint8Array) => Promise.reject(Object.assign(new Error('This PDF has a password. Save a copy without one, then try again.'), { name: 'PdfProblem' }))))
    await settle(() => void h.current.add([file('Locked.pdf')]))
    expect(h.current.error).toMatch(/password/)
  })
  it('brings in a PowerPoint file with its slide numbers and notes', async () => {
    openPresentation.mockResolvedValueOnce({ kind: 'ok', pdf: new Uint8Array([7]), slides: [{ number: 1, note: 'Wait' }, { number: 3, note: '' }, { number: 4, note: 'Pray' }] })
    const openPdf = vi.fn(async (_: Uint8Array) => pdf)
    const h = start(500, openPdf)
    await settle(() => void h.current.add([file('Mercy.pptx')]))
    expect(openPresentation.mock.lastCall?.[1]).toBe('Mercy.pptx')
    expect(openPdf.mock.lastCall?.[0]).toEqual(new Uint8Array([7]))
    expect(names()).toEqual(['Mercy – 1', 'Mercy – 3', 'Mercy – 4'])
    expect(addAll.mock.calls[0][0].map(s => s.note)).toEqual(['Wait', '', 'Pray'])
  })
  it('leaves the notes out when they cannot be matched to the pages', async () => {
    openPresentation.mockResolvedValueOnce({ kind: 'ok', pdf: new Uint8Array([7]), slides: [{ number: 5, note: 'Wait' }] })
    const h = start()
    await settle(() => void h.current.add([file('Mercy.ppt')]))
    expect(names()).toEqual(['Mercy – 1', 'Mercy – 2', 'Mercy – 3'])
    expect(addAll.mock.calls[0][0].map(s => s.note)).toEqual(['', '', ''])
  })
  it('says why PowerPoint could not open it, and drops it when canceled', async () => {
    const h = start()
    await settle(() => void h.current.add([file('Mercy.pptx')]))
    expect(h.current.error).toBe('No PowerPoint')
    let answer = (_: Presentation) => {}
    openPresentation.mockImplementationOnce(() => new Promise(r => (answer = r)))
    await settle(() => void h.current.add([file('Mercy.pptx')]))
    expect(h.current.progress).toBe('Opening in PowerPoint…')
    await settle(() => h.current.cancel())
    await settle(() => answer({ kind: 'error', message: 'Late' }))
    expect(h.current.error).toBeNull()
    expect(addAll).not.toHaveBeenCalled()
  })
  it('refuses a PDF mixed with pictures', async () => {
    const h = start()
    await settle(() => void h.current.add([file('a.pdf'), file('b.png')]))
    expect(h.current.error).toBe('Choose one PDF or PowerPoint file, or pictures only.')
  })
})

describe('pictures', () => {
  it('are made smaller but never larger', () => {
    expect(keptSize(5120, 2880)).toEqual({ width: 2560, height: 1440 })
    expect(keptSize(800, 600)).toEqual({ width: 800, height: 600 })
  })
  it('tell which way a camera was held', () => {
    const exif = [0xff, 0xd8, 0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]
    expect(jpegRotation(new Uint8Array(exif))).toBe(6)
    expect(jpegRotation(new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(1)
  })
})
