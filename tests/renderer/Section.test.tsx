import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Section } from '../../src/renderer/src/control/Section'

const render = (folded: boolean) =>
  renderToStaticMarkup(
    <Section title="Search" folded={folded} onFold={() => {}}>
      contents
    </Section>,
  )

describe('Section', () => {
  it('shows its contents only when open', () => {
    expect(render(false)).toContain('contents')
    expect(render(false)).toContain('aria-expanded="true"')
    expect(render(true)).not.toContain('contents')
    expect(render(true)).toContain('aria-expanded="false"')
    expect(render(true)).toContain('Search')
  })
})
