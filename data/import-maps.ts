import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import type { MapCatalog, MapEntry } from '../src/shared/maps'
import { checkSourceList, toEntry, type SourceMap } from './lib/maps/sourceList'

const ROOT = process.cwd()
const LIST = join(ROOT, 'data', 'maps', 'maps.json')
const CACHE = join(ROOT, 'data', 'source', 'maps')
const OUT = join(ROOT, 'resources', 'maps')
const API = 'https://commons.wikimedia.org/w/api.php'
// Wikimedia asks scripts to name themselves. No personal or project details are sent.
const HEADERS = { 'User-Agent': 'map-import-script/1.0' }
const MAX_SIDE = 3000
const RETRIES = 5

/** fetch, waiting politely and trying again when Wikimedia says to slow down (HTTP 429) or has a server error (5xx). */
async function politeFetch(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: HEADERS })
    if ((res.status !== 429 && res.status < 500) || attempt >= RETRIES) return res
    const asked = Number(res.headers.get('retry-after'))
    const seconds = Number.isFinite(asked) && asked > 0 ? Math.min(Math.max(asked, 15), 120) : 15 * (attempt + 1)
    console.log(`HTTP ${res.status}; waiting ${seconds} s before trying again`)
    await new Promise(resolve => setTimeout(resolve, seconds * 1000))
  }
}

interface ImageInfo {
  url?: string
  thumburl?: string
  width?: number
  height?: number
  extmetadata?: { LicenseShortName?: { value?: string } }
}
interface InfoReply {
  query?: { pages?: Record<string, { imageinfo?: ImageInfo[] }> }
}

/**
 * Wikimedia throttles (HTTP 429) direct requests for originals and for non-standard sizes, and asks scripts to use the
 * standard thumbnail widths instead: https://www.mediawiki.org/wiki/Common_thumbnail_sizes
 */
const STANDARD_WIDTHS = [20, 40, 60, 120, 250, 330, 500, 960, 1280, 1920, 3840]

/** What Commons says about a file (its license, its size and where to download it), or null if there is no such file. */
async function commonsInfo(file: string, thumbWidth?: number): Promise<ImageInfo | null> {
  const query = new URLSearchParams({
    action: 'query',
    titles: `File:${file}`,
    prop: 'imageinfo',
    iiprop: 'url|size|extmetadata',
    iiextmetadatafilter: 'LicenseShortName',
    format: 'json',
  })
  if (thumbWidth) query.set('iiurlwidth', String(thumbWidth))
  const res = await politeFetch(`${API}?${query}`)
  if (!res.ok) throw new Error(`Commons API: HTTP ${res.status}`)
  const pages = Object.values(((await res.json()) as InfoReply).query?.pages ?? {})
  return pages[0]?.imageinfo?.[0] ?? null
}

/**
 * The standard thumbnail width to download: the smallest one that gives a longer side of at least MAX_SIDE, but always
 * narrower than the original, because Wikimedia answers 429 to downloads of the original files themselves.
 * (That can leave a map a little under MAX_SIDE; null only for an original narrower than the smallest standard width.)
 */
function thumbWidthFor(width: number, height: number): number | null {
  const wanted = Math.round((MAX_SIDE * width) / Math.max(width, height, MAX_SIDE))
  const smaller = STANDARD_WIDTHS.filter(w => w < width)
  return smaller.find(w => w >= wanted) ?? smaller[smaller.length - 1] ?? null
}

/** The picture to shrink: the cached one, else a standard-size thumbnail (the original only if it is tiny), kept in data/source/maps. */
async function original(m: SourceMap, info: ImageInfo): Promise<Buffer> {
  const path = join(CACHE, `${m.id}${m.file.slice(m.file.lastIndexOf('.'))}`)
  if (existsSync(path)) return readFileSync(path)
  let url = info.url
  const width = thumbWidthFor(info.width ?? 0, info.height ?? 0)
  if (width) {
    const thumb = await commonsInfo(m.file, width)
    if (thumb?.thumburl && (thumb.width ?? 0) > 0) url = thumb.thumburl
  }
  if (!url) throw new Error(`${m.id}: Commons gave no download address`)
  const res = await politeFetch(url)
  if (!res.ok) throw new Error(`${m.id}: download failed, HTTP ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  writeFileSync(path, buf)
  await new Promise(resolve => setTimeout(resolve, 1000))
  return buf
}

async function main(): Promise<void> {
  const list = (JSON.parse(readFileSync(LIST, 'utf8')) as { maps: SourceMap[] }).maps
  const problems = checkSourceList(list)
  if (problems.length > 0) throw new Error(`data/maps/maps.json:\n${problems.join('\n')}`)
  mkdirSync(CACHE, { recursive: true })
  mkdirSync(OUT, { recursive: true })
  const maps: MapEntry[] = []
  for (const m of list) {
    const info0 = await commonsInfo(m.file)
    if (!info0) throw new Error(`${m.id}: not found on Commons (${m.file}). Stopped.`)
    const license = info0.extmetadata?.LicenseShortName?.value ?? null
    if (license !== m.license) throw new Error(`${m.id}: Commons gives the license as "${license}", not "${m.license}". Stopped.`)
    const info = await sharp(await original(m, info0))
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 85, mozjpeg: true })
      .toFile(join(OUT, `${m.id}.jpg`))
    const entry = toEntry(m, { width: info.width, height: info.height })
    if (!entry) throw new Error(`${m.id}: could not make a catalog entry`)
    maps.push(entry)
    console.log(`${m.id}: ${info.width} x ${info.height}, ${(info.size / 1e6).toFixed(1)} MB`)
  }
  const catalog: MapCatalog = { version: 1, maps }
  writeFileSync(join(OUT, 'catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`)
  console.log(`Wrote ${maps.length} maps to ${OUT}`)
}

main().catch(e => {
  console.error((e as Error).message)
  process.exit(1)
})
