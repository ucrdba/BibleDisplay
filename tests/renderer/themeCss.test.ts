import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { themeVars } from '../../src/shared/theme'

const css = (name: string) => readFileSync(join(__dirname, '../../src/renderer/src/control', name), 'utf8')

/** The Strong's preview rule must match the display's, which has no theme, so it keeps its own see-through yellow. */
const withoutPreviewRule = (text: string) => text.replace(/\r?\n\r?\n::highlight\(strongs-(preview|teacher)\) \{[^}]*\}/, '')

describe.each(['control.css', 'reading.css', 'teacherView.css'])('%s', name => {
  it('uses only colors that change with Light and Dark', () => {
    // Shadows are black in both looks, so lines that draw one are allowed.
    const lines = css(name).split('\n').filter(l => !l.includes('box-shadow'))
    expect(lines.filter(l => /#[0-9a-f]{3,8}\b/i.test(l))).toEqual([])
  })

  it('has no see-through colors that cannot be checked for contrast', () => {
    // Shadows, the dialog overlay and the Strong's preview rule are allowed.
    const lines = withoutPreviewRule(css(name)).split('\n').filter(l => !l.includes('box-shadow') && !l.includes('background: rgba(0, 0, 0, 0.45)'))
    expect(lines.filter(l => /rgba?\(/i.test(l))).toEqual([])
  })

  it('uses only variables that exist', () => {
    const known = new Set([...Object.keys(themeVars('light')), '--section-size']) // set by Section
    const used = [...css(name).matchAll(/var\((--[\w-]+)/g)].map(m => m[1])
    expect(used.filter(v => !known.has(v))).toEqual([])
  })
})
