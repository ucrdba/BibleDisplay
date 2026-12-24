import { Menu, type BrowserWindow, type ContextMenuParams, type MenuItemConstructorOptions } from 'electron'

type Clicked = Pick<ContextMenuParams, 'isEditable' | 'selectionText' | 'editFlags'>

/**
 * The right-click menu for text: Cut, Copy and Paste in a box, Copy elsewhere, and Copy all in a section that has it.
 * Empty where there is nothing to do. (Lists and the reading pane draw their own menus, so they never get here.)
 */
export function textMenuItems(p: Clicked, copyAll: (() => void) | null): MenuItemConstructorOptions[] {
  if (p.isEditable) {
    return [
      { label: 'Cut', role: 'cut', enabled: p.editFlags.canCut },
      { label: 'Copy', role: 'copy', enabled: p.editFlags.canCopy },
      { label: 'Paste', role: 'paste', enabled: p.editFlags.canPaste },
      { type: 'separator' },
      { label: 'Select all', role: 'selectAll', enabled: p.editFlags.canSelectAll },
    ]
  }
  const hasText = p.selectionText.trim() !== ''
  if (!hasText && !copyAll) return []
  const items: MenuItemConstructorOptions[] = [{ label: 'Copy', role: 'copy', enabled: hasText }]
  if (copyAll) items.push({ label: 'Copy all', click: copyAll })
  return items
}

/** Finds the section under a point; with `select`, also selects all its text. Sections opt in with data-copy-all. */
const sectionScript = (x: number, y: number, select: boolean) => `(() => {
  const el = document.elementFromPoint(${Number(x)}, ${Number(y)})?.closest('[data-copy-all]')
  if (el && ${select}) getSelection().selectAllChildren(el)
  return !!el
})()`

/** Gives a window the text menu. */
export function attachTextMenu(win: BrowserWindow): void {
  const contents = win.webContents
  const section = (x: number, y: number, select: boolean): Promise<boolean> =>
    contents.executeJavaScript(sectionScript(x, y, select)).catch(() => false)

  const open = async (p: ContextMenuParams) => {
    const inSection = !p.isEditable && (await section(p.x, p.y, false))
    if (win.isDestroyed()) return
    const copyAll = async () => {
      if ((await section(p.x, p.y, true)) && !contents.isDestroyed()) contents.copy()
    }
    const items = textMenuItems(p, inSection ? () => void copyAll() : null)
    if (items.length > 0) Menu.buildFromTemplate(items).popup({ window: win })
  }
  contents.on('context-menu', (_e, p) => void open(p))
}
