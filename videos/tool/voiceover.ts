import { sceneId, videoId, type VideoInfo } from '../list'
import type { VideoScript } from './model'
import { estimateSeconds } from './timing'

/** The words of each scene's recording in videos/audio, by scene. */
export type Recorded = Record<string, string>

export interface Words {
  text: string
  isNew: boolean
}

/**
 * The narration in runs of old and new words, compared with the words of its recording. Where words were only taken
 * out, the words on both sides of the cut are marked, so every changed scene shows where it changed.
 */
export function markNewWords(recorded: string | undefined, narration: string): Words[] {
  const now = narration.split(/\s+/).filter(Boolean)
  const old = (recorded ?? '').split(/\s+/).filter(Boolean)
  // The longest run of words, in order, that both have.
  const same = Array.from({ length: old.length + 1 }, () => new Array<number>(now.length + 1).fill(0))
  for (let i = old.length - 1; i >= 0; i--) {
    for (let j = now.length - 1; j >= 0; j--) {
      same[i][j] = old[i] === now[j] ? same[i + 1][j + 1] + 1 : Math.max(same[i + 1][j], same[i][j + 1])
    }
  }
  const isNew = now.map(() => true)
  const cuts: number[] = []
  let i = 0
  let j = 0
  while (i < old.length && j < now.length) {
    if (old[i] === now[j]) {
      isNew[j] = false
      i++
      j++
    } else if (same[i + 1][j] >= same[i][j + 1]) {
      cuts.push(j)
      i++
    } else j++
  }
  if (i < old.length) cuts.push(now.length)
  for (const at of cuts) {
    if (isNew[at] || isNew[at - 1]) continue
    if (at < now.length) isNew[at] = true
    if (at > 0) isNew[at - 1] = true
  }
  const runs: Words[] = []
  now.forEach((word, k) => {
    const last = runs.at(-1)
    if (last && last.isNew === isNew[k]) last.text += ` ${word}`
    else runs.push({ text: word, isNew: isNew[k] })
  })
  return runs
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const minutes = (seconds: number) => count(Math.max(1, Math.round(seconds / 60)), 'minute', 'minutes')

const STYLE = `
:root{color-scheme:light}
body{font:18px/1.55 "Segoe UI",Arial,sans-serif;max-width:46em;margin:2em auto;padding:0 1em;color:#222;background:#fff}
summary{cursor:pointer}
.video{margin:1em 0}
.video>summary{padding-bottom:.2em;border-bottom:1px solid #ccc}
.video[open]>summary{margin:1.6em 0 .8em}
h2{display:inline;font-size:1.3em}
summary small{color:#555}
section{margin:0 0 1.5em;break-inside:avoid}
h3{display:inline;margin:0;font-size:1em}
h3 small{font-weight:400;color:#555}
.do{font-weight:600}
.keep .do{display:inline;font-weight:400;color:#555}
blockquote{margin:.3em 0;padding:.5em .9em;border-left:4px solid #ccc;background:#f7f7f7}
.new{color:#c00}
.record blockquote{border-left-color:#c00}
.note{border:1px solid #ccc;padding:.2em 1em}
body:has(#only:checked) .keep{display:none}
@media print{body{font-size:12pt;margin:0}label{display:none}.new,.record blockquote{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
`

/** One page with every scene's words: red for what the recordings do not have yet. */
export function renderVoiceover(videos: VideoInfo[], scripts: Record<string, VideoScript>, recorded: Recorded): string {
  let toRecord = 0
  let toKeep = 0
  let seconds = 0
  const parts: string[] = []
  for (const v of videos) {
    const heading = `<h2>${String(v.number).padStart(2, '0')} · ${escapeHtml(v.title)}</h2>`
    const script = scripts[videoId(v)]
    if (!script) {
      parts.push(heading, '<p>No script yet.</p>')
      continue
    }
    const left = script.scenes.filter((s, i) => recorded[sceneId(v, i)] !== s.narration).length
    // Folded unless there is something to record in it; so is each scene to keep.
    parts.push(
      `<details class="video${left > 0 ? '" open' : ' keep"'}>\n<summary>${heading} <small>${left > 0 ? `${left} to record` : 'Nothing to record: keep every recording.'}</small></summary>`,
    )
    script.scenes.forEach((s, i) => {
      const id = sceneId(v, i)
      const before = recorded[id]
      const keep = before === s.narration
      const est = estimateSeconds(s.narration)
      if (keep) toKeep++
      else {
        toRecord++
        seconds += est
      }
      const todo = keep
        ? 'Keep your recording'
        : `${before === undefined ? 'Record: new scene' : 'Record again'}. Save as <code>${id}.mp3</code> (or .wav)`
      const text = markNewWords(before, s.narration)
        .map(w => (w.isNew ? `<span class="new">${escapeHtml(w.text)}</span>` : escapeHtml(w.text)))
        .join(' ')
      parts.push(
        keep
          ? `<section id="s${id}" class="keep"><details>\n<summary><h3>${id}</h3> <span class="do">${todo}</span></summary>\n<blockquote>${text}</blockquote>\n</details></section>`
          : `<section id="s${id}" class="record">\n<h3>${id} <small>about ${Math.round(est)} s</small></h3>\n` +
              `<div class="do">${todo}</div>\n<blockquote>${text}</blockquote>\n</section>`,
      )
    })
    parts.push('</details>')
  }
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Bible Display videos: voice-over script</title><style>${STYLE}</style></head><body>
<h1>Bible Display videos: voice-over script</h1>
<div class="note">
<p><b>${count(toRecord, 'scene', 'scenes')} to record</b>, about ${minutes(seconds)} of reading. ${count(toKeep, 'recording', 'recordings')} to keep.</p>
<p><span class="new">Red</span> words are new or changed. Everything else is the same as before.</p>
<ul>
<li>Read the whole scene, the black words too: each scene is one sound file.</li>
<li>Save each file in the <code>videos\\audio</code> folder with the name shown.</li>
<li>A short silence at each end is fine. Longer ones are trimmed.</li>
<li>What needs no recording is folded. Click its name to read it.</li>
</ul>
<p><label><input type="checkbox" id="only"> Show only the scenes to record</label></p>
</div>
${parts.join('\n')}
</body></html>
`
}
