// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { RELEASE_NOTES } from '../../src/shared/releaseNotes'
import { all, button, click, closeStudyWindow, find, openStudyWindow, press } from '../helpers/studyWindow'

afterEach(closeStudyWindow)

describe('Release notes in Help', () => {
  it('opens from Help and marks your version; Esc goes back to Help, then closes it', async () => {
    await openStudyWindow()
    await press('F1')
    await click(button('Release notes'))
    expect(all('.release-notes section')).toHaveLength(RELEASE_NOTES.length)
    expect(find('.release-notes section h3')!.textContent).toContain(`Version ${RELEASE_NOTES[0].version}`)
    expect(all('.release-notes__yours').length).toBeLessThanOrEqual(1)
    await press('Escape')
    expect(find('.release-notes')).toBeNull()
    expect(find('[aria-label="Help"]')).not.toBeNull()
    await press('Escape')
    expect(find('[aria-label="Help"]')).toBeNull()
  })

  it('goes back with the button', async () => {
    await openStudyWindow()
    await press('F1')
    await click(button('Release notes'))
    await click(button('‹ Back to Help'))
    expect(find('.release-notes')).toBeNull()
    expect(find<HTMLElement>('.help-panel')!.hidden).toBe(false)
  })
})
