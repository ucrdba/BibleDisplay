import { expect, test } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import electron from 'electron'

/* Sharing the class's window in Zoom on a computer with one screen, driving the real app without Playwright (see coveredDisplay.cjs). */

test('the class window goes on showing new verses while it is covered, and has a name of its own', async () => {
  const work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  try {
    const result = join(work, 'result.json')
    const app = spawn(
      electron as unknown as string,
      ['-r', './e2e/support/ownDocuments.cjs', '-r', './e2e/support/coveredDisplay.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`],
      { cwd: resolve(__dirname, '..'), env: { ...process.env, COVERED_RESULT: result }, stdio: 'ignore' },
    )
    await new Promise(done => app.on('exit', done))
    expect(JSON.parse(readFileSync(result, 'utf8'))).toEqual({
      titles: ['Bible Display', 'Bible Display - Class screen'],
      covers: true,
      seen: 'visible',
      changed: true,
    })
  } finally {
    rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
})
