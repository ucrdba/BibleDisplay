// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BACK_MAX, useDictionary, type DictionaryView } from '../../src/renderer/src/control/useDictionary'
import type { ArticleText, DictionaryRow, DictionaryWork } from '../../src/shared/dictionary'
import type { ControlApi } from '../../src/shared/api'
import { fakeControlApi } from '../helpers/fakeControlApi'
import { renderHook, settle } from '../helpers/renderHook'

const ROWS: DictionaryRow[] = [
  ['ephah', 'easton', 'Ephah', 0],
  ['mary', 'easton', 'Mary', 0],
  ['mary', 'smith', 'Mary', 0],
  ['mary magdalene', 'smith', 'Mary Magdalene', 0],
]
const textOf = (work: string, heading: string): ArticleText => ({ blocks: [{ runs: [`${work} on ${heading}`] }], meaning: null })
let hook: { current: DictionaryView; unmount(): void }
async function open(overrides: Partial<ControlApi> = {}) {
  const api = fakeControlApi({ getDictionaryRows: async () => ROWS, getArticle: vi.fn(async (w: DictionaryWork, h: string) => textOf(w, h)), ...overrides })
  hook = renderHook(() => {
    const [work, setWork] = useState<DictionaryWork>('easton')
    return useDictionary(work, setWork)
  })
  await settle()
  return api
}
afterEach(() => hook.unmount())
const shown = () => (hook.current.article?.blocks[0].runs[0] ?? null) as string | null
const look = (...group: string[]) => settle(() => hook.current.lookUp([group]))

describe('useDictionary', () => {
  it('shows an article, and keeps it when the next word has none', async () => {
    await open()
    expect(hook.current.status).toBe('empty')
    await look('ephah')
    expect([hook.current.status, shown()]).toEqual(['ready', 'easton on Ephah'])
    await look('loved')
    expect(shown()).toBe('easton on Ephah')
    expect(hook.current.canGoBack).toBe(false)
    expect([hook.current.find([['loved']]), hook.current.find([['mary']])]).toEqual([null, 'Mary'])
  })
  it('switches dictionary on the same article, and falls back without changing the choice', async () => {
    await open()
    await look('mary')
    await settle(() => hook.current.choose('smith'))
    expect(shown()).toBe('smith on Mary')
    expect(hook.current.also.map(h => h.heading)).toEqual(['Mary Magdalene'])
    await look('ephah')
    expect([shown(), hook.current.asked]).toEqual(['easton on Ephah', 'smith'])
    await look('mary')
    expect(shown()).toBe('smith on Mary')
  })
  it('follows a link in the same dictionary, and goes back', async () => {
    await open()
    await look('ephah')
    await look('mary')
    await settle(() => hook.current.follow('ephah'))
    await settle(() => hook.current.back())
    expect(shown()).toBe('easton on Mary')
    await settle(() => hook.current.back())
    expect(shown()).toBe('easton on Ephah')
    expect(hook.current.canGoBack).toBe(false)
  })
  it('does not count the same article twice, and forgets the oldest steps', async () => {
    await open()
    await look('ephah')
    await look('ephah')
    expect(hook.current.canGoBack).toBe(false)
    for (let i = 0; i < BACK_MAX + 5; i++) await look(i % 2 ? 'ephah' : 'mary')
    let steps = 0
    while (hook.current.canGoBack) {
      await settle(() => hook.current.back())
      steps++
    }
    expect(steps).toBe(BACK_MAX)
  })
  it('ignores a slow answer for an earlier word', async () => {
    let slow = (_: ArticleText) => {}
    await open({ getArticle: (w, h) => (h === 'Ephah' ? new Promise(r => (slow = r)) : Promise.resolve(textOf(w, h))) })
    await look('ephah')
    expect(hook.current.article).toBeNull()
    await look('mary')
    await settle(() => slow(textOf('easton', 'Ephah')))
    expect(shown()).toBe('easton on Mary')
  })
  it('says when there is no dictionary, and retries after an error', async () => {
    await open({ getDictionaryRows: async () => null })
    expect(hook.current.status).toBe('missing')
    expect(hook.current.find([['mary']])).toBeNull()
    hook.unmount()
    let works = false
    await open({ getArticle: async (w, h) => (works ? textOf(w, h) : Promise.reject(new Error('no'))) })
    await look('mary')
    expect(hook.current.status).toBe('error')
    works = true
    await settle(() => hook.current.retry())
    await settle()
    expect(shown()).toBe('easton on Mary')
  })
})
