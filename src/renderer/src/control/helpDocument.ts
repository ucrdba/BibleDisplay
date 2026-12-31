const CSS = `
  body { margin: 0; color: #000; background: #fff; font: 10.5pt/1.42 "Segoe UI", Arial, sans-serif; }
  h1 { margin: 0 0 4pt; font-size: 22pt; }
  h2 { margin: 18pt 0 6pt; font-size: 15pt; border-bottom: 1px solid #999; break-after: avoid; }
  h3 { margin: 12pt 0 4pt; font-size: 12pt; break-after: avoid; }
  p, ul, ol { margin: 5pt 0; orphans: 2; widows: 2; }
  li { margin: 3pt 0; }
  .muted { color: #444; font-size: 9.5pt; }
  .contents { margin: 14pt 0; break-after: page; }
  .contents b { font-size: 13pt; }
  .contents ul { columns: 2; list-style: none; padding: 0; }
  .contents li { margin: 0 0 6pt; break-inside: avoid; }
  .contents a { color: #0b4a9e; text-decoration: none; }
  .help-caution { padding: 6pt 9pt; border-left: 3pt solid #b00020; break-inside: avoid; }
  code, kbd { font-family: Consolas, monospace; font-size: 10pt; }
  kbd { padding: 0 3pt; border: 1px solid #888; border-radius: 3px; }
  table { width: 100%; border-collapse: collapse; }
  p:has(+ table) { break-after: avoid; }
  tr { break-inside: avoid; }
  th, td { padding: 3pt 9pt 3pt 0; border-bottom: 1px solid #bbb; text-align: left; vertical-align: top; }
  td code { overflow-wrap: anywhere; }
`

/**
 * The Help window's own words as a page to print: a title, a contents list, then every topic.
 * What only works in the app (buttons, videos) is left out.
 */
export function helpDocument(panel: HTMLElement): string {
  const doc = document.implementation.createHTMLDocument('Bible Display Help')
  const style = doc.createElement('style')
  style.textContent = CSS
  doc.head.append(style)
  doc.documentElement.lang = 'en'

  const copy = doc.importNode(panel, true)
  copy.querySelectorAll('[data-screen-only], .watch-how, button').forEach(e => e.remove())
  // One title, then topics, then their parts: a PDF program lists them as bookmarks.
  const contents = doc.createElement('div')
  contents.className = 'contents'
  const label = doc.createElement('b')
  label.textContent = 'Contents'
  const list = doc.createElement('ul')
  contents.append(label, list)
  const retitle = (from: string, to: string) =>
    [...copy.querySelectorAll(from)].map(old => {
      const h = doc.createElement(to)
      h.append(...old.childNodes)
      old.replaceWith(h)
      return h
    })
  const [title] = retitle('h2', 'h1')
  if (title) title.textContent = 'Bible Display Help'
  const topics = retitle('h3', 'h2')
  retitle('h4', 'h3')
  topics.forEach((h, i) => {
    h.id = `topic-${i + 1}`
    const link = doc.createElement('a')
    link.href = `#${h.id}`
    link.textContent = h.textContent
    const item = doc.createElement('li')
    item.append(link)
    list.append(item)
  })
  topics[0]?.before(contents)
  doc.body.append(...copy.childNodes)
  return '<!DOCTYPE html>' + doc.documentElement.outerHTML
}
