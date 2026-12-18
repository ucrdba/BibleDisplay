// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { usePopouts } from '../../src/renderer/src/control/usePopouts'
import { emptyPopouts, openFlags } from '../../src/shared/popouts'
import { fakeControlApi } from '../helpers/fakeControlApi'
import { renderHook, settle } from '../helpers/renderHook'

describe('usePopouts', () => {
  it('reads which sections were popped out', async () => {
    fakeControlApi({ getPopouts: async () => ({ ...openFlags(emptyPopouts()), maps: true }) })
    const hook = renderHook(() => usePopouts())
    await settle()
    expect(hook.current.out.maps).toBe(true)
    expect(hook.current.out.commentary).toBe(false)
  })

  it('pops out, brings back, shows, and notes a window that failed', async () => {
    const api = fakeControlApi()
    const hook = renderHook(() => usePopouts())
    await settle()
    await settle(() => hook.current.popOut('strongs'))
    expect(hook.current.out.strongs).toBe(true)
    expect(api.setPopoutOpen).toHaveBeenLastCalledWith('strongs', true)
    await settle(() => hook.current.show('strongs'))
    expect(api.focusPopout).toHaveBeenCalledWith('strongs')
    await settle(() => hook.current.bringBack('strongs'))
    expect(hook.current.out.strongs).toBe(false)
    expect(api.setPopoutOpen).toHaveBeenLastCalledWith('strongs', false)
    await settle(() => hook.current.popOut('maps'))
    await settle(() => hook.current.failedToOpen('maps'))
    expect(hook.current.failed).toBe('maps')
    expect(hook.current.out.maps).toBe(false)
    await settle(() => hook.current.popOut('maps'))
    expect(hook.current.failed).toBeNull()
  })
})
