import { randomUUID } from 'node:crypto'
import { rename, rm } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import type { ExportProgress, ExportRequest } from '../../shared/exportSelection'
import type { SaveResult } from '../../shared/types'

export interface ExportWorkerData {
  dbPath: string
  request: ExportRequest
  outPath: string
}

/** Sent by the worker. Exactly one message other than progress is sent, just before it exits. */
export type ExportWorkerMessage =
  | { kind: 'progress'; progress: ExportProgress }
  | { kind: 'done' }
  | { kind: 'canceled' }
  | { kind: 'error'; message: string }

/** The parts of a worker_threads Worker used here. Any message sent to it means "cancel". */
export interface ExportWorker {
  on(event: 'message', cb: (message: ExportWorkerMessage) => void): unknown
  on(event: 'error', cb: (error: Error) => void): unknown
  on(event: 'exit', cb: () => void): unknown
  postMessage(message: 'cancel'): void
  terminate(): unknown
}

interface Job {
  canceled: boolean
  worker: ExportWorker | null
  finished: Promise<SaveResult>
}

const CANCEL_TIMEOUT_MS = 5000
const IN_USE = 'The file is in use. Close it and try again, or choose another name.'

/** Runs one export at a time in a worker, and puts the file in place only when it is complete. */
export class ExportJobs {
  private job: Job | null = null

  constructor(
    private readonly dbPath: string,
    private readonly startWorker: (data: ExportWorkerData) => ExportWorker,
  ) {}

  get running(): boolean {
    return this.job !== null
  }

  run(request: ExportRequest, filePath: string, onProgress: (p: ExportProgress) => void): Promise<SaveResult> {
    if (this.job) return Promise.resolve({ kind: 'error', message: 'An export is already running.' })
    const job: Job = { canceled: false, worker: null, finished: Promise.resolve({ kind: 'canceled' }) }
    this.job = job
    job.finished = this.export(job, request, filePath, onProgress).finally(() => {
      this.job = null
    })
    return job.finished
  }

  /** Cancels the running export, if any, and resolves once it has been cleaned up. */
  async cancel(): Promise<void> {
    const job = this.job
    if (!job) return
    job.canceled = true
    job.worker?.postMessage('cancel')
    const timer = setTimeout(() => job.worker?.terminate(), CANCEL_TIMEOUT_MS)
    await job.finished
    clearTimeout(timer)
  }

  private async export(
    job: Job,
    request: ExportRequest,
    filePath: string,
    onProgress: (p: ExportProgress) => void,
  ): Promise<SaveResult> {
    const outPath = join(dirname(filePath), `.bible-export-${randomUUID()}.tmp`)
    try {
      const result = await this.work(job, { dbPath: this.dbPath, request, outPath }, onProgress)
      if (job.canceled || result.kind === 'canceled') return { kind: 'canceled' }
      if (result.kind === 'error') return result
      try {
        await rename(outPath, filePath)
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code ?? ''
        const inUse = ['EPERM', 'EACCES', 'EBUSY'].includes(code)
        return { kind: 'error', message: inUse ? IN_USE : (e as Error).message }
      }
      return { kind: 'saved', fileName: basename(filePath) }
    } catch (e) {
      return { kind: 'error', message: (e as Error).message }
    } finally {
      await rm(outPath, { force: true }).catch(() => {})
    }
  }

  /** Resolves when the worker has exited, so it no longer holds the file open. */
  private work(
    job: Job,
    data: ExportWorkerData,
    onProgress: (p: ExportProgress) => void,
  ): Promise<Exclude<ExportWorkerMessage, { kind: 'progress' }>> {
    return new Promise(resolve => {
      let result: Exclude<ExportWorkerMessage, { kind: 'progress' }> = {
        kind: 'error',
        message: 'The export stopped unexpectedly.',
      }
      const worker = this.startWorker(data)
      job.worker = worker
      worker.on('message', m => {
        if (m.kind === 'progress') onProgress(m.progress)
        else result = m
      })
      worker.on('error', e => {
        result = { kind: 'error', message: e.message }
      })
      worker.on('exit', () => resolve(result))
    })
  }
}
