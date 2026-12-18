import { describe, expect, it } from 'vitest'
import { escapeXml, labelSvg, titleSvg } from '../../videos/tool/titleCard'

describe('title card and label', () => {
  it('escapes text for SVG', () => {
    expect(escapeXml('Saving, printing & "exporting" <now>')).toBe('Saving, printing &amp; &quot;exporting&quot; &lt;now&gt;')
  })

  it('draws the title and the logo on a 1920×1080 card', () => {
    const svg = titleSvg('Lessons 3: teaching from a lesson', Buffer.from('PNG'))
    expect(svg).toContain('width="1920" height="1080"')
    expect(svg).toContain('Lessons 3: teaching from a lesson')
    expect(svg).toContain('Bible Display')
    expect(svg).toContain(`data:image/png;base64,${Buffer.from('PNG').toString('base64')}`)
  })

  it('draws the "On the monitor or projector" label at the inset\'s width', () => {
    const svg = labelSvg()
    expect(svg).toContain('width="480" height="36"')
    expect(svg).toContain('On the monitor or projector')
  })
})
