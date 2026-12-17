const KEY_NAMES: Record<string, string> = {
  PageDown: 'Page Down',
  PageUp: 'Page Up',
  Escape: 'Esc',
  Control: 'Ctrl',
  ArrowDown: '↓',
  ArrowUp: '↑',
  ArrowLeft: '←',
  ArrowRight: '→',
  ' ': 'Space',
}

/** "Control+Enter" -> "Ctrl+Enter", "n" -> "N". */
export function keyLabel(key: string): string {
  return key
    .split('+')
    .map(k => KEY_NAMES[k] ?? (k.length === 1 ? k.toUpperCase() : k))
    .join('+')
}

// The functions below are passed to Playwright's page.evaluate, which sends their source text to the page: each must be
// self-contained (no imports, no helpers from this module, no outer variables).

/** Adds the arrow (and its styles) to the page, once. */
export function installPointer(): void {
  if (document.getElementById('video-pointer')) return
  const style = document.createElement('style')
  style.textContent = `
    #video-pointer { position: fixed; left: 0; top: 0; width: 28px; height: 28px; margin: -2px 0 0 -2px;
      filter: drop-shadow(0 2px 3px rgba(0,0,0,.45)); }
    .video-pointer__ring { position: fixed; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%;
      border: 3px solid rgba(255, 200, 40, .95); pointer-events: none; z-index: 2147483646;
      animation: video-ring .5s ease-out forwards; }
    @keyframes video-ring { from { transform: scale(.4); opacity: 1 } to { transform: scale(1.3); opacity: 0 } }
    #video-pointer-key { position: fixed; right: 24px; top: 24px; padding: 8px 16px; border-radius: 8px;
      background: rgba(20,20,20,.85); color: #fff; font: 600 26px 'Segoe UI', sans-serif; pointer-events: none;
      z-index: 2147483647; opacity: 0; transition: opacity .2s; }
  `
  document.head.appendChild(style)
  const el = document.createElement('div')
  el.id = 'video-pointer'
  el.style.pointerEvents = 'none'
  el.style.zIndex = '2147483647'
  el.style.transform = 'translate(960px, 540px)'
  el.innerHTML =
    '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M3 2 L3 20 L8 15.5 L11.5 22.5 L14.5 21 L11 14 L18 14 Z" ' +
    'fill="#fff" stroke="#111" stroke-width="1.5" stroke-linejoin="round"/></svg>'
  document.body.appendChild(el)
  const key = document.createElement('div')
  key.id = 'video-pointer-key'
  document.body.appendChild(key)
}

export function movePointer(a: { x: number; y: number; ms: number }): void {
  const el = document.getElementById('video-pointer')
  if (!el) return
  el.style.transition = `transform ${a.ms}ms cubic-bezier(.4, 0, .2, 1)`
  el.style.transform = `translate(${a.x}px, ${a.y}px)`
}

/** A ring that grows and fades where the arrow is. */
export function clickRing(): void {
  const el = document.getElementById('video-pointer')
  if (!el) return
  const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(el.style.transform)
  const ring = document.createElement('div')
  ring.className = 'video-pointer__ring'
  ring.style.left = `${m ? m[1] : 0}px`
  ring.style.top = `${m ? m[2] : 0}px`
  document.body.appendChild(ring)
  setTimeout(() => ring.remove(), 600)
}

/** Shows which key was pressed, top right, for a moment. */
export function showKey(label: string): void {
  const el = document.getElementById('video-pointer-key')
  if (!el) return
  el.textContent = label
  el.style.opacity = '1'
  const w = window as unknown as { __videoKeyTimer?: number }
  clearTimeout(w.__videoKeyTimer)
  w.__videoKeyTimer = window.setTimeout(() => (el.style.opacity = '0'), 1200)
}
