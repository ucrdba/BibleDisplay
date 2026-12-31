// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { HelpPanel } from '../../src/renderer/src/control/HelpPanel'
import { REGEX_EXAMPLES } from '../../src/shared/regexExamples'

describe('HelpPanel', () => {
  it('covers typing, shortcuts, lists, importing, and highlighting', () => {
    const out = renderToStaticMarkup(<HelpPanel version="0.1.0" onClose={() => {}} />)
    for (const text of ['Typing verses', 'gen 1.1', 'Keyboard shortcuts', 'Esc', 'F1', 'Ctrl+click', 'Shift+click', 'Add to lesson', 'Highlight', 'Blank', 'Save verse list', 'Save verse text', 'Print']) {
      expect(out).toContain(text)
    }
    expect(out).toContain('aria-label="Close help"')
  })

  it('explains the Browse picker', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Browse', 'Books', 'Chapters', 'Verses', 'Ctrl+click', 'Shift+click', 'Double-click a chapter']) {
      expect(out).toContain(text)
    }
  })

  it("explains Clear in the reading pane's right-click menu", () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    expect(out).toMatch(/Right-click[^<]*<strong>Clear<\/strong>/)
    expect(out).toContain('<strong>Add to Recent</strong>')
  })

  it('explains notes on verses and keeping a copy of them', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Notes on verses', 'Add note…', 'USB stick or OneDrive']) expect(out).toContain(text)
  })

  it('explains exporting the Bible', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Exporting the Bible', '<strong>Export…</strong>', 'Large print', 'PDF or plain text']) {
      expect(out).toContain(text)
    }
  })

  it('explains clearing the Recent list', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    expect(out).toContain('<strong>Clear list</strong> empties')
    expect(out).toContain('<strong>Save list…</strong> and <strong>Open list…</strong>')
  })

  it('explains verse lists with periods', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    expect(out).toContain('ps 23.1.3.4')
    expect(out).toContain('lk 1.1..5.7..')
  })

  it('shows the app version', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    expect(out).toContain('Bible Display — version 1.2.3')
  })

  it('explains ".." for the rest of a chapter', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Rest of a chapter', 'luke 1.18..', 'Luke 1:18-80', 'jn 3:16, 30..', 'luke 1..']) {
      expect(out).toContain(text)
    }
  })

  it('shows the copyright and license terms', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    expect(out).toContain('© 2026 Landmark Missionary Baptist Church of Banning CA')
    expect(out).toContain('may not be sold')
    expect(out).toContain('public domain')
  })

  it('explains search', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Search', 'Ctrl', 'All words', 'Exact phrase', 'Any word', 'Regex', '?still waters']) {
      expect(out).toContain(text)
    }
  })

  it('teaches regex searches with examples to use', () => {
    const host = document.createElement('div')
    host.innerHTML = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    expect([...host.querySelectorAll('h3')].map(h => h.textContent)).toContain('Regex searches, step by step')
    const codes = [...host.querySelectorAll('.help-table code')].map(c => c.textContent)
    for (const e of REGEX_EXAMPLES) expect(codes).toContain(e.pattern)
    expect(host.textContent).toContain('Invalid pattern')
  })

  it("explains showing Strong's on the display", () => {
    expect(renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)).toContain('Show on display')
  })

  it("explains Strong's lookups", () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    expect(out).toContain('Strong&#x27;s')
    expect(out).toContain('Click a word in the reading pane')
  })

  it('explains cross-references', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Cross-references', 'OpenBible.info', 'CC BY', 'votes', 'Show all']) expect(out).toContain(text)
  })

  it('explains the reading pane, the two looks and text style', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['<h3>Reading</h3>', 'Selected verses', 'Click a verse number', '<strong>Dark</strong>', '<h3>Text style</h3>', 'Display on']) {
      expect(out).toContain(text)
    }
  })

  it('explains presenting, and Blank for a short pause', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['<strong>Present</strong>', '<strong>Send to display</strong>', '<strong>Follow</strong>', 'For a short pause, use', 'private']) {
      expect(out).toContain(text)
    }
  })

  it('no longer mentions the old layout', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['live preview', 'right panel', 'Search tab', 'Hide settings']) expect(out).not.toContain(text)
  })

  it('explains maps and where their terms are', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['<h3>Maps</h3>', '<strong>For</strong>', '<strong>Open</strong>', '<strong>Show on display</strong>', 'MAPS-LICENSE.txt', 'Biblica', '1915']) {
      expect(out).toContain(text)
    }
  })

  it('explains listening to the Bible', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Listening to the Bible', 'Ctrl+Space', 'LibriVox', 'Michael Armenta', 'My recordings', 'Auto-continue', 'Genesis 01.mp3']) {
      expect(out).toContain(text)
    }
  })

  it('names the chapters the LibriVox reading leaves out', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    expect(out).toContain('leaves out Exodus 22, 2 Chronicles 4 and 8, and Job 14')
  })

  it('explains Settings and what a cross-reference click does', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['<h3>Settings</h3>', 'Show it instead', 'Add it to the selection', 'Select only that verse', 'Go on to the next chapter']) {
      expect(out).toContain(text)
    }
    expect(out).not.toContain('That never changes the selection or the display')
  })

  it('explains lessons', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of [
      '<h3>Lessons and the Recent list</h3>',
      'Add to lesson',
      'Lesson: The Exodus',
      'map: The Exodus and Conquest of Canaan',
      'old verse lists open as lessons',
      'Saving from the app keeps only the handout',
      'Page Down / Page Up step through a lesson while presenting',
      '<strong>Export…</strong> saves the lesson as a Word document or a PDF',
      'Include my notes',
      'Open it when saved',
    ]) {
      expect(out).toContain(text)
    }
    expect(out).not.toContain('Imported and Recent lists')
    expect(out).not.toContain('Import list…')
    expect(out).not.toContain('Copy AI prompt')
    expect(out).not.toContain('Paste lesson')
    expect(out).not.toContain('chatbot')
  })

  const vids = [
    { id: '00-overview', number: 0, title: 'Overview', seconds: 270, topics: [] },
    { id: '07-maps', number: 7, title: 'Bible maps', seconds: 118, topics: ['maps' as const] },
    { id: '11-lessons-build', number: 11, title: 'Lessons 1: building a lesson', seconds: 150, topics: ['lessons' as const] },
    { id: '13-lessons-teach', number: 13, title: 'Lessons 3: teaching from a lesson', seconds: 121, topics: ['lessons' as const] },
  ]

  it('lists the videos with their lengths near the top', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" videos={vids} onClose={() => {}} />)
    expect(out.indexOf('Videos')).toBeLessThan(out.indexOf('The window'))
    for (const text of ['Overview', '4:30', 'Bible maps', '1:58', 'Lessons 3: teaching from a lesson', '2:01']) expect(out).toContain(text)
  })

  it('links Help sections to their videos', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" videos={vids} onClose={() => {}} />)
    expect(out).toContain('aria-label="Watch how: Bible maps"')
    expect(out).toContain('aria-label="Watch how: Lessons 1: building a lesson"')
    expect(out).toContain('aria-label="Watch how: Lessons 3: teaching from a lesson"')
    expect(out).not.toContain('Watch how: Overview')
  })

  it('says when this copy has no videos, and shows no Watch how links', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    expect(out).toContain('Videos aren&#x27;t included in this copy.')
    expect(out).not.toContain('Watch how')
  })

  it('explains the Commentary section, online resources and resizable columns', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of [
      '<h3>Commentary</h3>',
      'Jamieson, Fausset and Brown',
      'Matthew Henry',
      '<strong>Online resources</strong>',
      'Drag the edge',
      'COMMENTARY-SOURCES.txt',
    ]) {
      expect(out).toContain(text)
    }
  })

  it('explains pop-out windows', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Pop-out windows', '\u29c9', 'In its own window', 'Bring back', 'monitor or projector']) {
      expect(out).toContain(text)
    }
  })

  it('explains playing from a verse and correcting its start', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    expect(out).toContain('Play from verse 16')
    expect(out).toContain('Verse 16 starts here')
    expect(out).toContain('npm run own-verse-times')
  })

  it('has its own topic for starting the audio on a verse, with a warning about how long the verse times take', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of [
      '<h3>Starting the audio on a verse</h3>',
      'When a verse starts in the wrong place',
      'Use the automatic time',
      'Find verse times…',
      'Caution — this takes a long time.',
      'overnight on most laptops',
      'about 250 MB',
      'Carry on finding verse times',
      'Bible Display verse times.json',
      'Sharing with other teachers',
      'not its date',
      'npm run own-verse-times',
    ]) {
      expect(out).toContain(text)
    }
    expect(out.indexOf('<h3>Listening to the Bible</h3>')).toBeLessThan(out.indexOf('<h3>Starting the audio on a verse</h3>'))
  })

  it('explains the Bible dictionary', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Bible dictionary', 'Look up', 'Hitchcock', 'DICTIONARY-SOURCES.txt']) expect(out).toContain(text)
  })

  it('explains Topics', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['<h3>Topics</h3>', 'Nave', 'Torrey', 'Subjects for', 'TOPICS-SOURCES.txt']) expect(out).toContain(text)
  })

  it('names My Work, and no longer its old name', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    expect(out).toContain('Browse, Search and My Work')
    expect(out).not.toContain('The videos call it Lists')
  })

  it('explains rolling up a column', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Roll up all', 'Open again']) expect(out).toContain(text)
  })

  it('explains the teacher view', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Teacher view', 'My note', 'Set when class ends', '<kbd>/</kbd>']) expect(out).toContain(text)
  })

  it('explains the harmony of the Gospels', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Harmony of the Gospels', 'Show in harmony', 'Next event', 'A. T. Robertson']) expect(out).toContain(text)
  })

  it('explains memory verses', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Memory verses', 'Add these verses', 'Hide more', 'I knew it', 'Practice with the class', 'Print cards…']) expect(out).toContain(text)
  })

  it('explains the yearly reading plan', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Yearly reading plan', 'Start plan', 'Move the unread days to start today', 'Edit plan…', 'Print plan…']) expect(out).toContain(text)
  })

  it('explains student handouts', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Student handouts', 'Suggest blanks', 'Leave whole', 'Save answer sheet…']) expect(out).toContain(text)
  })

  it('explains moving the Study sections', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['drag a section by its name', 'Move up', 'Put sections back in the usual order']) expect(out).toContain(text)
  })
})
