import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = resolve(__dirname, '../../src')
const USES_NOTES = /shared\/notes'|\.\/notes'|VerseNote|useNotes|\.notes\.list/

/** Notes are private: only these files may know about them. A new name here needs a reason. */
const ALLOWED = [
  'main/index.ts', 'main/notesCopies.ts', 'main/notesDb.ts', 'main/notesIpc.ts',
  'renderer/src/control/ControlScreen.tsx', 'renderer/src/control/NotesPanel.tsx', 'renderer/src/control/useNotes.ts', 'shared/api.ts',
  'shared/notes.ts',
]

describe('privacy', () => {
  it('keeps notes out of the display, the preview, prints and exports', () => {
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter(f => /\.tsx?$/.test(f))
    const using = files.filter(f => USES_NOTES.test(readFileSync(join(SRC, f), 'utf8'))).map(f => f.replaceAll('\\', '/'))
    expect(using.sort()).toEqual([...ALLOWED].sort())
  })
})
