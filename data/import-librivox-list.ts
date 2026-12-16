// Writes resources/audio/librivox-files.json: the 127 LibriVox files, their sizes and the chapters in each.
import { mkdirSync, writeFileSync } from 'node:fs'
import { checkLibrivoxList, type LibrivoxList } from '../src/shared/audioTimings'
import { sectionChapters } from './lib/audio/sections'

const PROJECT = 10501
const ITEM = 'bible_kjv_complete_2001_librivox'
const HEADERS = { 'User-Agent': 'audio-import-script/1.0' }

interface Section { section_number: string; title: string; listen_url: string }

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: HEADERS })
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  return (await res.json()) as T
}

async function main() {
  const book = await getJson<{ books: { sections: Section[] }[] }>(
    `https://librivox.org/api/feed/audiobooks/?id=${PROJECT}&format=json&extended=1`,
  )
  const meta = await getJson<{ files: { name: string; size: string }[] }>(`https://archive.org/metadata/${ITEM}`)
  const sizes = new Map(meta.files.map(f => [f.name, Number(f.size)]))
  const sections = [...book.books[0].sections].sort((a, b) => Number(a.section_number) - Number(b.section_number))
  const list: LibrivoxList = {
    item: ITEM,
    files: sections.map(s => {
      const name = decodeURIComponent(s.listen_url.split('/').at(-1)!)
      const chapters = sectionChapters(name, s.title)
      if (!chapters) throw new Error(`Cannot read the section title "${s.title}"`)
      return { name, size: sizes.get(name) ?? 0, title: s.title, chapters }
    }),
  }
  const problems = checkLibrivoxList(list)
  if (problems.length > 0) {
    console.error(problems.join('\n'))
    process.exit(1)
  }
  mkdirSync('resources/audio', { recursive: true })
  writeFileSync('resources/audio/librivox-files.json', JSON.stringify(list, null, 1) + '\n')
  const bytes = list.files.reduce((n, f) => n + f.size, 0)
  console.log(`Wrote ${list.files.length} files, ${bytes.toLocaleString('en-US')} bytes.`)
}

main().catch(e => {
  console.error((e as Error).message)
  process.exit(1)
})
