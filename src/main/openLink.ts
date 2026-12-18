import { fillLink, isWebAddress, toChapterRef, type OpenLinkResult, type ResourceLink } from '../shared/resourceLinks'

/**
 * Opens a saved link in the web browser. The window names only the link's id and a chapter; the address comes from the
 * saved link, and only http(s) addresses are opened.
 */
export async function openLink(
  links: ResourceLink[],
  id: unknown,
  chapter: unknown,
  open: (url: string) => Promise<void>,
): Promise<OpenLinkResult> {
  const link = typeof id === 'string' ? links.find(l => l.id === id) : undefined
  if (!link) return { ok: false, error: 'That link is no longer saved.' }
  const at = toChapterRef(chapter)
  if (link.follows && !at) return { ok: false, error: 'No chapter to open.' }
  const url = at ? fillLink(link, at) : link.url.trim()
  if (!isWebAddress(url)) return { ok: false, error: 'The address must start with http:// or https://' }
  try {
    await open(url)
    return { ok: true }
  } catch {
    return { ok: false, error: 'Could not open the link.' }
  }
}
