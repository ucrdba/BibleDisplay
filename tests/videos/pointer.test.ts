// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { clickRing, installPointer, keyLabel, movePointer, showKey } from '../../videos/tool/pointer'

afterEach(() => document.body.replaceChildren())

describe('the recording pointer', () => {
  it('names keys the way viewers know them', () => {
    expect(keyLabel('n')).toBe('N')
    expect(keyLabel('PageDown')).toBe('Page Down')
    expect(keyLabel('PageUp')).toBe('Page Up')
    expect(keyLabel('Control+Enter')).toBe('Ctrl+Enter')
    expect(keyLabel('Escape')).toBe('Esc')
    expect(keyLabel('ArrowDown')).toBe('↓')
  })

  it('draws an arrow that ignores the mouse, once, on top of everything', () => {
    installPointer()
    installPointer()
    const arrows = document.querySelectorAll('#video-pointer')
    expect(arrows.length).toBe(1)
    const el = arrows[0] as HTMLElement
    expect(el.style.pointerEvents).toBe('none')
    expect(el.style.zIndex).toBe('2147483647')
  })

  it('glides the arrow to a point', () => {
    installPointer()
    movePointer({ x: 300, y: 200, ms: 450 })
    const el = document.getElementById('video-pointer')!
    expect(el.style.transform).toBe('translate(300px, 200px)')
    expect(el.style.transition).toContain('450ms')
  })

  it('exists only in the recording tool, never in the app', () => {
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]))
    for (const f of files('src')) expect(readFileSync(f, 'utf8')).not.toContain('video-pointer')
  })

  it('shows a click ring and a key label', () => {
    installPointer()
    clickRing()
    expect(document.querySelector('.video-pointer__ring')).not.toBeNull()
    showKey('Page Down')
    expect(document.getElementById('video-pointer-key')!.textContent).toBe('Page Down')
  })
})
