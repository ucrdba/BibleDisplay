import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { RecentList } from '../../src/renderer/src/control/RecentList'

describe('RecentList', () => {
  it('lists recent inputs', () => {
    const out = renderToStaticMarkup(
      <RecentList items={['jn 3:16', 'ps 23']} selected={[]} onClick={() => {}} onContext={() => {}} onDelete={() => {}} onClear={() => {}} />,
    )
    expect(out).toContain('jn 3:16')
    expect(out).toContain('ps 23')
  })
})
