import { useCallback, useEffect, useState } from 'react'
import type { ResourceLink } from '../../../shared/resourceLinks'

/** The saved online resource links. save() shows the new list at once and keeps what the main process saved. */
export function useLinks(): { links: ResourceLink[]; save(links: ResourceLink[]): void } {
  const [links, setLinks] = useState<ResourceLink[]>([])

  useEffect(() => {
    let live = true
    window.bible.control.getLinks().then(
      l => live && setLinks(l),
      e => console.error('Could not read the online resources', e),
    )
    return () => {
      live = false
    }
  }, [])

  const save = useCallback((next: ResourceLink[]) => {
    setLinks(next)
    window.bible.control.setLinks(next).then(setLinks, () => {
      // The save failed: show what is really saved, not the list that was not.
      window.bible.control.getLinks().then(setLinks, () => {})
    })
  }, [])

  return { links, save }
}
