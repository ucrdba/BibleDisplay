// Loaded into the app before it starts: presents in a window, covers it completely with the study window, changes the
// verses, and writes what a program sharing the class's window gets of it. Playwright cannot do this: under it, a covered
// window always goes on drawing.
const { writeFileSync } = require('node:fs')
const { app, BrowserWindow, desktopCapturer, screen } = require('electron')

const wait = ms => new Promise(r => setTimeout(r, ms))
const until = async (what, f) => {
  for (let i = 0; i < 100; i++) {
    const got = await f()
    if (got) return got
    await wait(100)
  }
  throw new Error(`No ${what}`)
}
const run = (win, code) => win.webContents.executeJavaScript(code, true)
const click = text => `(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.startsWith(${JSON.stringify(text)})); b?.click(); return !!b })()`

async function drive() {
  const study = await until('study window', () => BrowserWindow.getAllWindows()[0])
  await until('app', () => run(study, `!!document.querySelector('.ref-input__input') && [...document.querySelectorAll('button')].some(b => b.textContent === 'Genesis')`))
  const show = async text => {
    await run(study, `(() => {
      const box = document.querySelector('.ref-input__input')
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(box, ${JSON.stringify(text)})
      box.dispatchEvent(new Event('input', { bubbles: true }))
    })()`)
    await wait(200)
    await run(study, click('Show'))
  }
  // With one screen there is nothing to choose.
  if (screen.getAllDisplays().length > 1) {
    await until('list of screens', () => run(study, `(() => {
      const list = [...document.querySelectorAll('select')].find(s => s.textContent.includes('this screen'))
      if (!list) return false
      list.value = [...list.options].find(o => o.text.includes('this screen')).value
      list.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`))
  }
  await show('jn 3:16')
  await wait(500)
  await run(study, click('Present'))
  const shown = await until('class window', () => BrowserWindow.getAllWindows().find(w => w !== study && w.isVisible()))
  const has = text => until(text, () => run(shown, `document.body.innerText.includes(${JSON.stringify(text)})`))
  await has('For God so loved')
  const id = shown.getMediaSourceId().split(':')[1]
  const picture = async () => {
    const all = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 900, height: 600 } })
    return all.find(s => s.id.split(':')[1] === id).thumbnail.toBitmap()
  }
  // A window that opened hidden, as this one does, may not count as covered until it has been minimized and brought back.
  shown.minimize()
  await wait(700)
  shown.restore()
  await wait(800)
  const before = await picture()
  study.maximize()
  study.moveTop()
  study.focus()
  // Chromium takes a moment to notice that a window is covered.
  await wait(3000)
  await show('ps 23:1')
  await has('The LORD is my shepherd')
  await wait(800)
  const after = await picture()
  return {
    titles: [study.getTitle(), shown.getTitle()],
    covers: study.isMaximized() && !shown.isFullScreen(),
    seen: await run(shown, 'document.visibilityState'),
    changed: !before.equals(after),
  }
}

app.whenReady().then(async () => {
  const out = await drive().catch(e => ({ error: String(e) }))
  writeFileSync(process.env.COVERED_RESULT, JSON.stringify(out))
  app.quit()
})
