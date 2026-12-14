import { act } from 'react'
import { createRoot } from 'react-dom/client'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/** Runs a hook in a throwaway component; `current` is always what it last returned. */
export function renderHook<T>(hook: () => T): { current: T; unmount(): void } {
  const root = createRoot(document.createElement('div'))
  const result = { current: undefined as T, unmount: () => act(() => root.unmount()) }
  function Host() {
    result.current = hook()
    return null
  }
  act(() => root.render(<Host />))
  return result
}

/** Runs something, then lets pending promises and renders finish. */
export async function settle(action: () => unknown = () => {}): Promise<void> {
  await act(async () => {
    action()
    await new Promise(r => setTimeout(r, 0))
  })
}
