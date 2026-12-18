// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Section, type SectionPopout } from '../../src/renderer/src/control/Section'

let root: Root | null = null
let host: HTMLElement
afterEach(() => {
  act(() => root?.unmount())
  root = null
})

const popout = (over: Partial<SectionPopout> = {}): SectionPopout => ({
  out: false,
  failed: false,
  onPopOut: vi.fn(),
  onShow: vi.fn(),
  onBringBack: vi.fn(),
  ...over,
})

async function render(p?: SectionPopout, folded = false) {
  host = document.createElement('div')
  document.body.replaceChildren(host)
  root = createRoot(host)
  await act(async () =>
    root!.render(
      <Section title="Commentary" folded={folded} onFold={() => {}} popout={p}>
        <p className="notes">notes</p>
      </Section>,
    ),
  )
}
const btn = (label: string) => [...host.querySelectorAll('button')].find(b => b.textContent === label || b.getAttribute('aria-label') === label)

describe('Section pop-out', () => {
  it('has no pop-out button unless it can pop out', async () => {
    await render()
    expect(btn('Pop out Commentary')).toBeUndefined()
  })

  it('pops out with the ⧉ button, also when folded', async () => {
    const p = popout()
    await render(p, true)
    const b = btn('Pop out Commentary')!
    expect(b.textContent).toBe('⧉')
    expect(b.title).toBe('Pop out')
    await act(async () => b.click())
    expect(p.onPopOut).toHaveBeenCalledTimes(1)
  })

  it('shows a strip with Show and Bring back while popped out, not the section', async () => {
    const p = popout({ out: true })
    await render(p)
    expect(host.querySelector('.notes')).toBeNull()
    expect(host.textContent).toContain('Commentary')
    expect(host.textContent).toContain('In its own window')
    expect(btn('Pop out Commentary')).toBeUndefined()
    await act(async () => btn('Show')!.click())
    await act(async () => btn('Bring back')!.click())
    expect(p.onShow).toHaveBeenCalledTimes(1)
    expect(p.onBringBack).toHaveBeenCalledTimes(1)
  })

  it('says when no window could be opened', async () => {
    await render(popout({ failed: true }))
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("Couldn't open a separate window.")
    expect(host.querySelector('.notes')).not.toBeNull()
  })
})

const markup = (folded: boolean) =>
  renderToStaticMarkup(
    <Section title="Search" folded={folded} onFold={() => {}}>
      contents
    </Section>,
  )

describe('Section', () => {
  it('shows its contents only when open', () => {
    expect(markup(false)).toContain('contents')
    expect(markup(false)).toContain('aria-expanded="true"')
    expect(markup(true)).not.toContain('contents')
    expect(markup(true)).toContain('aria-expanded="false"')
    expect(markup(true)).toContain('Search')
  })
})
