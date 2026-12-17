import { validateVideoCatalog } from '../../src/shared/videos'

/** What a release is missing from videos/out: the catalog, a video's MP4 or captions, or its catalog entry. */
export function missingVideos(catalogText: string | null, files: string[], expected: string[]): string[] {
  if (catalogText === null) return ['catalog.json']
  let listed: Set<string>
  try {
    listed = new Set(validateVideoCatalog(JSON.parse(catalogText)).map(v => v.id))
  } catch {
    return ['catalog.json (unreadable)']
  }
  const have = new Set(files.map(f => f.toLowerCase()))
  const out: string[] = []
  for (const id of expected) {
    for (const ext of ['mp4', 'vtt']) if (!have.has(`${id}.${ext}`)) out.push(`${id}.${ext}`)
    if (!listed.has(id)) out.push(`${id} (not in catalog.json)`)
  }
  return out
}
