import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { besides, toTranslation, type ComparePrefs, type LoadedTranslation, type TranslationInfo } from '../../../shared/compare'
import type { Shown } from '../../../shared/presenting'

export interface TranslationsControl {
  /** All there are, for the menu. */
  infos: TranslationInfo[]
  /** The ticked ones, once every one of them has loaded; until then those shown before. */
  open: LoadedTranslation[]
  /** Puts the translations the class sees beside verses, or takes them away. */
  forClass(shown: Shown): Shown
}

/** The translations beside the KJV. Each is loaded whole when first ticked, so after that nothing has to wait. */
export function useTranslations(prefs: ComparePrefs): TranslationsControl {
  const [infos, setInfos] = useState<TranslationInfo[]>([])
  const [open, setOpen] = useState<LoadedTranslation[]>([])
  const loaded = useRef(new Map<string, LoadedTranslation>())
  const asked = useRef(0)

  useEffect(() => {
    window.bible.control.getTranslations().then(setInfos, e => console.error('The translations could not be listed:', e))
  }, [])

  const wanted = prefs.on ? infos.filter(i => prefs.ids.includes(i.id)) : []
  const wantedKey = wanted.map(i => i.id).join('|')
  useEffect(() => {
    const mine = ++asked.current
    const have = wanted.map(i => loaded.current.get(i.id))
    if (have.every(t => t !== undefined)) {
      setOpen(have as LoadedTranslation[])
      return
    }
    const load = async (info: TranslationInfo): Promise<LoadedTranslation> => {
      const before = loaded.current.get(info.id)
      if (before) return before
      try {
        const now = toTranslation(info, await window.bible.control.getTranslation(info.id))
        loaded.current.set(info.id, now)
        return now
      } catch (e) {
        // Not kept, so ticking it again tries again.
        console.error(`${info.name} could not be read:`, e)
        return { id: info.id, short: info.short, verses: null }
      }
    }
    void Promise.all(wanted.map(load)).then(all => mine === asked.current && setOpen(all))
  }, [wantedKey])

  const { classSees } = prefs
  const forClass = useCallback(
    ({ others: _, ...shown }: Shown): Shown => {
      if (!classSees || shown.map || shown.columns || shown.passages.length === 0) return shown
      const others = besides(open, shown.groups)
      return others.length > 0 ? { ...shown, others } : shown
    },
    [open, classSees],
  )
  return useMemo(() => ({ infos, open, forClass }), [infos, open, forClass])
}
