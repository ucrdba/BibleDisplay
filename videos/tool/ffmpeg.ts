import { spawnSync } from 'node:child_process'

function run(cmd: string, args: string[]): string {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (r.error) throw r.error
  if (r.status !== 0) throw new Error(`${cmd} failed (${r.status}): ${r.stderr.trim().split('\n').slice(-5).join('\n')}`)
  return r.stdout
}

/** Stops with a clear message when ffmpeg or ffprobe is not on the PATH. */
export function requireTools(): void {
  for (const tool of ['ffmpeg', 'ffprobe']) {
    const r = spawnSync(tool, ['-version'], { encoding: 'utf8' })
    if (r.error || r.status !== 0) {
      throw new Error(`${tool} was not found on the PATH. Install it with: winget install Gyan.FFmpeg (then open a new terminal)`)
    }
  }
}

export function ffmpeg(args: string[]): void {
  run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args])
}

export function parseDuration(out: string): number {
  const n = Number(out.trim())
  if (out.trim() === '' || !Number.isFinite(n)) throw new Error(`ffprobe gave no duration: ${out.trim()}`)
  return n
}

export function probeSeconds(file: string): number {
  return parseDuration(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file]))
}

export function probeVideo(file: string): { width: number; height: number; seconds: number; hasAudio: boolean } {
  const out = run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height', '-of', 'json', file])
  const streams = (JSON.parse(out) as { streams: { codec_type: string; width?: number; height?: number }[] }).streams
  const video = streams.find(s => s.codec_type === 'video')
  if (!video?.width || !video.height) throw new Error(`No video stream in ${file}`)
  return { width: video.width, height: video.height, seconds: probeSeconds(file), hasAudio: streams.some(s => s.codec_type === 'audio') }
}
