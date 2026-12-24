import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ Menu: {} }))
import { textMenuItems } from '../../src/main/textMenu'

const flags = { canUndo: false, canRedo: false, canCut: true, canCopy: true, canPaste: true, canDelete: true, canSelectAll: true, canEditRichly: false }
const labels = (items: { label?: string }[]) => items.map(i => i.label).filter(Boolean)

describe('textMenuItems', () => {
  it('offers Cut, Copy and Paste in a box, greyed when they would do nothing', () => {
    const items = textMenuItems({ isEditable: true, selectionText: '', editFlags: { ...flags, canCut: false, canCopy: false } }, null)
    expect(labels(items)).toEqual(['Cut', 'Copy', 'Paste', 'Select all'])
    expect(items.filter(i => i.enabled === false).map(i => i.label)).toEqual(['Cut', 'Copy'])
  })

  it('offers Copy for selected text, and Copy all in a section', () => {
    const copyAll = vi.fn()
    expect(labels(textMenuItems({ isEditable: false, selectionText: 'agape', editFlags: flags }, null))).toEqual(['Copy'])
    const items = textMenuItems({ isEditable: false, selectionText: '', editFlags: flags }, copyAll)
    expect(labels(items)).toEqual(['Copy', 'Copy all'])
    expect(items[0].enabled).toBe(false)
    ;(items[1].click as () => void)()
    expect(copyAll).toHaveBeenCalled()
  })

  it('has no menu where there is nothing to copy', () => {
    expect(textMenuItems({ isEditable: false, selectionText: ' ', editFlags: flags }, null)).toEqual([])
  })
})
