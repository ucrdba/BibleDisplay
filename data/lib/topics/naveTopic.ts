import type { TopicPoint } from '../../../src/shared/topics'
import { references } from '../dictionary/articleText'
import { DictionaryBuildError } from '../dictionary/swordLexicon'
import { PointWriter, unescape, type TopicOptions } from './pointText'

/** Left over beside a few of the source's links. */
const STRAY = '&amp;gt;'

/**
 * In the books of one chapter the source links only "Jude 1", always to verse 1, with the verses after the link:
 * <ref osisRef="Jude.1.1">Jude 1</ref>:14,15. Each verse gets a link of its own, to the verse that is printed.
 */
const mendShortBooks = (source: string) =>
  source.replace(/<ref osisRef="(Obad|Phlm|2John|3John|Jude)\.1\.1">([^<]*)<\/ref>:(\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*)/g, (_, book: string, name: string, verses: string) =>
    verses
      .split(',')
      .map((v, i) => {
        const [from, to] = v.split('-')
        return `<ref osisRef="${book}.1.${from}${to ? `-${book}.1.${to}` : ''}">${i === 0 ? `${name}:` : ''}${v}</ref>`
      })
      .join(','),
  )

/** Nave's TEI: each <lb/> starts a point, and a <list> after it holds the points under it. */
export function navePoints(source: string, { index, topic, onBadReference }: TopicOptions): TopicPoint[] {
  const out = new PointWriter()
  let link: { tag: string; text: string } | null = null
  let fresh = false
  for (const [token] of mendShortBooks(source.replaceAll(STRAY, '')).matchAll(/<[^>]*>|[^<]+/g)) {
    if (!token.startsWith('<')) {
      let text = unescape(token)
      if (link) link.text += text
      else {
        // The arrow only marks a new line.
        if (fresh) text = text.replace(/^\s*→\s*/, '')
        if (text.trim() !== '') fresh = false
        out.add(text)
      }
      continue
    }
    const name = /^<\/?(\w+)/.exec(token)?.[1]
    const closing = token.startsWith('</')
    if (name === 'lb') {
      out.start(false)
      fresh = true
    } else if (name === 'item') {
      if (!closing) out.start(true)
    } else if (name === 'ref') {
      if (!closing) link = { tag: token, text: '' }
      else if (link) {
        const text = link.text.replace(/\s+/g, ' ')
        const to = /\btarget="(?:Nave:)?([^"]*)"/.exec(link.tag)?.[1]
        if (to !== undefined) {
          const see = topic(unescape(to))
          out.add(see ? { see, text } : text)
        } else {
          // His "Jud" is Judges; Jude is written out.
          const { refs, target } = references(link.tag, text.replace(/^Jud(?= )/, 'Judges'), index)
          if (!refs) onBadReference?.(text, target)
          out.add(refs ? { refs, text } : text)
        }
        link = null
      }
    } else if (name !== 'entryFree' && name !== 'def' && name !== 'list') throw new DictionaryBuildError(`Unknown tag ${token}`)
  }
  return out.done()
}
