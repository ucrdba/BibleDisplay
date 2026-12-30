import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { promisify } from 'node:util'
import type { Presentation } from '../shared/types'

const KINDS = ['.pptx', '.ppt', '.ppsx']
const MAX_BYTES = 300 * 1024 * 1024
const TIMEOUT_MS = 3 * 60 * 1000

/**
 * Has PowerPoint save the file as slides.pdf and writes result.json, both in the folder given.
 * - No macros run (AutomationSecurity 3) and no window opens. The made-up password turns PowerPoint's question for one into an error.
 * - PowerPoint is one program for everyone: it is closed only if it was not running before and nothing else has been opened in it since.
 */
const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
$dir = $env:BD_OUT
function Save-Result($o) { [IO.File]::WriteAllText((Join-Path $dir 'result.json'), ($o | ConvertTo-Json -Depth 4 -Compress), (New-Object Text.UTF8Encoding $false)) }
$was = @(Get-Process POWERPNT -ErrorAction SilentlyContinue).Count -gt 0
try { $app = New-Object -ComObject PowerPoint.Application } catch { Save-Result @{ error = 'missing' }; exit }
$p = $null
$security = $app.AutomationSecurity
try {
  $app.AutomationSecurity = 3
  $p = $app.Presentations.Open($env:BD_IN + '::x::x', -1, 0, 0)
  $p.PrintOptions.PrintHiddenSlides = 0
  $slides = @(foreach ($s in $p.Slides) {
    if (-not $s.SlideShowTransition.Hidden) {
      $note = ''
      foreach ($h in $s.NotesPage.Shapes) { if ($h.Type -eq 14 -and $h.PlaceholderFormat.Type -eq 2) { $note = $h.TextFrame.TextRange.Text } }
      @{ number = $s.SlideIndex; note = $note }
    }
  })
  if ($slides.Count -gt 0) { $p.SaveAs((Join-Path $dir 'slides.pdf'), 32) }
  Save-Result @{ slides = $slides }
} catch { Save-Result @{ error = 'failed'; message = "$_" } }
finally {
  if ($p) { $p.Close() }
  $app.AutomationSecurity = $security
  if (-not $was -and $app.Presentations.Count -eq 0) { $app.Quit() }
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($app)
}
`

export type RunPowerPoint = (file: string, dir: string) => Promise<void>

const runPowerPoint: RunPowerPoint = async (file, dir) => {
  const shell = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  await promisify(execFile)(shell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(SCRIPT, 'utf16le').toString('base64')], {
    env: { ...process.env, BD_IN: file, BD_OUT: dir },
    windowsHide: true,
    timeout: TIMEOUT_MS,
  })
}

const problem = (message: string): Presentation => ({ kind: 'error', message })
const NOT_OPENED = 'PowerPoint could not open this file. It may be damaged. If it opens in PowerPoint, save it as a PDF and add that.'
const cleanNote = (v: unknown) => (typeof v === 'string' ? v.replace(/\r\n?|\v/g, '\n').trim() : '')

interface Result {
  error?: string
  message?: string
  slides?: { number: number; note?: unknown }[]
}

async function convert(bytes: Uint8Array, kind: string, run: RunPowerPoint): Promise<Presentation> {
  // PowerPoint is given a copy, so the teacher's file is never opened or changed.
  const dir = await mkdtemp(join(tmpdir(), 'bible-display-slides-'))
  try {
    const file = join(dir, `presentation${kind}`)
    await writeFile(file, bytes)
    await run(file, dir)
    const result = JSON.parse(await readFile(join(dir, 'result.json'), 'utf8')) as Result
    if (result.error === 'missing') return problem('PowerPoint is not on this computer. Where it is, open the file, use Save As and choose PDF, then add the PDF here.')
    if (/password/i.test(result.message ?? '')) return problem('This file has a password. Save a copy without one, then try again.')
    if (result.error || !result.slides) return problem(NOT_OPENED)
    if (result.slides.length === 0) return problem('This file has no slides to show.')
    return {
      kind: 'ok',
      pdf: new Uint8Array(await readFile(join(dir, 'slides.pdf'))),
      slides: result.slides.map(s => ({ number: s.number, note: cleanNote(s.note) })),
    }
  } catch {
    return problem(NOT_OPENED)
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => {})
  }
}

let last: Promise<unknown> = Promise.resolve()

/** Turns a PowerPoint file into a PDF and its notes. One at a time, so each run knows whether PowerPoint is its own to close. */
export function convertPresentation(bytes: unknown, name: unknown, run: RunPowerPoint = runPowerPoint): Promise<Presentation> {
  const kind = typeof name === 'string' ? extname(name).toLowerCase() : ''
  if (!(bytes instanceof Uint8Array) || bytes.length > MAX_BYTES || !KINDS.includes(kind)) return Promise.resolve(problem('That is not a PowerPoint file.'))
  const mine = last.then(() => convert(bytes, kind, run))
  last = mine
  return mine
}
