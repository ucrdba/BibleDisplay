import { formatLength, type VideoEntry } from '../../src/shared/videos'
import type { Cue } from './captions'

/** The folder in the zip that holds the videos, beside the page. */
export const VIDEO_FOLDER = 'Videos'
export const PAGE_NAME = 'Start here.html'

/** "06 Presenting on a monitor or projector.mp4": a name that reads well by itself and works on any computer. */
export function videoFileName(v: Pick<VideoEntry, 'number' | 'title'>): string {
  const title = v.title.replace(/:\s*/g, ' - ').replace(/[\\/*?"<>|]/g, '').trim()
  return `${String(v.number).padStart(2, '0')} ${title}.mp4`
}

const seconds = (t: string) => t.split(':').reduce((n, part) => n * 60 + Number(part), 0)

/** The captions in a .vtt file as written by toVtt. */
export function parseVtt(vtt: string): Cue[] {
  const cues: Cue[] = []
  for (const block of vtt.replace(/\r\n/g, '\n').split(/\n{2,}/)) {
    const lines = block.trim().split('\n')
    const at = lines.findIndex(l => l.includes(' --> '))
    if (at < 0) continue
    const [start, end] = lines[at].split(' --> ')
    cues.push({ start: seconds(start.trim()), end: seconds(end.trim().split(' ')[0]), text: lines.slice(at + 1).join('\n') })
  }
  return cues
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * One page that plays the videos beside it, with no internet. The captions are inside the page, because browsers
 * do not let a page opened from a folder read caption files. Without the script, each title is a plain link.
 */
export function videoPage(videos: { entry: VideoEntry; cues: Cue[] }[]): string {
  const src = (v: VideoEntry) => `${VIDEO_FOLDER}/${encodeURIComponent(videoFileName(v))}`
  const items = videos
    .map(({ entry: v }) => `      <li><a href="${escape(src(v))}"><span>${escape(v.title)}</span> <small>${formatLength(v.seconds)}</small></a></li>`)
    .join('\n')
  const cues = JSON.stringify(videos.map(v => v.cues.map(c => [c.start, c.end, c.text]))).replace(/</g, '\\u003c')
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Bible Display videos</title>
<style>
  :root { color-scheme: light dark; --bg: #f3f4f7; --panel: #fff; --text: #1b1f27; --muted: #5c6470; --line: #d5d9e0; --accent: #2457c5; --on: #e6edfb; }
  @media (prefers-color-scheme: dark) { :root { --bg: #15181d; --panel: #1f242b; --text: #e8eaee; --muted: #a3abb7; --line: #363d47; --accent: #8fb3ff; --on: #2a3650; } }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 24px; background: var(--bg); color: var(--text); font: 16px/1.5 -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; }
  main { max-width: 1280px; margin: 0 auto; }
  h1 { margin: 0; font-size: 28px; }
  header p { max-width: 70ch; margin: 4px 0 20px; color: var(--muted); }
  .cols { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 20px; align-items: start; }
  video { display: block; width: 100%; aspect-ratio: 16 / 9; background: #000; border-radius: 8px; }
  .bar { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 16px; margin-top: 10px; }
  h2 { margin: 0; font-size: 20px; }
  ol { margin: 0; padding: 6px; list-style: none; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; }
  a { display: flex; justify-content: space-between; gap: 12px; padding: 8px 10px; border-radius: 5px; color: var(--text); text-decoration: none; }
  a:hover, a[aria-current] { background: var(--on); }
  a[aria-current] { color: var(--accent); font-weight: 600; }
  a:focus-visible { outline: 2px solid var(--accent); }
  small { color: var(--muted); font-size: 14px; font-weight: 400; }
  #problem { color: #c0392b; }
  footer { margin-top: 24px; color: var(--muted); font-size: 14px; }
  @media (max-width: 860px) { body { padding: 14px; } .cols { grid-template-columns: 1fr; } }
</style>
</head>
<body>
<main>
  <header>
    <h1>Bible Display videos</h1>
    <p>Bible Display shows the King James Bible on a monitor or projector while you teach. These videos play on any computer; the program itself runs on Windows only.</p>
  </header>
  <div class="cols">
    <div>
      <video id="player" controls playsinline preload="metadata"></video>
      <div class="bar">
        <h2 id="title"></h2>
        <label><input type="checkbox" id="captions" checked> Show captions</label>
      </div>
      <p id="problem" role="alert" hidden>This video can't be played here. Unzip the whole folder first and keep the ${VIDEO_FOLDER} folder beside this page.</p>
    </div>
    <ol id="list" aria-label="Videos">
${items}
    </ol>
  </div>
  <footer>© 2026 Landmark Missionary Baptist Church of Banning CA. Free to use and share; may not be sold.</footer>
</main>
<script>
(function () {
  var CUES = ${cues}
  var player = document.getElementById('player')
  var captions = document.getElementById('captions')
  var problem = document.getElementById('problem')
  var links = Array.prototype.slice.call(document.querySelectorAll('#list a'))
  var track = player.addTextTrack('captions', 'English', 'en')
  function showCaptions() { track.mode = captions.checked ? 'showing' : 'hidden' }
  function open(i, play) {
    showCaptions()
    while (track.cues && track.cues.length) track.removeCue(track.cues[0])
    CUES[i].forEach(function (c) { track.addCue(new VTTCue(c[0], c[1], c[2])) })
    links.forEach(function (a, n) { if (n === i) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current') })
    document.getElementById('title').textContent = links[i].querySelector('span').textContent
    problem.hidden = true
    player.src = links[i].getAttribute('href')
    if (play) {
      var started = player.play()
      if (started) started.catch(function () {})
      player.scrollIntoView({ block: 'nearest' })
    }
  }
  captions.addEventListener('change', showCaptions)
  player.addEventListener('error', function () { problem.hidden = false })
  links.forEach(function (a, i) {
    a.addEventListener('click', function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return
      e.preventDefault()
      open(i, true)
    })
  })
  open(0, false)
})()
</script>
</body>
</html>
`
}
