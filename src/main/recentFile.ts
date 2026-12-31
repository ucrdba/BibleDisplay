import { readFile, stat } from 'node:fs/promises'
import { basename } from 'node:path'
import { decodeTextFile, IMPORT_MAX_BYTES } from '../shared/importList'
import type { RecentFileResult } from '../shared/recentList'

/** Reads a saved list. A failure is an answer, not an exception. */
export async function readRecent(path: string): Promise<RecentFileResult> {
  try {
    if ((await stat(path)).size > IMPORT_MAX_BYTES) return { kind: 'error', message: 'That file is too large to be a verse list.' }
    return { kind: 'ok', fileName: basename(path), text: decodeTextFile(await readFile(path)) }
  } catch (e) {
    return { kind: 'error', message: `Could not read the file: ${(e as Error).message}` }
  }
}
