import { describe, expect, it } from 'vitest'
import { bookById } from '../../src/shared/books'
import {
  broughtInText, checkSpan, cleanNoteText, covers, NOTE_MAX, noteCounts, notesFileText, notesFor, passageFor,
  readNotesText, sameNoteKey, searchNotes, sortNotes, type VerseNote,
} from '../../src/shared/notes'
import type { BibleIndex, VerseSpan } from '../../src/shared/types'

/** Every chapter has 40 verses. */
const index: BibleIndex = { verseCount: (b, c) => (c <= bookById(b).chapters ? 40 : 0) }
const span = (bookId: number, startChapter: number, startVerse: number, endChapter = startChapter, endVerse = startVerse): VerseSpan => ({
  bookId, startChapter, startVerse, endChapter, endVerse,
})
let id = 0
const note = (s: VerseSpan, text = 'x'): VerseNote => ({ id: ++id, span: s, text, createdAt: '', changedAt: '' })
const at = (chapter: number, verse: number, bookId = 43) => ({ bookId, chapter, verse })

describe('checking', () => {
  it('takes only real passages', () => {
    expect(checkSpan({ ...span(43, 3, 1, 4, 2), extra: 1 }, index)).toEqual(span(43, 3, 1, 4, 2))
    for (const bad of [null, 'John', {}, span(0, 1, 1), span(67, 1, 1), span(43, 22, 1), span(43, 3, 41), span(43, 3, 5, 3, 4), span(43, 4, 1, 3, 1), span(43, 3, 1.5)]) {
      expect(checkSpan(bad, index)).toBeNull()
    }
  })
  it('keeps text as typed with plain line ends, and refuses blank or overlong text', () => {
    expect(cleanNoteText('a\r\n b \rc\n')).toBe('a\n b \nc\n')
    expect(cleanNoteText('x'.repeat(NOTE_MAX))).toHaveLength(NOTE_MAX)
    for (const bad of [' \n ', 5, null, 'x'.repeat(NOTE_MAX + 1)]) expect(cleanNoteText(bad)).toBeNull()
  })
})

describe('which notes', () => {
  it('covers the passage and not its neighbours, over chapters too', () => {
    const s = span(43, 3, 35, 4, 2)
    expect([at(3, 35), at(3, 40), at(4, 1), at(4, 2)].every(v => covers(s, v))).toBe(true)
    expect([at(3, 34), at(4, 3), at(3, 35, 42)].some(v => covers(s, v))).toBe(false)
  })
  it('sorts in Bible order, shorter first, then oldest first', () => {
    const [a, b, c, d] = [note(span(43, 3, 1, 3, 8)), note(span(43, 3, 1)), note(span(43, 3, 1)), note(span(1, 1, 1))]
    expect(sortNotes([a, c, b, d])).toEqual([d, b, c, a])
    expect(notesFor([a, c, b, d], at(3, 1))).toEqual([b, c, a])
    expect(notesFor([a, c, b, d], at(3, 8))).toEqual([a])
  })
  it('uses the selected passage that has the verse, or the verse', () => {
    const selected = [{ ...span(43, 3, 1, 3, 8), whole: false }]
    expect(passageFor(selected, at(3, 5))).toEqual(span(43, 3, 1, 3, 8))
    expect(passageFor(selected, at(3, 9))).toEqual(span(43, 3, 9))
  })
  it('counts notes at the verse where they start', () => {
    expect([...noteCounts([note(span(43, 3, 1, 3, 8)), note(span(43, 3, 1)), note(span(43, 3, 2))])]).toEqual([['43.3.1', 2], ['43.3.2', 1]])
  })
  it('searches the text and the passage, ignoring case', () => {
    const [a, b] = [note(span(43, 3, 16), 'God so LOVED'), note(span(1, 1, 1), 'light')]
    expect(searchNotes([a, b], ' loved ')).toEqual([a])
    expect(searchNotes([a, b], 'genesis')).toEqual([b])
    expect(searchNotes([a, b], '')).toEqual([a, b])
  })
})

describe('the file', () => {
  const texts = ['one\n\nthree', '> quoted\n  indented', 'John 3:16', 'ἀγάπη חֶסֶד', 'ends with a gap\n\nx']
  it('reads back what it wrote', () => {
    const notes = texts.map((t, i) => note(span(43, 3, i + 1, 4, 2), t))
    const file = readNotesText(notesFileText(notes), index)!
    expect(file.unreadable).toEqual([])
    expect(file.notes).toEqual(notes.map(n => ({ span: n.span, text: n.text })))
  })
  it('is easy to read', () => {
    expect(notesFileText([note(span(43, 3, 1, 3, 8), 'a\n\nb')])).toBe('Bible Display notes\n\nJohn 3:1-8\n> a\n>\n> b\n')
  })
  it('reads Windows line ends and names what it cannot read', () => {
    const file = readNotesText('\r\nBible Display notes\r\n\r\nJohn 99:1\r\n> lost\r\n\r\nJohn 3:16\r\n> kept\r\n\r\nJohn 3:17\r\n', index)!
    expect(file.notes).toEqual([{ span: span(43, 3, 16), text: 'kept' }])
    expect(file.unreadable).toEqual(['John 99:1', 'John 3:17'])
  })
  it('refuses another kind of file', () => {
    expect(readNotesText('Lesson: Love\nJohn 3:16\n> hi', index)).toBeNull()
    expect(readNotesText('', index)).toBeNull()
  })
  it('compares notes without spaces at line ends or blank lines at the end', () => {
    const s = span(43, 3, 16)
    expect(sameNoteKey({ span: s, text: 'a  \nb\n\n' })).toBe(sameNoteKey({ span: s, text: 'a\nb' }))
    expect(sameNoteKey({ span: s, text: ' a' })).not.toBe(sameNoteKey({ span: s, text: 'a' }))
  })
  it('says what was brought in', () => {
    expect(broughtInText({ kind: 'ok', added: 12, already: 30, unreadable: [] })).toBe('Added 12 notes. 30 were already here.')
    expect(broughtInText({ kind: 'ok', added: 1, already: 1, unreadable: [] })).toBe('Added 1 note. 1 was already here.')
    expect(broughtInText({ kind: 'ok', added: 0, already: 0, unreadable: ['a', 'b', 'c', 'd'] })).toBe('Added 0 notes. 4 could not be read: a, b, c…')
  })
})
