import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ BrowserWindow: class {} }))
import { saveHelpPdf } from '../../src/main/helpPdf'

let dir: string
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), 'help-pdf-'))))
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const deps = (path: string | null) => ({ askPath: vi.fn(async () => path), openPath: vi.fn(async () => '') })
const toPdf = async (html: string) => Buffer.from(`pdf of ${html}`)

describe('saveHelpPdf', () => {
  it('suggests a name with the version, writes the file and opens it', async () => {
    const out = join(dir, 'Help.pdf')
    const d = deps(out)
    expect(await saveHelpPdf('<p>', '1.2.3', d, toPdf)).toEqual({ kind: 'saved', fileName: 'Help.pdf', openError: null })
    expect(d.askPath).toHaveBeenCalledWith('Bible Display Help 1.2.3.pdf', 'pdf')
    expect(readFileSync(out, 'utf8')).toBe('pdf of <p>')
    expect(d.openPath).toHaveBeenCalledWith(out)
  })

  it('makes and opens nothing after Cancel', async () => {
    const d = deps(null)
    const make = vi.fn(toPdf)
    expect(await saveHelpPdf('<p>', '1.2.3', d, make)).toEqual({ kind: 'canceled' })
    expect(make).not.toHaveBeenCalled()
    expect(d.openPath).not.toHaveBeenCalled()
  })

  it('explains in plain words when the file cannot be replaced, and leaves no half-made file', async () => {
    const out = join(dir, 'Help.pdf')
    mkdirSync(out) // Windows refuses to replace this, as it does a file open in a PDF program.
    const d = deps(out)
    expect(await saveHelpPdf('<p>', '1.2.3', d, toPdf)).toMatchObject({ kind: 'error', message: expect.stringContaining('If the old PDF is open, close it') })
    expect(existsSync(`${out}.part`)).toBe(false)
    expect(d.openPath).not.toHaveBeenCalled()
  })

  it('refuses anything but a page', async () => {
    const d = deps(join(dir, 'Help.pdf'))
    expect((await saveHelpPdf(5, '1.2.3', d, toPdf)).kind).toBe('error')
    expect(d.askPath).not.toHaveBeenCalled()
  })
})
