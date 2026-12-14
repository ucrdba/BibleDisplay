import { parentPort, workerData } from 'node:worker_threads'
import type { ExportWorkerData, ExportWorkerMessage } from './exportJob'
import { runExport } from './runExport'

const PROGRESS_EVERY_MS = 100

const port = parentPort
if (!port) throw new Error('exportWorker must run in a worker thread')
const send = (message: ExportWorkerMessage) => port.postMessage(message)

let canceled = false
port.on('message', () => {
  canceled = true
})

let lastSent = 0
runExport({
  ...(workerData as ExportWorkerData),
  isCanceled: () => canceled,
  onProgress: progress => {
    const now = Date.now()
    if (now - lastSent < PROGRESS_EVERY_MS) return
    lastSent = now
    send({ kind: 'progress', progress })
  },
})
  .then(
    finished => send({ kind: finished ? 'done' : 'canceled' }),
    (e: Error) => send({ kind: 'error', message: e.message }),
  )
  // The open port would otherwise keep this thread alive.
  .finally(() => port.close())
