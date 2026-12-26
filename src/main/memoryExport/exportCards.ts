import type { LessonExportResult } from '../../shared/lessonExport'
import type { CardsRequest } from '../../shared/memory'
import { spanLabel } from '../../shared/parser'
import type { BibleDb } from '../bibleDb'
import { saveFile, type SaveFileDeps } from '../lessonExport/exportLesson'
import { cardRows } from './cards'
import { cardsDocx } from './cardsDocx'
import { cardsPdf } from './cardsPdf'

/** Asks where to save the cards, writes them (whole or not at all), then opens them if asked. */
export const exportCards = (request: CardsRequest, bible: Pick<BibleDb, 'getVerses'>, deps: SaveFileDeps): Promise<LessonExportResult> =>
  saveFile(
    'Memory verses',
    request,
    () => {
      const cards = request.verses.map(s => ({ reference: spanLabel(s), text: bible.getVerses(s).map(v => v.text).join(' ') }))
      if (cards.some(c => !c.text)) throw new Error('One of the verses is not in the Bible.')
      const rows = cardRows(cards)
      return request.format === 'pdf' ? cardsPdf(rows) : cardsDocx(rows)
    },
    deps,
  )
