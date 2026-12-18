import { describe, expect, it, vi } from 'vitest'
import { openLink } from '../../src/main/openLink'
import { DEFAULT_LINKS, type ResourceLink } from '../../src/shared/resourceLinks'

const LINKS: ResourceLink[] = [...DEFAULT_LINKS, { id: 'church', name: 'Sermons', url: 'https://example.org/sermons', follows: false }]
const JOHN_3 = { bookId: 43, chapter: 3 }

describe('openLink', () => {
  it('opens a saved link, filled in for the chapter', async () => {
    const open = vi.fn(async () => {})
    expect(await openLink(LINKS, 'guzik', JOHN_3, open)).toEqual({ ok: true })
    expect(open).toHaveBeenCalledWith('https://enduringword.com/bible-commentary/john-3/')
  })

  it('opens a fixed link without a chapter', async () => {
    const open = vi.fn(async () => {})
    expect(await openLink(LINKS, 'church', null, open)).toEqual({ ok: true })
    expect(open).toHaveBeenCalledWith('https://example.org/sermons')
  })

  it('opens nothing for an unknown id, a following link without a chapter, or a bad address', async () => {
    const open = vi.fn(async () => {})
    expect(await openLink(LINKS, 'https://evil.example', JOHN_3, open)).toEqual({ ok: false, error: 'That link is no longer saved.' })
    expect(await openLink(LINKS, 'guzik', { bookId: 99, chapter: 1 }, open)).toEqual({ ok: false, error: 'No chapter to open.' })
    const bad: ResourceLink[] = [{ id: 'bad', name: 'Bad', url: '{book}', follows: true }]
    expect(await openLink(bad, 'bad', JOHN_3, open)).toEqual({ ok: false, error: 'The address must start with http:// or https://' })
    expect(open).not.toHaveBeenCalled()
  })

  it('reports a failure to open', async () => {
    const open = vi.fn(async () => {
      throw new Error('No browser')
    })
    expect(await openLink(LINKS, 'guzik', JOHN_3, open)).toEqual({ ok: false, error: 'Could not open the link.' })
  })
})
