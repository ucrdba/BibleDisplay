import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { validateCatalog, type MapEntry } from '../shared/maps'

/** Reads the map catalog. Missing or unreadable means no maps, and the Maps section is not shown. */
export function loadMapCatalog(dir: string): MapEntry[] {
  try {
    return validateCatalog(JSON.parse(readFileSync(join(dir, 'catalog.json'), 'utf8')))
  } catch (e) {
    console.error('The map catalog could not be read:', (e as Error).message)
    return []
  }
}

/** The picture of a map in the catalog; null for anything else, so no other file can be asked for. */
export function mapPicturePath(dir: string, maps: MapEntry[], id: string): string | null {
  return maps.some(m => m.id === id) ? join(dir, `${id}.jpg`) : null
}

/** The map id in a bible-map://<id>/ address, or '' if it is not one. */
export function mapIdFromUrl(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}
