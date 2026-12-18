import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import type { LessonDoc } from '../../src/main/lessonExport/lessonDoc'
import { lessonDocx } from '../../src/main/lessonExport/lessonDocx'

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10])

const DOC: LessonDoc = {
  title: 'Shepherds',
  blocks: [
    { kind: 'note', text: 'Pray first.\nThen sing.' },
    { kind: 'heading', level: 1, text: 'Psalms 23:1-2' },
    { kind: 'heading', level: 2, text: 'Psalms 23:1' },
    { kind: 'verses', verses: [{ number: '1', text: 'The LORD is my shepherd; I shall not want.' }] },
    { kind: 'picture', picture: { jpeg: JPEG, width: 800, height: 600 } },
    { kind: 'credit', text: 'Map: G. A. Smith' },
    { kind: 'missing' },
  ],
}

async function unzip(doc: LessonDoc) {
  const files = unzipSync(new Uint8Array(await lessonDocx(doc)))
  return { xml: strFromU8(files['word/document.xml']), names: Object.keys(files) }
}

describe('lessonDocx', () => {
  it('writes a Word file with the title, headings, verse, notes, credit and not found', async () => {
    const { xml } = await unzip(DOC)
    for (const s of ['Shepherds', 'Psalms 23:1-2', 'The LORD is my shepherd; I shall not want.', 'Pray first.', 'Then sing.', 'Map: G. A. Smith', '(not found)']) {
      expect(xml).toContain(s)
    }
    expect(xml).toContain('w:val="Title"')
    expect(xml).toContain('w:val="Heading1"')
    expect(xml).toContain('w:val="Heading2"')
  })

  it('makes the pages US Letter', async () => {
    const { xml } = await unzip(DOC)
    expect(xml).toContain('w:w="12240"')
    expect(xml).toContain('w:h="15840"')
  })

  it('keeps each picture in the file', async () => {
    const { names } = await unzip(DOC)
    expect(names.filter(n => n.startsWith('word/media/'))).toHaveLength(1)
  })
})
