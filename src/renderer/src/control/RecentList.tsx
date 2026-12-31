import { useState, type MouseEvent } from 'react'
import type { ControlApi } from '../../../shared/api'
import { readRecentFile, recentFileText, type RecentFile } from '../../../shared/recentList'
import type { BibleIndex } from '../../../shared/types'
import { zoomOf } from './ctrlWheel'
import { usePanelWindow } from './panelWindow'
import { SectionMenu } from './SectionMenu'
import type { ClickMods } from './SelectableList'
import { SelectableList } from './SelectableList'
import { MenuItems, WorkChoices, type Choice } from './WorkChoices'

/** With Delete, and without. */
const menuHeight = (onRow: boolean) => (onRow ? 142 : 105)

interface Props {
  items: string[]
  selected: number[]
  /** Reads the verses in a file; null until the Bible has loaded. */
  index: BibleIndex | null
  files: Pick<ControlApi, 'saveTextFile' | 'openRecentFile'>
  onClick(index: number, mods: ClickMods): void
  onContext(index: number): void
  onDelete(): void
  onClear(): void
  onReplace(items: string[]): Promise<void>
}

type Opened = RecentFile & { fileName: string }

const entries = (n: number) => (n === 1 ? 'entry' : 'entries')

function openedText({ fileName, items, over, unreadable }: Opened): string {
  const parts = [`Opened ${items.length} ${entries(items.length)} from ${fileName}.`]
  if (over > 0) parts.push(`Recent holds ${items.length}, so ${over} more ${over === 1 ? 'was' : 'were'} left out.`)
  if (unreadable > 0) parts.push(`${unreadable} ${unreadable === 1 ? 'line was' : 'lines were'} not a verse.`)
  return parts.join(' ')
}

export function RecentList({ items, selected, index, files, onClick, onContext, onDelete, onClear, onReplace }: Props) {
  const win = usePanelWindow()
  // Recent can't be brought back once cleared or replaced, so both ask first (inline, not a pop-up dialog).
  const [asking, setAsking] = useState<'clear' | Opened | null>(null)
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; onRow: boolean } | null>(null)
  const count = items.length

  const failed = (e: unknown) => setNote({ text: `Something went wrong: ${(e as Error).message}`, error: true })

  const openMenu = (e: MouseEvent) => {
    e.preventDefault()
    // The menu is inside the section, so it is enlarged with it.
    const zoom = zoomOf(e.currentTarget)
    const onRow = (e.target as Element).closest('[role="option"] button') !== null
    const lowest = Math.max(0, win.innerHeight / zoom - menuHeight(onRow))
    setMenu({ x: e.clientX / zoom, y: Math.min(e.clientY / zoom, lowest), onRow })
  }

  const ask = (what: 'clear' | Opened) => {
    setNote(null)
    setAsking(what)
  }

  const save = async () => {
    setNote(null)
    const r = await files.saveTextFile('Recent verses.txt', recentFileText(items))
    if (r.kind === 'saved') setNote({ text: `Saved: ${r.fileName}`, error: false })
    if (r.kind === 'error') setNote({ text: `Could not save: ${r.message}`, error: true })
  }

  const replace = async (opened: Opened) => {
    setAsking(null)
    await onReplace(opened.items)
    setNote({ text: openedText(opened), error: false })
  }

  const open = async () => {
    if (!index) return
    setNote(null)
    setAsking(null)
    const r = await files.openRecentFile()
    if (r.kind === 'canceled') return
    if (r.kind === 'error') return setNote({ text: r.message, error: true })
    const opened = { fileName: r.fileName, ...readRecentFile(r.text, index) }
    if (opened.items.length === 0) return setNote({ text: `No verses were found in ${r.fileName}.`, error: true })
    if (count > 0) return ask(opened)
    await replace(opened)
  }

  const fileChoices: Choice[] = [
    { label: 'Save list…', disabled: count === 0, onClick: () => void save().catch(failed) },
    { label: 'Open list…', disabled: !index, onClick: () => void open().catch(failed) },
  ]
  const clear: Choice[] = [{ label: 'Clear list', disabled: count === 0, onClick: () => ask('clear') }]
  const remove = selected.length > 1 ? `Delete ${selected.length} items` : 'Delete'
  const closeMenu = () => setMenu(null)

  return (
    <section className="list list--recent" onContextMenu={openMenu}>
      <h3 className="panel__title">Recent</h3>
      {asking ? (
        <div className="button-row confirm-row">
          <span>
            {asking === 'clear'
              ? `Clear all ${count} recent ${entries(count)}?`
              : `Replace the ${count} recent ${entries(count)} with the ${asking.items.length} in ${asking.fileName}?`}
          </span>
          <button
            type="button"
            className="btn btn--danger"
            onClick={() => {
              if (asking !== 'clear') return void replace(asking).catch(failed)
              setAsking(null)
              onClear()
            }}
          >
            {asking === 'clear' ? 'Clear' : 'Replace'}
          </button>
          <button type="button" className="btn" onClick={() => setAsking(null)}>
            Cancel
          </button>
        </div>
      ) : (
        <WorkChoices groups={[fileChoices, clear]} main="Clear list" more="Save, open or clear the list" menuHeight={menuHeight(false)} />
      )}
      {note && (
        <p className={note.error ? 'error-text' : 'muted'} role="status">
          {note.text}
        </p>
      )}
      {count === 0 ? (
        <p className="muted">No recent verses</p>
      ) : (
        <SelectableList items={items} selected={selected} onClick={onClick} onContext={onContext} onDelete={onDelete} />
      )}
      {menu && (
        <SectionMenu x={menu.x} y={menu.y} height={menuHeight(menu.onRow)} onClose={closeMenu}>
          {menu.onRow && (
            <>
              <MenuItems choices={[{ label: remove, onClick: onDelete }]} focus={remove} close={closeMenu} />
              <div className="context-menu__sep" />
            </>
          )}
          <MenuItems choices={fileChoices} focus={menu.onRow ? undefined : count > 0 ? 'Save list…' : 'Open list…'} close={closeMenu} />
          <div className="context-menu__sep" />
          <MenuItems choices={clear} close={closeMenu} />
        </SectionMenu>
      )}
    </section>
  )
}
