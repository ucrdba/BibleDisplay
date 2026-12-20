import type { Rect } from './layout'
import type { SceneLog, WindowLog } from './model'

export const OUT = { width: 1920, height: 1080, fps: 30 }
/** The "On the monitor or projector" inset: 480×270 including a 2 px border, a 36 px label above it, 40 px from the frame's edges. */
export const INSET = { width: 480, height: 270, border: 2, label: 36, margin: 40 }
/** The "In its own window" inset of a pop-out window: this tall (including the border), as wide as its shape needs, at the left. */
export const POPOUT_INSET_HEIGHT = 640

/** Where an inset goes in the frame and its size, including its border but not the label above it. */
export interface InsetBox {
  x: number
  y: number
  width: number
  height: number
}

/** The monitor or projector inset, at the bottom right. */
export const TV_BOX: InsetBox = {
  x: OUT.width - INSET.width - INSET.margin,
  y: OUT.height - INSET.height - INSET.label - INSET.margin,
  width: INSET.width,
  height: INSET.height,
}

/** A pop-out window's inset, at the bottom left, shaped like the window (content width × height). Sizes are even. */
export function popoutBox(content: { width: number; height: number }): InsetBox {
  const height = POPOUT_INSET_HEIGHT
  const inner = height - 2 * INSET.border
  const width = 2 * Math.round((inner * content.width) / content.height / 2) + 2 * INSET.border
  return { x: INSET.margin, y: OUT.height - height - INSET.label - INSET.margin, width, height }
}
export const TITLE_SECONDS = 2
export const FADE_SECONDS = 0.4
/**
 * Extra seconds the last frame is held past a scene's end before it is cut to length. Window recordings have frames only
 * when the window changes, so a file can end up to about a second before its logged stop.
 */
export const HOLD_MARGIN = 2
export const ENCODE = [
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-tune', 'animation', '-pix_fmt', 'yuv420p', '-r', String(OUT.fps),
  '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2',
]
const SILENCE = ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']

export interface Fade {
  in: boolean
  out: boolean
}

/**
 * The inset fades in where it starts and out where it stops, not between two scenes that both show the same one. Each
 * scene's entry is the inset it shows (true for the display, or a name such as 'tv' or 'popout'), or false for none.
 * (sceneArgs also fades it in, later in the scene, when its window opened during the scene.)
 */
export function fadePlan(insets: (boolean | string)[]): Fade[] {
  return insets.map((on, i) => ({ in: !!on && insets[i - 1] !== on, out: !!on && insets[i + 1] !== on }))
}

/**
 * Where the scene starts in the display recording, in seconds. Negative when the display opened during the scene (its
 * recording starts a moment after Present is clicked); its first frame is held until then. Throws when the display was
 * not recorded at all during the scene, or stopped before the scene ended.
 */
export function displayFrom(scene: SceneLog, display: WindowLog | null, what = 'the monitor or projector'): number {
  if (!display || display.t0 >= scene.end || (display.stoppedAt !== null && scene.end > display.stoppedAt)) {
    throw new Error(`Scene ${scene.id} shows ${what}, but its window was not being recorded for all of it.`)
  }
  return (scene.start - display.t0) / 1000
}

export interface SceneJob {
  /** `from` is where the scene starts in the recording, in seconds; for the display it may be negative (see displayFrom). */
  study: { file: string; from: number; crop: Rect }
  /** The inset's window recording; box is where it goes (the monitor or projector inset when left out). */
  display: { file: string; from: number; crop: Rect; box?: InsetBox } | null
  fade: Fade
  /** The scene's length in the video, the part of the recording used, and the last frame's hold after it. */
  length: number
  recorded: number
  pad: number
  /** The trimmed WAV, or null for silence. */
  audio: string | null
  /** The inset's label picture, e.g. "On the monitor or projector". */
  label: string
  out: string
}

const n = (x: number) => String(Math.round(x * 1000) / 1000)

/**
 * Evens the frame rate out to 30 fps from the start of the file (so a still window's frame fills the time until the next
 * one), then takes `recorded` seconds from `from`. Cutting after the fps filter rather than seeking the input: a seek
 * drops a frame that began before the seek point, and the clip would start late.
 */
const cut = (from: number, recorded: number) => `fps=${OUT.fps},trim=start=${n(from)}:duration=${n(recorded)},setpts=PTS-STARTPTS`
const cropScale = (c: Rect, w: number, h: number) => `crop=${c.width}:${c.height}:${c.x}:${c.y},scale=${w}:${h}:flags=lanczos,setsar=1`

export function sceneArgs(j: SceneJob): string[] {
  const args = ['-i', j.study.file]
  const hold = n(j.pad + HOLD_MARGIN)
  const base = `[0:v]${cut(j.study.from, j.recorded)},${cropScale(j.study.crop, OUT.width, OUT.height)},` +
    `tpad=stop_mode=clone:stop_duration=${hold}`
  let filter: string
  let audioInput: number
  if (j.display) {
    args.push('-i', j.display.file, '-framerate', String(OUT.fps), '-loop', '1', '-t', n(j.length), '-i', j.label)
    const b = INSET.border
    const box = j.display.box ?? TV_BOX
    // The display opened during the scene: no inset until its recording starts, then it fades in. (Its first frame fills
    // the time before, unseen.)
    const lead = Math.max(0, -j.display.from)
    const start = lead > 0 ? `start_mode=clone:start_duration=${n(lead)}:` : ''
    const shown = cut(Math.max(0, j.display.from), Math.max(1 / OUT.fps, j.recorded - lead))
    const inner = cropScale(j.display.crop, box.width - 2 * b, box.height - 2 * b)
    const fades = [
      j.fade.in || lead > 0 ? `fade=t=in:st=${n(lead)}:d=${FADE_SECONDS}:alpha=1` : null,
      j.fade.out ? `fade=t=out:st=${n(j.length - FADE_SECONDS)}:d=${FADE_SECONDS}:alpha=1` : null,
    ].filter(Boolean)
    filter = [
      `${base}[base]`,
      `[1:v]${shown},${inner},pad=${box.width}:${box.height}:${b}:${b}:color=white,` +
        `tpad=${start}stop_mode=clone:stop_duration=${hold},` +
        `format=yuva420p,pad=${box.width}:${box.height + INSET.label}:0:${INSET.label}:color=black@0[ins]`,
      `[2:v]format=yuva420p[lbl]`,
      `[ins][lbl]overlay=0:0:format=auto${fades.length > 0 ? `,${fades.join(',')}` : ''}[tv]`,
      `[base][tv]overlay=x=${box.x}:y=${box.y}:format=auto,format=yuv420p[v]`,
    ].join(';')
    audioInput = 3
  } else {
    filter = `${base},format=yuv420p[v]`
    audioInput = 1
  }
  if (j.audio) args.push('-i', j.audio)
  else args.push(...SILENCE)
  return [
    ...args,
    '-filter_complex', filter,
    '-map', '[v]', '-map', `${audioInput}:a`, '-af', 'apad',
    '-t', n(j.length),
    ...ENCODE,
    '-movflags', '+faststart',
    j.out,
  ]
}

export function titleArgs(png: string, out: string): string[] {
  return [
    '-loop', '1', '-framerate', String(OUT.fps), '-t', String(TITLE_SECONDS), '-i', png,
    ...SILENCE,
    '-map', '0:v', '-map', '1:a', '-t', String(TITLE_SECONDS),
    '-vf', `scale=${OUT.width}:${OUT.height},format=yuv420p`,
    ...ENCODE,
    '-movflags', '+faststart',
    out,
  ]
}

/** The list file for ffmpeg's concat demuxer. */
export function concatList(files: string[]): string {
  return files.map(f => `file '${f.replace(/\\/g, '/').replace(/'/g, "'\\''")}'\n`).join('')
}
