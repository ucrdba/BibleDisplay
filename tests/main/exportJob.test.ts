import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ExportJobs, type ExportWorkerData, type ExportWorkerMessage } from '../../src/main/export/exportJob'
import type { ExportRequest } from '../../src/shared/exportSelection'

const REQUEST: ExportRequest = {
  selection: { kind: 'books', bookIds: [1] },
  format: 'pdf',
  size: 'standard',
  strongs: false,
}

class FakeWorker extends EventEmitter {
  terminate = vi.fn(() => this.emit('exit'))
  postMessage = vi.fn((_message: 'cancel') => this.finish({ kind: 'canceled' }))

  constructor(readonly data: ExportWorkerData) {
    super()
    writeFileSync(data.outPath, 'new')
  }

  finish(message: ExportWorkerMessage): void {
    this.emit('message', message)
    this.emit('exit')
  }
}

let dir: string
let file: string
let worker: FakeWorker
let jobs: ExportJobs

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'job-'))
  file = join(dir, 'KJV Genesis.pdf')
  jobs = new ExportJobs('bible.db', data => (worker = new FakeWorker(data)))
})

describe('ExportJobs', () => {
  it('reports progress and puts the finished file in place', async () => {
    writeFileSync(file, 'old')
    const onProgress = vi.fn()
    const result = jobs.run(REQUEST, file, onProgress)
    expect(worker.data).toMatchObject({ dbPath: 'bible.db', request: REQUEST })
    worker.emit('message', { kind: 'progress', progress: { done: 1, total: 2 } })
    expect(onProgress).toHaveBeenCalledWith({ done: 1, total: 2 })
    expect(readFileSync(file, 'utf8')).toBe('old')
    worker.finish({ kind: 'done' })
    expect(await result).toEqual({ kind: 'saved', fileName: 'KJV Genesis.pdf' })
    expect(readFileSync(file, 'utf8')).toBe('new')
    expect(readdirSync(dir)).toEqual(['KJV Genesis.pdf'])
    expect(jobs.running).toBe(false)
  })

  it('keeps the old file and removes the unfinished one when canceled', async () => {
    writeFileSync(file, 'old')
    const result = jobs.run(REQUEST, file, () => {})
    await jobs.cancel()
    expect(jobs.running).toBe(false)
    expect(await result).toEqual({ kind: 'canceled' })
    expect(readFileSync(file, 'utf8')).toBe('old')
    expect(readdirSync(dir)).toEqual(['KJV Genesis.pdf'])
  })

  it('stays canceled when the worker finishes first', async () => {
    const result = jobs.run(REQUEST, file, () => {})
    worker.postMessage.mockImplementation(() => worker.finish({ kind: 'done' }))
    await jobs.cancel()
    expect(await result).toEqual({ kind: 'canceled' })
    expect(readdirSync(dir)).toEqual([])
  })

  it('stops a worker that does not answer a cancel', async () => {
    vi.useFakeTimers()
    try {
      const result = jobs.run(REQUEST, file, () => {})
      worker.postMessage.mockImplementation(() => {})
      const canceled = jobs.cancel()
      vi.advanceTimersByTime(5000)
      expect(worker.terminate).toHaveBeenCalled()
      await canceled
      expect(await result).toEqual({ kind: 'canceled' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('reports failures and crashes, and cleans up', async () => {
    const failed = jobs.run(REQUEST, file, () => {})
    worker.finish({ kind: 'error', message: 'disk full' })
    expect(await failed).toEqual({ kind: 'error', message: 'disk full' })

    const crashed = jobs.run(REQUEST, file, () => {})
    worker.emit('error', new Error('boom'))
    worker.emit('exit')
    expect(await crashed).toEqual({ kind: 'error', message: 'boom' })

    const vanished = jobs.run(REQUEST, file, () => {})
    worker.emit('exit')
    expect(await vanished).toEqual({ kind: 'error', message: 'The export stopped unexpectedly.' })
    expect(readdirSync(dir)).toEqual([])
  })

  it('refuses a second export while one is running', async () => {
    const first = jobs.run(REQUEST, file, () => {})
    expect(await jobs.run(REQUEST, file, () => {})).toEqual({ kind: 'error', message: 'An export is already running.' })
    worker.finish({ kind: 'done' })
    expect((await first).kind).toBe('saved')
  })

  it('says the file is in use when it cannot be replaced', async () => {
    // Windows refuses to rename over a folder with the same EPERM it gives for a file another program has open.
    mkdirSync(file)
    const result = jobs.run(REQUEST, file, () => {})
    worker.finish({ kind: 'done' })
    expect(await result).toEqual({
      kind: 'error',
      message: 'The file is in use. Close it and try again, or choose another name.',
    })
    expect(readdirSync(dir)).toEqual(['KJV Genesis.pdf'])
  })

  it('does nothing when there is nothing to cancel', async () => {
    await expect(jobs.cancel()).resolves.toBeUndefined()
  })
})
