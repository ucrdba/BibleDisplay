import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { fingerprintSync } from '../../src/main/audio/fingerprint'
import type { RunOptions, RunResult } from '../../src/main/audio/runChild'
import { VerseFinder, type FinderDeps, type FinderProgress } from '../../src/main/audio/verseFinder'
import { OWN_VERSE_FILE } from '../../src/shared/verseStarts'

const dir = () => mkdtempSync(join(tmpdir(), 'finder-'))
const VERSES = ['In the beginning God created.', 'And God said, Let there be light.']

/** A recordings folder with these files (each a few distinct bytes). */
function recordings(...names: string[]): string {
  const f = dir()
  names.forEach((n, i) => writeFileSync(join(f, n), `audio ${i} ${n}`))
  return f
}

/** A find-words stand-in: writes words for both verses, or fails for names in `failing`. */
function fakeRun(failing: string[] = [], hold?: Promise<void>) {
  return vi.fn(async (_cmd: string, args: string[], o: RunOptions): Promise<RunResult> => {
    const [rec, out] = args.slice(-2)
    if (hold) await Promise.race([hold, new Promise(r => o.signal.addEventListener('abort', r))])
    if (o.signal.aborted) return { ok: false, message: 'stopped' }
    if (failing.some(n => rec.endsWith(n))) return { ok: false, message: 'exit 1' }
    writeFileSync(out, JSON.stringify({
      duration: 10,
      words: [{ word: 'In', start: 1, end: 1.2 }, { word: 'the', start: 1.2, end: 1.3 }, { word: 'And', start: 5, end: 5.2 }, { word: 'God', start: 5.2, end: 5.3 }],
      pauses: [[4.2, 4.9]],
    }))
    return { ok: true, message: '' }
  })
}

function deps(folder: string, patch: Partial<FinderDeps> = {}): FinderDeps & { progress: FinderProgress[]; run: ReturnType<typeof fakeRun> } {
  const progress: FinderProgress[] = []
  return {
    folder,
    fallbackFile: join(dir(), 'fb.json'),
    pack: { dir: 'C:\\pack', command: ['python.exe', '-I', 'find-words.py'] },
    workDir: dir(),
    verseTexts: () => VERSES,
    run: fakeRun(),
    onChapter: vi.fn(async () => {}),
    onProgress: p => progress.push(p),
    progress,
    ...patch,
  } as FinderDeps & { progress: FinderProgress[]; run: ReturnType<typeof fakeRun> }
}

const saved = (folder: string) => JSON.parse(readFileSync(join(folder, OWN_VERSE_FILE), 'utf8')).files

describe('VerseFinder', () => {
  it('finds the verse starts of each recording without times, saving and re-reading after each', async () => {
    const f = recordings('Genesis 01.mp3', 'Genesis 02.mp3', 'notes.txt')
    const d = deps(f)
    const out = await new VerseFinder(d).run()
    expect(out).toEqual({ kind: 'finished', found: 2, failed: [], fallback: false })
    expect(saved(f)['Genesis 01.mp3']).toEqual({ size: 22, fingerprint: fingerprintSync(join(f, 'Genesis 01.mp3')), verses: [1, 4.85] })
    expect(Object.keys(saved(f))).toEqual(['Genesis 01.mp3', 'Genesis 02.mp3'])
    expect(d.onChapter).toHaveBeenCalledTimes(2)
    expect(d.run.mock.calls[0][0]).toBe(join('C:\\pack', 'python.exe'))
    expect(d.run.mock.calls[0][1].slice(0, 2)).toEqual(['-I', 'find-words.py'])
    expect(d.run.mock.calls[0][2]).toMatchObject({ cwd: 'C:\\pack', timeoutMs: 30 * 60 * 1000 })
    expect(d.progress.map(p => [p.done, p.total, p.chapter])).toEqual([[0, 2, 'Genesis 01'], [1, 2, 'Genesis 02']])
  })

  it('skips recordings that already have verse times', async () => {
    const f = recordings('Genesis 01.mp3', 'Genesis 02.mp3')
    writeFileSync(join(f, OWN_VERSE_FILE), JSON.stringify({ version: 2, files: {
      'Genesis 01.mp3': { size: 22, fingerprint: fingerprintSync(join(f, 'Genesis 01.mp3')), verses: [0, 3] },
    } }))
    const d = deps(f)
    expect(await new VerseFinder(d).run()).toMatchObject({ found: 1 })
    expect(d.run).toHaveBeenCalledTimes(1)
    expect(saved(f)['Genesis 01.mp3'].verses).toEqual([0, 3])
  })

  it('lists a recording it could not read and goes on', async () => {
    const f = recordings('Genesis 01.mp3', 'Genesis 02.mp3')
    const out = await new VerseFinder(deps(f, { run: fakeRun(['Genesis 01.mp3']) })).run()
    expect(out).toEqual({ kind: 'finished', found: 1, failed: ['Genesis 01.mp3'], fallback: false })
  })

  it('stops: the chapter under way is not saved', async () => {
    const f = recordings('Genesis 01.mp3', 'Genesis 02.mp3')
    let release!: () => void
    const d = deps(f, { run: fakeRun([], new Promise<void>(r => (release = r))) })
    const finder = new VerseFinder(d)
    const running = finder.run()
    await vi.waitFor(() => expect(d.run).toHaveBeenCalledTimes(1))
    finder.stop()
    expect(await running).toEqual({ kind: 'stopped', found: 0, failed: [], fallback: false })
    release()
  })

  it('pauses and resumes, starting the paused chapter again', async () => {
    const f = recordings('Genesis 01.mp3')
    let release!: () => void
    const hold = new Promise<void>(r => (release = r))
    const d = deps(f, { run: fakeRun([], hold) })
    const finder = new VerseFinder(d)
    const running = finder.run()
    await vi.waitFor(() => expect(d.run).toHaveBeenCalledTimes(1))
    finder.pause()
    await vi.waitFor(() => expect(d.progress.at(-1)?.paused).toBe(true))
    release()
    finder.resume()
    expect(await running).toMatchObject({ kind: 'finished', found: 1 })
    expect(d.run).toHaveBeenCalledTimes(2)
  })

  it('estimates the time left from the time and bytes so far, once three chapters are done', async () => {
    const f = recordings('Genesis 01.mp3', 'Genesis 02.mp3', 'Genesis 03.mp3', 'Genesis 04.mp3', 'Genesis 05.mp3')
    let t = 0
    const run = fakeRun()
    const d = deps(f, { now: () => t, run: vi.fn(async (c: string, a: string[], o: RunOptions) => { t += 10_000; return run(c, a, o) }) })
    await new VerseFinder(d).run()
    expect(d.progress.map(p => p.secondsLeft)).toEqual([null, null, null, 20, 10])
  })

  it('ends with a plain error when the first three chapters all fail', async () => {
    const f = recordings('Genesis 01.mp3', 'Genesis 02.mp3', 'Genesis 03.mp3', 'Genesis 04.mp3')
    const d = deps(f, { run: fakeRun(['.mp3']) })
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const out = await new VerseFinder(d).run()
    spy.mockRestore()
    expect(out).toEqual({ kind: 'error', message: 'The speech tool could not run on this computer.' })
    expect(d.run).toHaveBeenCalledTimes(3)
  })

  it('ends with a plain error when the recordings folder is gone, and cleans up its work folder', async () => {
    const f = recordings('Genesis 01.mp3')
    const d = deps(f)
    rmSync(f, { recursive: true })
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const out = await new VerseFinder(d).run()
    spy.mockRestore()
    expect(out).toEqual({ kind: 'error', message: "Your recordings folder can't be found. Check that the drive is plugged in, then click Find verse times again." })
    expect(existsSync(d.workDir)).toBe(false)
  })

  it('does not count a chapter that fails as Stop is pressed toward giving up', async () => {
    const f = recordings('Genesis 01.mp3', 'Genesis 02.mp3', 'Genesis 03.mp3', 'Genesis 04.mp3')
    const d = deps(f, { run: fakeRun(['.mp3']) })
    const finder = new VerseFinder(d)
    let n = 0
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {
      if (++n === 3) finder.stop()
    })
    const out = await finder.run()
    spy.mockRestore()
    expect(out).toEqual({ kind: 'stopped', found: 0, failed: ['Genesis 01.mp3', 'Genesis 02.mp3'], fallback: false })
  })

  it('removes its work folder when the run ends', async () => {
    const f = recordings('Genesis 01.mp3')
    const d = deps(f)
    await new VerseFinder(d).run()
    expect(existsSync(d.workDir)).toBe(false)
  })

  it('saves to the fallback file when the folder cannot be written to', async () => {
    const f = recordings('Genesis 01.mp3')
    const d = deps(f)
    writeFileSync(join(f, OWN_VERSE_FILE), 'x')
    const { chmodSync } = await import('node:fs')
    chmodSync(join(f, OWN_VERSE_FILE), 0o444)
    const out = await new VerseFinder(d).run()
    chmodSync(join(f, OWN_VERSE_FILE), 0o666)
    expect(out).toMatchObject({ found: 1, fallback: true })
    expect(Object.keys(JSON.parse(readFileSync(d.fallbackFile, 'utf8')).files)).toEqual(['Genesis 01.mp3'])
  })
})
