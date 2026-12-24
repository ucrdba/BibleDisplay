// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import { THEMES } from '../../src/shared/theme'
import { settle } from '../helpers/renderHook'
import { all, button, click, closeStudyWindow, dragWord, find, marked, openStudyWindow, passages, press, show, title, type, VERSE_BOX } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const hit = { bookId: 19, chapter: 23, verse: 2, text: 'still waters', marks: [] }
  const state = { status: 'done', total: 1, hits: [hit], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

describe('reading', () => {
  it('reopens the last chapter with nothing selected', async () => {
    await openStudyWindow({ getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, chapter: { bookId: 43, chapter: 3 } }) })
    expect(title()).toBe('John 3')
    expect(marked()).toEqual([])
  })

  it('opens the chapter of a typed verse, marks it, and remembers the chapter', async () => {
    const api = await openStudyWindow()
    await show('jn 3:16')
    expect(title()).toBe('John 3')
    expect(all('[data-verse-key]').length).toBeGreaterThanOrEqual(40)
    expect(marked()).toEqual(['43.3.16'])
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ chapter: { bookId: 43, chapter: 3 } }))
    expect(api.addRecent).toHaveBeenCalledWith('jn 3:16')
  })

  it('moves between chapters without changing the selection', async () => {
    await openStudyWindow()
    await show('jn 3:16')
    await click(button('Next chapter'))
    expect(title()).toBe('John 4')
    expect(passages()).toEqual(['John 3:16'])
    await click(button('Go to John 3:16'))
    expect(title()).toBe('John 3')
  })

  it('leaves the chapter open when a passage is removed or Esc clears everything', async () => {
    await openStudyWindow()
    await show('jn 3:16, ps 23')
    await click(button('Remove John 3:16'))
    expect(passages()).toEqual(['Psalms 23'])
    expect(title()).toBe('John 3')
    await press('Escape')
    expect(passages()).toEqual([])
    expect(find<HTMLInputElement>(VERSE_BOX)!.value).toBe('')
    expect(title()).toBe('John 3')
  })

  it('goes back to Chapter view when a chapter is opened', async () => {
    await openStudyWindow()
    await show('jn 3:16')
    await click(button('Selected verses'))
    expect(title()).toBe('Selected verses')
    await click(button('Next chapter'))
    expect(title()).toBe('John 4')
  })

  it('changes the reading size with Ctrl + and Ctrl -, not the display', async () => {
    const api = await openStudyWindow()
    await press('=', { ctrlKey: true })
    expect(find('.reading')!.style.fontSize).toBe('20px')
    expect(api.setStyles).not.toHaveBeenCalled()
  })
})

describe('finding verses', () => {
  it('reads a book or chapter clicked in Browse without selecting it', async () => {
    await openStudyWindow()
    await show('jn 3:16')
    await click(find('[data-book="19"]'))
    expect(title()).toBe('Psalms 1')
    await click(find('[data-chapter="23"]'))
    expect(title()).toBe('Psalms 23')
    expect(passages()).toEqual(['John 3:16'])
  })

  it('selects verses in Browse and by verse number, with one shared Shift anchor', async () => {
    await openStudyWindow()
    await show('jn 3:1')
    await click(find('[data-verse="16"]'))
    await click(find('[data-number="43.3.18"]'), { shiftKey: true })
    expect(passages()).toEqual(['John 3:16-18'])
    expect(find<HTMLInputElement>(VERSE_BOX)!.value).toBe('Joh 3:16-18')
  })

  it('stays in the open chapter while adding verses', async () => {
    await openStudyWindow()
    await show('jn 3:16')
    await click(find('[data-book="19"]'))
    await click(find('[data-verse="2"]'), { ctrlKey: true })
    expect(passages()).toEqual(['John 3:16', 'Psalms 1:2'])
    expect(title()).toBe('Psalms 1')
  })

  it('selects a whole chapter with a double-click', async () => {
    await openStudyWindow()
    await settle(() => find('[data-chapter="2"]')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
    expect(passages()).toEqual(['Genesis 2'])
  })

  it('opens a search result in its chapter', async () => {
    await openStudyWindow()
    await click(find('.search-hit'))
    expect(title()).toBe('Psalms 23')
    expect(marked()).toEqual(['19.23.2'])
  })

  it('keeps the selection and says so when verses cannot be loaded', async () => {
    const api = await openStudyWindow()
    await show('jn 3:16')
    api.loadGroups.mockRejectedValueOnce(new Error('disk gone'))
    await show('ps 23')
    expect(passages()).toEqual(['John 3:16'])
    expect(find('[role="alert"]')!.textContent).toContain('disk gone')
  })
})

describe('appearance', () => {
  it('switches the whole window, but not the display, between Light and Dark and remembers it', async () => {
    const api = await openStudyWindow()
    const root = find('.control')!
    expect(root.style.getPropertyValue('--panel')).toBe(THEMES.light.panel)
    await click(button('Dark'))
    expect(root.style.getPropertyValue('--panel')).toBe(THEMES.dark.panel)
    expect(root.style.colorScheme).toBe('dark')
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ theme: 'dark' }))
    expect(api.setStyles).not.toHaveBeenCalled()
    expect(button('Light')).toBeDefined()
  })

  it('keeps reading text and display text separate', async () => {
    const api = await openStudyWindow()
    await click(button('Text style'))
    await type('.text-style input[type="number"]', '24')
    await click(find('.text-style input[type="checkbox"]'))
    expect(find('.reading')!.style.fontSize).toBe('24px')
    expect(find('.reading__number')).toBeNull()
    expect(api.setStyles).not.toHaveBeenCalled()

    api.setStudyPrefs.mockClear()
    await click(button('Display'))
    await click(button('Bigger'))
    expect(api.setStyles).toHaveBeenCalled()
    expect(api.setStudyPrefs).not.toHaveBeenCalled()
    expect(find('.text-style')!.textContent).toContain('Display on')
  })
})

describe('columns and sections', () => {
  it('folds and remembers each one', async () => {
    const api = await openStudyWindow()
    await click(button('Hide Find'))
    expect(find('[aria-label="Browse"]')).toBeNull()
    expect(api.setPanelCollapsed).toHaveBeenCalledWith('find', true)
    await click(button('Show Find'))
    await click(button('\u25be Browse'))
    expect(find('[data-book]')).toBeNull()
    expect(api.setPanelCollapsed).toHaveBeenCalledWith('browse', true)
  })

  it('opens a folded column and section for Ctrl+F and for ?words', async () => {
    await openStudyWindow({ getPanelCollapsed: async () => true })
    expect(find('.search__input')).toBeNull()
    await press('f', { ctrlKey: true })
    expect(find('.search__input')).not.toBeNull()
    await type(VERSE_BOX, '?still waters')
    await click(button('Show'))
    expect(find<HTMLInputElement>('.search__input')!.value).toBe('still waters')
  })

  it('closes only the Text style window on Esc', async () => {
    await openStudyWindow()
    await show('jn 3:16')
    await click(button('Text style'))
    expect(find('[aria-label="Text style"]')).not.toBeNull()
    await press('Escape')
    expect(find('[aria-label="Text style"]')).toBeNull()
    expect(passages()).toEqual(['John 3:16'])
  })
})

describe('Ctrl+C', () => {
  const copy = async () => {
    const setData = vi.fn()
    const e = Object.assign(new Event('copy', { bubbles: true, cancelable: true }), { clipboardData: { setData } })
    await settle(() => (document.activeElement ?? document.body).dispatchEvent(e))
    return setData
  }

  it('copies the selected verses, but leaves a text box alone', async () => {
    await openStudyWindow()
    await show('jn 3:16')
    find<HTMLInputElement>(VERSE_BOX)!.focus()
    expect(await copy()).not.toHaveBeenCalled()
    find<HTMLInputElement>(VERSE_BOX)!.blur()
    expect(await copy()).toHaveBeenCalledWith('text/plain', expect.stringMatching(/^John 3:16\r\n16 /))
  })

  it('does nothing with no verses selected', async () => {
    await openStudyWindow()
    expect(await copy()).not.toHaveBeenCalled()
  })
})

describe('the right-click menu', () => {
  it('closes on Esc with nothing selected, and nothing else changes', async () => {
    await openStudyWindow()
    await type(VERSE_BOX, 'jn 3:16')
    await settle(() => find('.reading-pane__scroll')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))
    expect(find('[role="menu"]')).not.toBeNull()
    await press('Escape')
    expect(find('[role="menu"]')).toBeNull()
    expect(find<HTMLInputElement>(VERSE_BOX)!.value).toBe('jn 3:16')
  })
})

describe('fixes after review', () => {
  it('forgets dragged words when the chapter changes', async () => {
    await openStudyWindow()
    await show('jn 3:16')
    await dragWord('43.3.16')
    expect(button('Apply color')).toBeDefined()
    await click(button('Next chapter'))
    expect(title()).toBe('John 4')
    expect(button('Apply color')).toBeUndefined()
  })

  it('forgets dragged words when the view changes', async () => {
    await openStudyWindow()
    await show('jn 3:16')
    await dragWord('43.3.16')
    await click(button('Selected verses'))
    expect(button('Apply color')).toBeUndefined()
  })

  describe('Browse in the Selected verses view', () => {
    const scrolled: (string | undefined)[] = []
    const original = Element.prototype.scrollIntoView
    beforeEach(() => {
      scrolled.length = 0
      Element.prototype.scrollIntoView = function (this: Element) {
        scrolled.push((this as HTMLElement).dataset.verseKey)
      }
    })
    afterEach(() => {
      Element.prototype.scrollIntoView = original
    })

    it('scrolls to a verse once the selection has loaded', async () => {
      const api = await openStudyWindow()
      await show('jn 3:16')
      await click(button('Selected verses'))
      scrolled.length = 0
      // The new verses arrive some time after the click.
      let release = () => {}
      const gate = new Promise<void>(r => (release = r))
      const real = api.loadGroups.getMockImplementation()!
      api.loadGroups.mockImplementationOnce(async groups => (await gate, real(groups)))
      await click(find('[data-verse="18"]'), { ctrlKey: true })
      expect(scrolled).not.toContain('43.3.18')
      release()
      await settle()
      expect(scrolled).toContain('43.3.18')
    })

    it('leaves no scroll waiting when the verses cannot be loaded', async () => {
      const api = await openStudyWindow()
      await show('jn 3:16')
      await click(button('Selected verses'))
      scrolled.length = 0
      api.loadGroups.mockRejectedValueOnce(new Error('disk gone'))
      await click(find('[data-verse="18"]'), { ctrlKey: true })
      expect(scrolled).not.toContain('43.3.18')
      await click(find('[data-verse="20"]'), { ctrlKey: true })
      expect(scrolled).not.toContain('43.3.18')
    })
  })

  it('scrolls only the Browse lists, never the columns around them', async () => {
    const wide = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const list = this.classList.contains('browse__list')
      return (list ? new DOMRect(0, 0, 100, 100) : new DOMRect(0, 500, 100, 20)) as DOMRect
    })
    const ancestors: Element[] = []
    const original = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function (this: Element) {
      if (this.closest('.browse__list')) ancestors.push(this)
    }
    try {
      await openStudyWindow()
      await show('ps 23:4')
      expect(ancestors).toEqual([])
      expect(find('[data-chapter="23"]')!.closest('.browse__list')!.scrollTop).toBeGreaterThan(0)
    } finally {
      Element.prototype.scrollIntoView = original
      wide.mockRestore()
    }
  })
})
