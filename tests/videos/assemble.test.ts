import { describe, expect, it } from 'vitest'
import { concatList, displayFrom, fadePlan, popoutBox, sceneArgs, titleArgs } from '../../videos/tool/assemble'

const crop = { x: 7, y: 31, width: 1920, height: 1080 }

describe('assembling scenes', () => {
  it('fades the monitor inset in and out only where it starts and stops', () => {
    expect(fadePlan([false, true, true, false, true])).toEqual([
      { in: false, out: false },
      { in: true, out: false },
      { in: false, out: true },
      { in: false, out: false },
      { in: true, out: true },
    ])
  })

  it('finds where a scene starts in the display recording, and refuses a scene the display did not cover', () => {
    const display = { file: 'display.webm', t0: 20_000, stoppedAt: 40_000, content: { width: 1920, height: 1080 }, scale: 1 }
    const scene = { id: '13-04', start: 25_000, actionsEnd: 26_000, end: 30_000, tv: true }
    expect(displayFrom(scene, display)).toBe(5)
    // The display opens during the scene (Present is clicked in it): its recording starts after the scene does.
    expect(displayFrom({ ...scene, start: 19_000 }, display)).toBe(-1)
    expect(() => displayFrom({ ...scene, start: 15_000, end: 20_000 }, display)).toThrow(/13-04/)
    expect(() => displayFrom({ ...scene, end: 41_000 }, display)).toThrow(/13-04/)
    expect(() => displayFrom(scene, null)).toThrow(/13-04/)
  })

  it('fades between two different insets, not only where one starts and stops', () => {
    expect(fadePlan([false, 'popout', 'popout', 'tv', false])).toEqual([
      { in: false, out: false },
      { in: true, out: false },
      { in: false, out: true },
      { in: true, out: true },
      { in: false, out: false },
    ])
  })

  it('shapes a pop-out inset like its window, 640 px tall at the bottom left, with even sizes', () => {
    // 460×640 content: the inside is 636 tall, so 636 × 460 / 640 = 457.1, rounded to an even 458, plus the border.
    expect(popoutBox({ width: 460, height: 640 })).toEqual({ x: 40, y: 1080 - 640 - 36 - 40, width: 462, height: 640 })
  })

  it('puts a pop-out inset where its box says, at its size', () => {
    const s = sceneArgs({
      study: { file: 's.webm', from: 10, crop },
      display: { file: 'p.webm', from: 2, crop: { x: 8, y: 31, width: 460, height: 640 }, box: { x: 40, y: 364, width: 462, height: 640 } },
      fade: { in: true, out: false },
      length: 8,
      recorded: 8,
      pad: 0,
      audio: null,
      label: 'label-popout.png',
      out: 'out.mp4',
    }).join(' ')
    expect(s).toContain('-i p.webm')
    expect(s).toContain('-i label-popout.png')
    expect(s).toContain('crop=460:640:8:31,scale=458:636:flags=lanczos,setsar=1,pad=462:640:2:2:color=white')
    expect(s).toContain('pad=462:676:0:36:color=black@0')
    expect(s).toContain('overlay=x=40:y=364')
  })

  it('builds a silent scene without the monitor inset: 30 fps, cut, crop, scale, hold the last frame, silence', () => {
    const args = sceneArgs({
      study: { file: 's.webm', from: 1.5, crop },
      display: null,
      fade: { in: false, out: false },
      length: 6,
      recorded: 5,
      pad: 1,
      audio: null,
      label: 'label.png',
      out: 'out.mp4',
    })
    const s = args.join(' ')
    expect(s).toContain('-i s.webm')
    expect(s).not.toContain('-ss')
    expect(s).toContain('anullsrc=r=48000:cl=stereo')
    // The last frame is held well past the end (the recording can stop short of it), then the scene is cut to length.
    expect(s).toContain(
      'fps=30,trim=start=1.5:duration=5,setpts=PTS-STARTPTS,crop=1920:1080:7:31,scale=1920:1080:flags=lanczos,setsar=1,' +
        'tpad=stop_mode=clone:stop_duration=3',
    )
    expect(s).toContain('-c:v libx264 -preset slow -crf 20 -tune animation -pix_fmt yuv420p -r 30')
    expect(s).toContain('-t 6')
    expect(args.at(-1)).toBe('out.mp4')
    expect(s).not.toContain('overlay')
  })

  it('adds the monitor inset with its label and fades, and the scene\'s audio', () => {
    const s = sceneArgs({
      study: { file: 's.webm', from: 10, crop },
      display: { file: 'd.webm', from: 4, crop },
      fade: { in: true, out: true },
      length: 8,
      recorded: 8,
      pad: 0,
      audio: '13-04.wav',
      label: 'label.png',
      out: 'out.mp4',
    }).join(' ')
    expect(s).toContain('-i d.webm')
    expect(s).toContain('[1:v]fps=30,trim=start=4:duration=8,')
    expect(s).toContain('-loop 1 -t 8 -i label.png')
    expect(s).toContain('-i 13-04.wav')
    expect(s).toContain('scale=476:266')
    expect(s).toContain('pad=480:270:2:2:color=white')
    expect(s).toContain('fade=t=in:st=0:d=0.4:alpha=1')
    expect(s).toContain('fade=t=out:st=7.6:d=0.4:alpha=1')
    expect(s).toContain('overlay=x=1400:y=734')
    expect(s).toContain('apad')
  })

  it('shows no inset until the display\'s recording starts, then fades it in there', () => {
    const job = {
      study: { file: 's.webm', from: 10, crop },
      display: { file: 'd.webm', from: -1.5, crop },
      fade: { in: true, out: false },
      length: 8,
      recorded: 8,
      pad: 0,
      audio: null,
      label: 'label.png',
      out: 'out.mp4',
    }
    const s = sceneArgs(job).join(' ')
    expect(s).toContain('[1:v]fps=30,trim=start=0:duration=6.5,')
    expect(s).toContain('tpad=start_mode=clone:start_duration=1.5:stop_mode=clone:stop_duration=2')
    expect(s).toContain('fade=t=in:st=1.5:d=0.4:alpha=1')
    expect(s).not.toContain('fade=t=in:st=0:')
    // Even where the plan has no fade in, a display that opens during the scene fades in when its recording starts.
    expect(sceneArgs({ ...job, fade: { in: false, out: false } }).join(' ')).toContain('fade=t=in:st=1.5:d=0.4:alpha=1')
  })

  it('makes the 2-second title clip with silence', () => {
    const s = titleArgs('title.png', 'title.mp4').join(' ')
    expect(s).toContain('-loop 1 -framerate 30 -t 2 -i title.png')
    expect(s).toContain('anullsrc=r=48000:cl=stereo')
  })

  it('lists clips for ffmpeg\'s concat, with forward slashes and quotes escaped', () => {
    expect(concatList(['C:\\v\\title.mp4', "C:\\v\\it's.mp4"])).toBe("file 'C:/v/title.mp4'\nfile 'C:/v/it'\\''s.mp4'\n")
  })
})
