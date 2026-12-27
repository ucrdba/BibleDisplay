import type { VerseRef } from '../../../src/shared/pickerSelection'

export interface TranslationSource {
  id: string
  /** As it is called on the button and over its column. */
  short: string
  name: string
  /** Its place in the menu. */
  position: number
  copyright: string
  terms: string
  /** The folder of its USFM files in data/source/translations. */
  folder: string
  /** The verses of the KJV it does not have. */
  missing: string[]
  /** Verses it numbers differently: the KJV's number, then its own. */
  moved: [string, string][]
}

const NOT_IN_CRITICAL = [
  '40.17.21', '40.18.11', '40.23.14', '41.7.16', '41.9.44', '41.9.46', '41.11.26', '41.15.28',
  '42.17.36', '42.23.17', '43.5.4', '44.8.37', '44.15.34', '44.24.7', '44.28.29', '45.16.24',
]

/** The built-in translations, as downloaded from eBible.org on 2026-12-26. */
export const SOURCES: TranslationSource[] = [
  {
    id: 'asv',
    short: 'ASV',
    name: 'American Standard Version (1901)',
    position: 1,
    copyright: 'Public domain',
    terms: 'The American Standard Version of the Holy Bible is in the public domain. From eBible.org.',
    folder: 'eng-asv_usfm',
    missing: NOT_IN_CRITICAL,
    moved: [],
  },
  {
    id: 'web',
    short: 'World English',
    name: 'World English Bible Updated',
    position: 2,
    copyright: 'Public domain',
    terms: 'The World English Bible is in the public domain. "World English Bible" is a trademark of eBible.org. The text is unchanged.',
    folder: 'engwebp_usfm',
    missing: ['42.17.36', '44.8.37', '44.15.34', '44.24.7'],
    moved: [
      ['45.16.25', '45.14.24'],
      ['45.16.26', '45.14.25'],
      ['45.16.27', '45.14.26'],
    ],
  },
  {
    id: 'bsb',
    short: 'Berean',
    name: 'Berean Standard Bible',
    position: 3,
    copyright: 'Public domain',
    terms: 'The Berean Standard Bible is in the public domain. From eBible.org.',
    folder: 'engbsb_usfm',
    missing: NOT_IN_CRITICAL,
    moved: [],
  },
]

export const keyOf = (v: VerseRef) => `${v.bookId}.${v.chapter}.${v.verse}`
