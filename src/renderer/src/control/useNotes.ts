import { useEffect, useMemo, useRef, useState } from 'react'
import { broughtInText, sortNotes, type VerseNote } from '../../../shared/notes'
import type { VerseSpan } from '../../../shared/types'

export interface NoteDraft { key: number; id: number | null; span: VerseSpan; text: string; fresh: boolean; failed: boolean }
export interface Notes {
  status: 'loading' | 'ready' | 'error'
  list: VerseNote[]
  draft: NoteDraft | null
  deleted: VerseNote | null
  notice: string | null
  load(): void
  start(span: VerseSpan): void
  edit(note: VerseNote): void
  type(text: string): void
  narrow(span: VerseSpan): void
  save(): boolean
  finish(): boolean
  remove(id: number | null): void
  undo(): void
  dismiss(): void
  saveFile(): Promise<void>
  bringIn(): Promise<void>
}

export const SAVE_AFTER_MS = 500

type State = Pick<Notes, 'status' | 'list' | 'draft' | 'deleted' | 'notice'>
const EMPTY: State = { status: 'loading', list: [], draft: null, deleted: null, notice: null }
const api = () => window.bible.control

/** The study window's one list of notes and the note being written. */
export function useNotes(): Notes {
  const [state, setState] = useState(EMPTY)

  // The newest state is kept beside React's, so calls made before the next render build on each other.
  const actions = useMemo(() => {
    let now = EMPTY
    let timer: ReturnType<typeof setTimeout> | undefined
    let dirty = false
    let keys = 0
    /** An existing note as it was before it was changed: what Undo brings back if it is emptied. */
    let original: VerseNote | null = null
    const set = (patch: Partial<State>) => {
      now = { ...now, ...patch }
      setState(now)
    }

    const load = () => {
      void api()
        .getNotes()
        .then(
          list => set({ status: 'ready', list }),
          () => set({ status: 'error' }),
        )
    }

    /** False when it could not be saved; the box then keeps the text. */
    const save = (): boolean => {
      clearTimeout(timer)
      const d = now.draft
      if (!d || !dirty || d.text.trim() === '') return true
      const saved = api().saveNote(d.id, d.span, d.text)
      if (!saved) {
        set({ draft: { ...d, failed: true } })
        return false
      }
      dirty = false
      set({
        draft: { ...d, id: saved.id, failed: false },
        list: sortNotes([...now.list.filter(n => n.id !== d.id && n.id !== saved.id), saved]),
      })
      return true
    }
    const close = () => {
      clearTimeout(timer)
      dirty = false
      original = null
      set({ draft: null })
    }
    const drop = (note: VerseNote): boolean => {
      if (!api().deleteNote(note.id)) {
        set({ notice: 'Could not delete this note.' })
        return false
      }
      if (now.draft?.id === note.id) close()
      set({ list: now.list.filter(n => n.id !== note.id), deleted: note, notice: null })
      return true
    }
    const finish = (): boolean => {
      const d = now.draft
      if (!d) return true
      if (d.text.trim() === '') {
        const note = original ?? now.list.find(n => n.id === d.id)
        if (note) return drop(note)
        close()
        return true
      }
      if (!save()) return false
      close()
      return true
    }
    const change = (patch: Partial<NoteDraft>) => {
      if (!now.draft) return
      dirty = true
      set({ draft: { ...now.draft, ...patch } })
      clearTimeout(timer)
      timer = setTimeout(save, SAVE_AFTER_MS)
    }
    const begin = (d: Omit<NoteDraft, 'key' | 'failed'>, from: VerseNote | null) => {
      if (!finish()) return
      original = from
      set({ draft: { ...d, key: ++keys, failed: false }, notice: null })
    }

    return {
      load,
      save,
      finish,
      start: (span: VerseSpan) => begin({ id: null, span, text: '', fresh: true }, null),
      edit: (note: VerseNote) => begin({ id: note.id, span: note.span, text: note.text, fresh: false }, note),
      type: (text: string) => change({ text }),
      narrow: (span: VerseSpan) => change({ span }),
      /** Null: the new note being written. What was typed is saved first, so Undo has all of it. */
      remove: (id: number | null) => {
        const d = now.draft
        if (d && d.id === id) {
          if (d.text.trim() === '') return void finish()
          if (!save()) return
          id = now.draft?.id ?? null
        }
        const note = now.list.find(n => n.id === id)
        if (note) drop(note)
      },
      undo: () => {
        const note = now.deleted
        if (!note) return
        if (api().restoreNote(note)) set({ deleted: null, list: sortNotes([...now.list, note]) })
        else set({ notice: 'Could not bring back this note.' })
      },
      dismiss: () => set({ deleted: null, notice: null }),
      saveFile: async () => {
        if (!finish()) return
        const r = await api().saveNotesFile()
        if (r.kind === 'saved') set({ notice: `Saved ${r.fileName}.` })
        else if (r.kind === 'error') set({ notice: `Could not save the notes: ${r.message}` })
      },
      bringIn: async () => {
        if (!finish()) return
        const r = await api().bringInNotes()
        if (r.kind === 'canceled') return
        if (r.kind === 'error') return set({ notice: r.message })
        // The deleted note may be back from the file, so Undo is over.
        set({ notice: broughtInText(r), deleted: null })
        load()
      },
    }
  }, [])

  const latest = useRef(actions)
  useEffect(() => {
    const { load, finish } = latest.current
    load()
    const closing = () => void finish()
    window.addEventListener('beforeunload', closing)
    return () => {
      window.removeEventListener('beforeunload', closing)
      finish()
    }
  }, [])

  return { ...state, ...actions }
}
