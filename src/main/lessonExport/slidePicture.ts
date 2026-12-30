import { nativeImage } from 'electron'
import { MAX_PICTURE_WIDTH } from '../../shared/lessonExport'
import type { MapPicture } from './lessonDoc'

/** See-through parts become white paper, not black. The pixels are blue, green, red, alpha, already multiplied by alpha. */
export function onWhite(pixels: Buffer): Buffer {
  const out = Buffer.from(pixels)
  for (let i = 0; i < out.length; i += 4) {
    const rest = 255 - out[i + 3]
    if (rest === 0) continue
    for (let c = 0; c < 3; c++) out[i + c] = Math.min(255, out[i + c] + rest)
    out[i + 3] = 255
  }
  return out
}

/** A slide's picture for a document, at most MAX_PICTURE_WIDTH wide, as JPEG; null when it cannot be read. */
export function loadSlidePicture(file: string | null): MapPicture | null {
  if (!file) return null
  let image = nativeImage.createFromPath(file)
  if (image.isEmpty()) return null
  if (image.getSize().width > MAX_PICTURE_WIDTH) image = image.resize({ width: MAX_PICTURE_WIDTH, quality: 'good' })
  const { width, height } = image.getSize()
  return { jpeg: nativeImage.createFromBitmap(onWhite(image.toBitmap()), { width, height }).toJPEG(88), width, height }
}
