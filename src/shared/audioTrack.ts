import type { AudioPart } from './audio'

/** A part's length; a part that runs to the end of its file needs the file's length (0 until it is known). */
export const partLength = (p: AudioPart, fileLength: number | undefined) =>
  Math.max(0, (p.end ?? (fileLength !== undefined && Number.isFinite(fileLength) ? fileLength : p.start)) - p.start)

export const trackLength = (parts: AudioPart[], lengths: (number | undefined)[]) =>
  parts.reduce((n, p, i) => n + partLength(p, lengths[i]), 0)

/** Which part a time in the chapter falls in, and the time in that part's file. */
export function locate(parts: AudioPart[], lengths: (number | undefined)[], t: number): { index: number; fileTime: number } {
  let left = Math.max(0, t)
  for (let i = 0; i < parts.length; i++) {
    const len = partLength(parts[i], lengths[i])
    if (left < len || i === parts.length - 1) return { index: i, fileTime: parts[i].start + Math.min(left, len) }
    left -= len
  }
  return { index: 0, fileTime: parts[0]?.start ?? 0 }
}

/** The time in the chapter at a time in one part's file. */
export function elapsed(parts: AudioPart[], lengths: (number | undefined)[], index: number, fileTime: number): number {
  let t = 0
  for (let i = 0; i < index; i++) t += partLength(parts[i], lengths[i])
  return t + Math.max(0, fileTime - parts[index].start)
}
