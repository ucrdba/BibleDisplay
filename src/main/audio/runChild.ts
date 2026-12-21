// Runs one program to the end, at below-normal priority so the app stays responsive, with a time limit.
import { spawn } from 'node:child_process'
import { constants, setPriority } from 'node:os'

export interface RunResult {
  ok: boolean
  /** Why it failed: the end of its error output, or that it was stopped or took too long. */
  message: string
}

export interface RunOptions {
  cwd: string
  timeoutMs: number
  signal: AbortSignal
}

export function runChild(cmd: string, args: string[], o: RunOptions): Promise<RunResult> {
  return new Promise(resolve => {
    if (o.signal.aborted) return resolve({ ok: false, message: 'Stopped.' })
    const child = spawn(cmd, args, { cwd: o.cwd, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    let ended: RunResult | null = null
    child.stderr?.on('data', d => (err = (err + String(d)).slice(-2000)))
    if (child.pid !== undefined) {
      try {
        setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL)
      } catch {
        // It may have ended already.
      }
    }
    const kill = (why: string) => {
      ended ??= { ok: false, message: why }
      child.kill()
    }
    const timer = setTimeout(() => kill('It took too long.'), o.timeoutMs)
    const onAbort = () => kill('Stopped.')
    o.signal.addEventListener('abort', onAbort)
    const done = (r: RunResult) => {
      clearTimeout(timer)
      o.signal.removeEventListener('abort', onAbort)
      resolve(ended ?? r)
    }
    child.on('error', e => done({ ok: false, message: e.message }))
    child.on('close', code => done(code === 0 ? { ok: true, message: '' } : { ok: false, message: err.trim() || `It ended with code ${code}.` }))
  })
}
