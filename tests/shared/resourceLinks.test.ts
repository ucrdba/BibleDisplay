import { describe, expect, it } from 'vitest'
import {
  DEFAULT_LINKS,
  fillLink,
  isWebAddress,
  linkProblem,
  MAX_LINKS,
  newLinkId,
  normalizeLinks,
  toChapterRef,
  unknownCodes,
  type ResourceLink,
} from '../../src/shared/resourceLinks'

const guzik = DEFAULT_LINKS.find(l => l.id === 'guzik')!
const chuck = DEFAULT_LINKS.find(l => l.id === 'chuck-smith')!
const at = (bookId: number, chapter: number) => ({ bookId, chapter })
const following = (url: string) => ({ url, follows: true })

describe('the ready-made links', () => {
  it('are Guzik and Chuck Smith, both following the passage', () => {
    expect(DEFAULT_LINKS.map(l => [l.name, l.follows])).toEqual([
      ['Guzik (Enduring Word)', true],
      ['Chuck Smith (Blue Letter Bible)', true],
    ])
  })

  it('open Enduring Word’s chapter pages', () => {
    expect(fillLink(guzik, at(43, 3))).toBe('https://enduringword.com/bible-commentary/john-3/')
    expect(fillLink(guzik, at(19, 23))).toBe('https://enduringword.com/bible-commentary/psalm-23/')
    expect(fillLink(guzik, at(46, 13))).toBe('https://enduringword.com/bible-commentary/1-corinthians-13/')
    expect(fillLink(guzik, at(22, 2))).toBe('https://enduringword.com/bible-commentary/song-of-solomon-2/')
    expect(fillLink(guzik, at(31, 1))).toBe('https://enduringword.com/bible-commentary/obadiah-1/')
  })

  it('open the Blue Letter Bible page that holds the chapter', () => {
    const page = (b: number, c: number) => fillLink(chuck, at(b, c)).replace('https://www.blueletterbible.org/Comm/smith_chuck/', '')
    expect(page(43, 3)).toBe('c2000_Jhn/Jhn_003.cfm')
    expect(page(43, 4)).toBe('c2000_Jhn/Jhn_003.cfm')
    expect(page(19, 23)).toBe('c2000_Psa/Psa_020.cfm')
    expect(page(1, 1)).toBe('c2000_Gen/Gen_001a.cfm')
    expect(page(49, 2)).toBe('c2000_Eph/Eph_002a.cfm')
    expect(page(2, 20)).toBe('c2000_Exd/Exd_019.cfm')
    expect(page(32, 2)).toBe('c2000_Oba/Oba_001.cfm')
    expect(page(37, 1)).toBe('c2000_Zep/Zep_001.cfm')
    expect(page(64, 1)).toBe('c2000_2Jo/2Jo_001.cfm')
    expect(page(40, 16)).toBe('c2000_Mat/Mat_016.cfm')
    expect(page(66, 22)).toBe('c2000_Rev/Rev_021.cfm')
  })
})

describe('fillLink', () => {
  it('fills each code for the chapter', () => {
    expect(fillLink(following('https://x.org/{book}/{chapter}.htm'), at(46, 13))).toBe('https://x.org/1-corinthians/13.htm')
    expect(fillLink(following('https://x.org/{chapter:3}'), at(43, 3))).toBe('https://x.org/003')
    expect(fillLink(following('https://x.org/?q={Book}+{chapter}'), at(46, 13))).toBe('https://x.org/?q=1%20Corinthians+13')
    expect(fillLink(following('https://x.org/{osis}.{chapter}'), at(46, 13))).toBe('https://x.org/1Cor.13')
  })

  it('leaves unknown codes as typed, and a fixed link alone', () => {
    expect(fillLink(following('https://x.org/{verse}/{book}'), at(43, 3))).toBe('https://x.org/{verse}/john')
    expect(fillLink({ url: ' https://x.org/{book} ', follows: false }, at(43, 3))).toBe('https://x.org/{book}')
  })
})

describe('checks', () => {
  it('accepts only http and https addresses with a host', () => {
    expect(isWebAddress('https://enduringword.com/')).toBe(true)
    expect(isWebAddress('HTTP://example.org')).toBe(true)
    for (const bad of ['javascript:alert(1)', 'file:///C:/x', 'ftp://x.org', 'https://', 'enduringword.com', '']) expect(isWebAddress(bad)).toBe(false)
  })

  it('names unknown codes', () => {
    expect(unknownCodes('https://x.org/{book}/{verse}/{chapter:3}/{Chapter}')).toEqual(['verse', 'Chapter'])
  })

  it('says what is wrong with a link', () => {
    expect(linkProblem({ name: 'Bible Hub', url: 'https://biblehub.com/' })).toBeNull()
    expect(linkProblem({ name: '  ', url: 'https://biblehub.com/' })).toBe('Give the link a name.')
    expect(linkProblem({ name: 'x'.repeat(41), url: 'https://biblehub.com/' })).toBe('A name can be up to 40 characters.')
    expect(linkProblem({ name: 'Hub', url: 'biblehub.com' })).toBe('The address must start with http:// or https://')
    expect(linkProblem({ name: 'Hub', url: `https://x.org/${'a'.repeat(500)}` })).toBe('An address can be up to 500 characters.')
  })
})

describe('normalizeLinks', () => {
  const good: ResourceLink = { id: 'hub', name: 'Bible Hub', url: 'https://biblehub.com/{book}/{chapter}.htm', follows: true }

  it('keeps good links, trimmed, and drops the rest', () => {
    expect(
      normalizeLinks([
        { ...good, name: ' Bible Hub ' },
        { ...good }, // the same id again
        { id: 'bad', name: 'Bad', url: 'javascript:alert(1)', follows: false },
        { id: 'x y', name: 'Spaces', url: 'https://x.org', follows: false },
        { id: 'nofollow', name: 'Plain', url: 'https://x.org' },
        'nonsense',
      ]),
    ).toEqual([good, { id: 'nofollow', name: 'Plain', url: 'https://x.org', follows: false }])
  })

  it('keeps at most 20, and reads anything else as no links', () => {
    const many = Array.from({ length: 25 }, (_, i) => ({ ...good, id: `l${i}` }))
    expect(normalizeLinks(many)).toHaveLength(MAX_LINKS)
    expect(normalizeLinks({ links: [] })).toEqual([])
  })
})

describe('toChapterRef and newLinkId', () => {
  it('reads a real chapter only', () => {
    expect(toChapterRef({ bookId: 43, chapter: 3 })).toEqual({ bookId: 43, chapter: 3 })
    for (const bad of [{ bookId: 43, chapter: 22 }, { bookId: 67, chapter: 1 }, { bookId: 43 }, null, 'John 3']) expect(toChapterRef(bad)).toBeNull()
  })

  it('makes different ids that normalizeLinks keeps', () => {
    const a = newLinkId()
    expect(a).not.toBe(newLinkId())
    expect(normalizeLinks([{ ...DEFAULT_LINKS[0], id: a }])[0].id).toBe(a)
  })
})
