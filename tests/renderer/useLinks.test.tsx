// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLinks } from '../../src/renderer/src/control/useLinks'
import type { ResourceLink } from '../../src/shared/resourceLinks'

const A: ResourceLink = { id: 'a', name: 'A', url: 'https://a.example/', follows: false }
const B: ResourceLink = { id: 'b', name: 'B', url: 'https://b.example/', follows: false }

let root: Root
let host: HTMLDivElement
let current: ReturnType<typeof useLinks>
const getLinks = vi.fn()
const setLinks = vi.fn()

function Probe() {
  current = useLinks()
  return null
}

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  ;(window as unknown as Record<string, unknown>).bible = { control: { getLinks, setLinks } }
  getLinks.mockReset()
  setLinks.mockReset()
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.restoreAllMocks()
})

describe('useLinks', () => {
  it('keeps an empty list when the first read fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    getLinks.mockRejectedValue(new Error('no'))
    await act(async () => root.render(<Probe />))
    expect(current.links).toEqual([])
    expect(error).toHaveBeenCalled()
  })

  it('reads the saved list again when saving fails', async () => {
    getLinks.mockResolvedValue([A])
    setLinks.mockRejectedValue(new Error('disk'))
    await act(async () => root.render(<Probe />))
    expect(current.links).toEqual([A])
    await act(async () => current.save([A, B]))
    expect(getLinks).toHaveBeenCalledTimes(2)
    expect(current.links).toEqual([A])
  })

  it('swallows a second failure', async () => {
    getLinks.mockResolvedValueOnce([A]).mockRejectedValueOnce(new Error('again'))
    setLinks.mockRejectedValue(new Error('disk'))
    await act(async () => root.render(<Probe />))
    await act(async () => current.save([B]))
    expect(current.links).toEqual([B])
  })
})
