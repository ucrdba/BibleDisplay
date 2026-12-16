// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useCrossRefs } from '../../src/renderer/src/control/useCrossRefs'
import type { CrossRef } from '../../src/shared/crossRefs'
import type { VerseRef } from '../../src/shared/pickerSelection'
import { fakeControlApi } from '../helpers/fakeControlApi'
import { renderHook, settle } from '../helpers/renderHook'

const J316: VerseRef = { bookId: 43, chapter: 3, verse: 16 }
const J317: VerseRef = { bookId: 43, chapter: 3, verse: 17 }
const ref = (verse: number): CrossRef => ({
  target: { bookId: 45, startChapter: 5, startVerse: verse, endChapter: 5, endVerse: verse },
  text: `Romans 5:${verse} text`,
})

type Hooked = ReturnType<typeof useCrossRefs> & { choose(v: VerseRef | null): void }
let hook: { current: Hooked; unmount(): void } | null = null
afterEach(() => hook?.unmount())

/** Runs the hook with the verse in state, so a test can choose another verse. */
function run(initial: VerseRef | null) {
  hook = renderHook(() => {
    const [verse, choose] = useState(initial)
    return { ...useCrossRefs(verse), choose }
  })
}

describe('useCrossRefs', () => {
  it('has nothing to show before a verse is chosen', () => {
    fakeControlApi()
    run(null)
    expect(hook!.current.status).toBe('none')
  })

  it("loads the verse's references", async () => {
    const api = fakeControlApi({ getCrossRefs: vi.fn(async () => [ref(8)]) })
    run(J316)
    expect(hook!.current.status).toBe('loading')
    await settle()
    expect(api.getCrossRefs).toHaveBeenCalledWith(J316)
    expect(hook!.current).toMatchObject({ status: 'ready', refs: [ref(8)] })
  })

  it('says when the Bible database has none, and when the lookup fails, and can try again', async () => {
    fakeControlApi({ getCrossRefs: vi.fn(async () => null) })
    run(J316)
    await settle()
    expect(hook!.current.status).toBe('missing')
    hook!.unmount()

    const getCrossRefs = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce([ref(8)])
    fakeControlApi({ getCrossRefs })
    run(J316)
    await settle()
    expect(hook!.current.status).toBe('error')
    await settle(() => hook!.current.retry())
    expect(hook!.current).toMatchObject({ status: 'ready', refs: [ref(8)] })
  })

  it("never shows the previous verse's references for the new verse, not even for one render", async () => {
    const getCrossRefs = vi
      .fn()
      .mockImplementationOnce(async () => [ref(8)])
      .mockImplementationOnce(() => new Promise<CrossRef[]>(() => {}))
    fakeControlApi({ getCrossRefs })
    const seen: Array<{ verse: VerseRef | null; status: string; refs: CrossRef[] }> = []
    hook = renderHook(() => {
      const [verse, choose] = useState<VerseRef | null>(J316)
      const view = useCrossRefs(verse)
      seen.push({ verse, status: view.status, refs: view.refs })
      return { ...view, choose }
    })
    await settle()
    expect(hook!.current).toMatchObject({ status: 'ready', refs: [ref(8)] })
    seen.length = 0
    await settle(() => hook!.current.choose(J317))
    const forNew = seen.filter(s => s.verse === J317)
    expect(forNew.length).toBeGreaterThan(0)
    for (const s of forNew) expect(s).toMatchObject({ status: 'loading', refs: [] })
  })

  it('ignores an answer for a verse that is no longer chosen', async () => {
    let answerFirst: (r: CrossRef[]) => void = () => {}
    const getCrossRefs = vi
      .fn()
      .mockImplementationOnce(() => new Promise<CrossRef[]>(r => (answerFirst = r)))
      .mockImplementationOnce(async () => [ref(9)])
    fakeControlApi({ getCrossRefs })
    run(J316)
    await settle(() => hook!.current.choose(J317))
    await settle(() => answerFirst([ref(8)]))
    expect(hook!.current).toMatchObject({ status: 'ready', refs: [ref(9)] })
  })
})
