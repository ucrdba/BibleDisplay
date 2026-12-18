const MARK = 'data-popout-style'

/** Copies the page's stylesheets into another window's document, and keeps them in step (Vite swaps them in development). */
export function copyStyles(from: Document, to: Document): () => void {
  const sync = () => {
    to.head.querySelectorAll(`[${MARK}]`).forEach(n => n.remove())
    for (const node of from.head.querySelectorAll<HTMLElement>('style, link[rel="stylesheet"]')) {
      let copy: HTMLElement
      if (node.tagName === 'LINK') {
        const link = to.createElement('link')
        link.rel = 'stylesheet'
        // The full address: the new window's own address is about:blank.
        link.href = (node as HTMLLinkElement).href
        copy = link
      } else {
        copy = to.createElement('style')
        copy.textContent = node.textContent
      }
      copy.setAttribute(MARK, '')
      to.head.appendChild(copy)
    }
  }
  sync()
  const watch = new MutationObserver(sync)
  watch.observe(from.head, { childList: true, subtree: true, characterData: true })
  return () => watch.disconnect()
}
