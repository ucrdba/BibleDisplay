import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

/** A font or character table of the PDF reader. Only a plain file name is looked for, in its two folders. */
export async function readPdfFile(dir: string, name: unknown): Promise<Uint8Array | null> {
  if (typeof name !== 'string' || !/^[\w-]+\.(?:bcmap|pfb|ttf)$/.test(name)) return null
  return readFile(join(dir, name.endsWith('.bcmap') ? 'cmaps' : 'standard_fonts', name)).catch(() => null)
}
