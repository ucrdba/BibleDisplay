import { nativeImage } from 'electron'
import { cropRect, MAX_PICTURE_WIDTH } from '../../shared/lessonExport'
import type { MapEntry, MapView } from '../../shared/maps'
import { mapPicturePath } from '../mapCatalog'
import type { MapPicture } from './lessonDoc'

/** The map's picture cropped to the saved view, at most MAX_PICTURE_WIDTH wide, as JPEG; null when it cannot be read. */
export function loadMapPicture(dir: string, map: MapEntry, view: MapView | null): MapPicture | null {
  const file = mapPicturePath(dir, [map], map.id)
  if (!file) return null
  const image = nativeImage.createFromPath(file)
  if (image.isEmpty()) return null
  const { width, height } = image.getSize()
  let part = image.crop(cropRect(view, width, height))
  if (part.getSize().width > MAX_PICTURE_WIDTH) part = part.resize({ width: MAX_PICTURE_WIDTH, quality: 'good' })
  if (part.isEmpty()) return null
  const size = part.getSize()
  return { jpeg: part.toJPEG(85), width: size.width, height: size.height }
}
