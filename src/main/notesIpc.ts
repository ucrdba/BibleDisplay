import { dialog, ipcMain, shell, type BrowserWindow } from 'electron'
import { mkdirSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { basename } from 'node:path'
import { decodeTextFile } from '../shared/importList'
import { IPC } from '../shared/ipc'
import { checkSpan, cleanNoteText, NOTES_FILE_MAX_BYTES, notesFileText, readNotesText, type BringInResult, type VerseNote } from '../shared/notes'
import type { BibleIndex, SaveResult } from '../shared/types'
import { copyName, localDay, writeWhole } from './notesCopies'
import type { NotesDb } from './notesDb'

const isId = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1

/** What the window may ask about notes. Everything it sends is checked; a failure is an answer, not an exception. */
export function noteRequests(notes: NotesDb, index: BibleIndex) {
  const attempt = <T>(what: string, run: () => T, failed: T): T => {
    try {
      return run()
    } catch (e) {
      console.error(`Could not ${what} a note:`, e)
      return failed
    }
  }
  return {
    save(id: unknown, rawSpan: unknown, rawText: unknown): VerseNote | null {
      const span = checkSpan(rawSpan, index)
      const text = cleanNoteText(rawText)
      if (!span || text === null || !(id === null || isId(id))) return null
      return attempt<VerseNote | null>('save', () => notes.save(id, span, text), null)
    },
    remove(id: unknown): boolean {
      return isId(id) && attempt('delete', () => (notes.remove(id), true), false)
    },
    restore(raw: unknown): boolean {
      const n = (raw ?? {}) as Partial<VerseNote>
      const span = checkSpan(n.span, index)
      const text = cleanNoteText(n.text)
      const { id, createdAt, changedAt } = n
      if (!isId(id) || !span || text === null || typeof createdAt !== 'string' || typeof changedAt !== 'string') return false
      return attempt('restore', () => (notes.restore({ id, span, text, createdAt, changedAt }), true), false)
    },
    async bringIn(path: string): Promise<BringInResult> {
      try {
        if ((await stat(path)).size > NOTES_FILE_MAX_BYTES) return { kind: 'error', message: 'That file is too large to be a notes file.' }
        const file = readNotesText(decodeTextFile(await readFile(path)), index)
        if (!file) return { kind: 'error', message: 'This is not a Bible Display notes file.' }
        return { kind: 'ok', ...notes.bringIn(file.notes), unreadable: file.unreadable }
      } catch (e) {
        return { kind: 'error', message: `Could not bring in the notes: ${(e as Error).message}` }
      }
    },
  }
}

interface Deps {
  notes: NotesDb
  index: BibleIndex
  copiesDir: string
  getControl(): BrowserWindow | null
}

export function registerNotesIpc({ notes, index, copiesDir, getControl }: Deps): void {
  const ask = noteRequests(notes, index)
  const filters = [{ name: 'Notes', extensions: ['txt'] }]
  ipcMain.handle(IPC.getNotes, () => notes.list())
  ipcMain.on(IPC.saveNote, (e, id: unknown, span: unknown, text: unknown) => {
    e.returnValue = ask.save(id, span, text)
  })
  ipcMain.on(IPC.deleteNote, (e, id: unknown) => {
    e.returnValue = ask.remove(id)
  })
  ipcMain.on(IPC.restoreNote, (e, note: unknown) => {
    e.returnValue = ask.restore(note)
  })
  ipcMain.handle(IPC.saveNotesFile, async (): Promise<SaveResult> => {
    const options: Electron.SaveDialogOptions = { title: 'Save all notes', defaultPath: copyName(localDay(new Date())), filters }
    const parent = getControl()
    const pick = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options)
    if (pick.canceled || !pick.filePath) return { kind: 'canceled' }
    try {
      writeWhole(pick.filePath, notesFileText(notes.list()))
      return { kind: 'saved', fileName: basename(pick.filePath) }
    } catch (e) {
      return { kind: 'error', message: (e as Error).message }
    }
  })
  ipcMain.handle(IPC.bringInNotes, async (): Promise<BringInResult> => {
    const options: Electron.OpenDialogOptions = { title: 'Bring in notes', filters, properties: ['openFile'] }
    const parent = getControl()
    const pick = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options)
    return pick.canceled || pick.filePaths.length === 0 ? { kind: 'canceled' } : ask.bringIn(pick.filePaths[0])
  })
  ipcMain.handle(IPC.openNotesCopies, async () => {
    mkdirSync(copiesDir, { recursive: true })
    await shell.openPath(copiesDir)
  })
}
