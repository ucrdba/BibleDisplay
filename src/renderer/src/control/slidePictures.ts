import { PICTURE_SIDE } from '../../../shared/slides'

/** The size to keep a picture at: its longer side at most PICTURE_SIDE; never enlarged. */
export function keptSize(width: number, height: number): { width: number; height: number } {
  const k = Math.min(1, PICTURE_SIDE / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) }
}

/** The rotation a camera wrote in a JPEG (1 is none). */
export function jpegRotation(b: Uint8Array): number {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  if (b.length < 4 || v.getUint16(0) !== 0xffd8) return 1
  for (let at = 2; at + 10 < b.length && b[at] === 0xff; at += 2 + v.getUint16(at + 2)) {
    if (b[at + 1] !== 0xe1 || v.getUint32(at + 4) !== 0x45786966) continue
    const tiff = at + 10
    if (tiff + 8 > b.length) return 1
    const little = v.getUint16(tiff) === 0x4949
    const dir = tiff + v.getUint32(tiff + 4, little)
    if (dir + 2 > b.length) return 1
    for (let i = 0, e = dir + 2; i < v.getUint16(dir, little) && e + 12 <= b.length; i++, e += 12) {
      if (v.getUint16(e, little) === 0x0112) return v.getUint16(e + 8, little)
    }
    return 1
  }
  return 1
}

const toBytes = async (canvas: OffscreenCanvas, type: string, quality?: number) =>
  new Uint8Array(await (await canvas.convertToBlob({ type, quality })).arrayBuffer())

function seeThrough(ctx: OffscreenCanvasRenderingContext2D, width: number, height: number): boolean {
  const { data } = ctx.getImageData(0, 0, width, height)
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true
  return false
}

/** A drawn picture as PNG or JPEG, whichever is smaller; PNG when parts of it are see-through. */
export async function packCanvas(canvas: OffscreenCanvas): Promise<Uint8Array> {
  const png = await toBytes(canvas, 'image/png')
  if (seeThrough(canvas.getContext('2d')!, canvas.width, canvas.height)) return png
  const jpg = await toBytes(canvas, 'image/jpeg', 0.92)
  return jpg.length < png.length ? jpg : png
}

/** A picture ready for the store. One that is already right is kept as it is. Throws when it is not a picture. */
export async function preparePicture(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const image = await createImageBitmap(new Blob([bytes]))
  try {
    const { width, height } = keptSize(image.width, image.height)
    const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50
    if (width === image.width && height === image.height && (isPng || (isJpeg && jpegRotation(bytes) === 1))) return bytes
    const canvas = new OffscreenCanvas(width, height)
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, 0, 0, width, height)
    return await packCanvas(canvas)
  } finally {
    image.close()
  }
}
