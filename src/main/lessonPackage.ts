import { strToU8, unzipSync, zipSync, type Zippable } from 'fflate'
import { decodeTextFile, IMPORT_LIMIT, IMPORT_MAX_BYTES } from '../shared/importList'
import { isPictureName } from '../shared/slides'
import { PICTURE_MAX_BYTES, pictureName, type LessonPictures } from './lessonPictures'

/** A lesson with pictures: a zip of lesson.txt and pictures/<name>. */
export const PACKAGE_EXT = '.lesson'
export const PACKAGE_MAX_BYTES = 1024 * 1024 * 1024
const TEXT = 'lesson.txt'
const FOLDER = 'pictures/'
const NOT_A_LESSON = 'That file is not a Bible Display lesson, or it is damaged.'

/** The file's bytes. A picture that is missing from the store is left out; its slide says so when the file is opened. */
export function packLesson(text: string, names: string[], store: Pick<LessonPictures, 'read'>): Uint8Array {
  // Pictures are packed already, so they are only stored.
  const files: Zippable = { [TEXT]: [strToU8(text), { level: 6 }] }
  for (const name of names) {
    const bytes = store.read(name)
    if (bytes) files[FOLDER + name] = [bytes, { level: 0 }]
  }
  return zipSync(files)
}

export type Unpacked = { kind: 'ok'; text: string } | { kind: 'error'; message: string }

/** Reads a lesson file and keeps its pictures. Nothing is kept unless the whole file is sound. */
export function unpackLesson(bytes: Uint8Array, store: Pick<LessonPictures, 'add'>): Unpacked {
  try {
    let total = 0
    let count = 0
    let tooMuch = false
    const files = unzipSync(bytes, {
      filter: f => {
        const picture = f.name.startsWith(FOLDER) && isPictureName(f.name.slice(FOLDER.length))
        if (f.name !== TEXT && !picture) return false
        total += f.originalSize
        if (picture) count++
        if (f.originalSize > (picture ? PICTURE_MAX_BYTES : IMPORT_MAX_BYTES) || total > PACKAGE_MAX_BYTES || count > IMPORT_LIMIT) tooMuch = true
        return !tooMuch
      },
    })
    if (tooMuch) return { kind: 'error', message: 'That lesson file is too large.' }
    if (!files[TEXT]) return { kind: 'error', message: NOT_A_LESSON }
    // A picture whose contents are not what its name says is left out.
    for (const [name, data] of Object.entries(files)) if (name !== TEXT && pictureName(data) === name.slice(FOLDER.length)) store.add(data)
    return { kind: 'ok', text: decodeTextFile(files[TEXT]) }
  } catch {
    return { kind: 'error', message: NOT_A_LESSON }
  }
}
