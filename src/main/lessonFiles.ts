import { existsSync } from 'node:fs'
import { readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { decodeTextFile, IMPORT_MAX_BYTES } from '../shared/importList'
import { parseLesson, UNTITLED, type KeptLesson, type LessonFileResult, type SaveLessonResult } from '../shared/lesson'
import { picturesIn } from '../shared/slides'
import { packLesson, PACKAGE_EXT, PACKAGE_MAX_BYTES, unpackLesson } from './lessonPackage'
import type { LessonPictures } from './lessonPictures'

export const isPackage = (path: string) => extname(path).toLowerCase() === PACKAGE_EXT

/** The pictures a lesson's text names, each once. */
export const picturesOf = (text: string) => picturesIn(parseLesson(text).steps)

export async function readLessonFile(path: string, pictures: LessonPictures): Promise<LessonFileResult> {
  try {
    if (isPackage(path)) {
      if ((await stat(path)).size > PACKAGE_MAX_BYTES) return { kind: 'error', message: 'That lesson file is too large.' }
      const r = unpackLesson(await readFile(path), pictures)
      return r.kind === 'ok' ? { kind: 'ok', path, text: r.text } : r
    }
    const buf = await readFile(path)
    if (buf.byteLength > IMPORT_MAX_BYTES) {
      return { kind: 'error', message: 'That file is too large (over 1 MB). A lesson should be a small text file.' }
    }
    return { kind: 'ok', path, text: decodeTextFile(buf) }
  } catch (e) {
    return { kind: 'error', message: `Could not read the file: ${(e as Error).message}` }
  }
}

/** Writes the lesson whole or not at all, with its pictures when the name ends in .lesson. */
export async function writeLessonFile(path: string, text: string, pictures: LessonPictures): Promise<SaveLessonResult> {
  const part = `${path}.part`
  try {
    await writeFile(part, isPackage(path) ? packLesson(text, picturesOf(text), pictures) : text)
    await rename(part, path)
    return { kind: 'saved', path }
  } catch (e) {
    await rm(part, { force: true }).catch(() => {})
    return { kind: 'error', message: `Could not save the file: ${(e as Error).message}` }
  }
}

/** The file to write for a name typed in the dialog. A lesson with pictures must be a .lesson; null when that would silently replace another file. */
export function lessonPath(chosen: string, hasPictures: boolean): string | null {
  if (!hasPictures || isPackage(chosen)) return chosen
  const path = `${chosen.replace(/\.txt$/i, '')}${PACKAGE_EXT}`
  return existsSync(path) ? null : path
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
