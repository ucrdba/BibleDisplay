import { readFile, writeFile } from 'node:fs/promises'
import { decodeTextFile, IMPORT_MAX_BYTES } from '../shared/importList'
import { UNTITLED, type KeptLesson, type LessonFileResult, type SaveLessonResult } from '../shared/lesson'

export async function readLessonFile(path: string): Promise<LessonFileResult> {
  try {
    const buf = await readFile(path)
    if (buf.byteLength > IMPORT_MAX_BYTES) {
      return { kind: 'error', message: 'That file is too large (over 1 MB). A lesson should be a small text file.' }
    }
    return { kind: 'ok', path, text: decodeTextFile(buf) }
  } catch (e) {
    return { kind: 'error', message: `Could not read the file: ${(e as Error).message}` }
  }
}

export async function writeLessonFile(path: string, text: string): Promise<SaveLessonResult> {
  try {
    await writeFile(path, text, 'utf8')
    return { kind: 'saved', path }
  } catch (e) {
    return { kind: 'error', message: `Could not save the file: ${(e as Error).message}` }
  }
}

/** A lesson title as a Windows file name (without .txt). */
export function safeFileName(title: string): string {
  const name = title.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim()
  return name || UNTITLED
}

/** The files the window may write to: ones main got from its own dialogs (or kept from an earlier run). */
export class LessonPaths {
  private readonly paths = new Set<string>()

  allow(path: string): void {
    this.paths.add(path)
  }

  has(path: string): boolean {
    return this.paths.has(path)
  }

  /** The kept lesson with its path dropped unless main allowed it. */
  keep(kept: KeptLesson | null): KeptLesson | null {
    if (!kept) return null
    return kept.path !== null && !this.paths.has(kept.path) ? { ...kept, path: null } : kept
  }
}
