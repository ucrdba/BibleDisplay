// Builds the speech pack the app downloads for "Find verse times": embedded Python 3.11, faster-whisper and the
// packages it needs at run time (no onnxruntime: voice detection is not used), the base.en model, find-words.py and
// pack.json. Writes release/speech/bible-display-speech-<n>.zip and release/speech/speech-pack.json.
// Usage: npm run build-speech-pack   (needs the Python environment in data/source/audio/.venv and the internet)
// Then upload the zip to the GitHub release speech-pack-<n> and copy speech-pack.json to resources/audio/.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { SPEECH_PACK_VERSION } from '../src/main/audio/speechPack'
import { unzip } from '../src/main/audio/unzip'

const PY = resolve('data', 'source', 'audio', '.venv', 'Scripts', 'python.exe')
const PYTHON_ZIP = 'https://www.python.org/ftp/python/3.11.9/python-3.11.9-embed-amd64.zip'
const MODEL = 'Systran/faster-whisper-base.en'
/** Installed in the venv but not needed by find-words.py. */
const LEAVE_OUT = new Set(['onnxruntime', 'flatbuffers', 'protobuf'])
const OUT = resolve('release', 'speech')
const PACK = join(OUT, `pack-${SPEECH_PACK_VERSION}`)
const ZIP_NAME = `bible-display-speech-${SPEECH_PACK_VERSION}.zip`
const URL = `https://github.com/ucrdba/BibleDisplay/releases/download/speech-pack-${SPEECH_PACK_VERSION}/${ZIP_NAME}`

function run(cmd: string, args: string[], capture = false): string {
  const r = spawnSync(cmd, args, { encoding: 'utf8', stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit' })
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (${r.status ?? r.error?.message})`)
  return r.stdout ?? ''
}

function removePycache(dir: string): void {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue
    const p = join(dir, e.name)
    if (e.name === '__pycache__') rmSync(p, { recursive: true, force: true })
    else removePycache(p)
  }
}

async function main(): Promise<void> {
  if (!existsSync(PY)) throw new Error(`No Python environment at ${PY}; see README "Rebuilding the audio timing table".`)
  rmSync(PACK, { recursive: true, force: true })
  mkdirSync(PACK, { recursive: true })

  console.log('Embedded Python…')
  const res = await fetch(PYTHON_ZIP)
  if (!res.ok) throw new Error(`${PYTHON_ZIP}: ${res.status}`)
  const pyZip = join(OUT, 'python-embed.zip')
  writeFileSync(pyZip, Buffer.from(await res.arrayBuffer()))
  await unzip(pyZip, PACK)
  rmSync(pyZip)
  // The embedded Python's search path: its own library, the pack folder, and the packages.
  writeFileSync(join(PACK, 'python311._pth'), 'python311.zip\r\n.\r\nLib\\site-packages\r\n')

  console.log('Packages…')
  const pins = run(PY, ['-m', 'pip', 'freeze'], true)
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => /^[A-Za-z0-9_.-]+==/.test(l) && !LEAVE_OUT.has(l.split('==')[0].toLowerCase()))
  run(PY, ['-m', 'pip', 'install', '--target', join(PACK, 'Lib', 'site-packages'), '--no-deps', '--only-binary=:all:',
    '--python-version', '3.11', '--platform', 'win_amd64', '--no-compile', ...pins])
  rmSync(join(PACK, 'Lib', 'site-packages', 'bin'), { recursive: true, force: true })
  removePycache(PACK)

  console.log('Model…')
  const snapshot = run(PY, ['-I', '-c', `from huggingface_hub import snapshot_download; print(snapshot_download('${MODEL}'))`], true).trim()
  // The cache's files are links to blobs; cpSync cannot copy them on Windows, copyFileSync follows them.
  mkdirSync(join(PACK, 'model'))
  for (const f of readdirSync(snapshot)) copyFileSync(join(snapshot, f), join(PACK, 'model', f))

  cpSync(resolve('data', 'audio', 'find-words.py'), join(PACK, 'find-words.py'))
  writeFileSync(join(PACK, 'pack.json'), JSON.stringify({ version: SPEECH_PACK_VERSION, command: ['python.exe', '-I', 'find-words.py'] }))
  writeFileSync(
    join(PACK, 'NOTICE.txt'),
    [
      'Bible Display speech pack ' + SPEECH_PACK_VERSION,
      '',
      'Python 3.11.9 (embeddable package): Python Software Foundation License, see LICENSE.txt.',
      `Model: ${MODEL} (MIT), converted from OpenAI Whisper base.en (MIT).`,
      'Packages (each licence is in its .dist-info folder under Lib\\site-packages):',
      ...pins.map(p => '  ' + p),
      '',
    ].join('\r\n'),
  )

  // ctranslate2.dll and _ext.cp311-win_amd64.pyd import MSVCP140.dll by name, but the pack only has numpy's renamed
  // copy, so on a PC without the Visual C++ runtime the engine would not load. Ship the real ones beside python.exe.
  for (const dll of ['msvcp140.dll', 'msvcp140_1.dll']) {
    const src = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', dll)
    if (!existsSync(src)) throw new Error(`${src} is missing; install the Visual C++ Redistributable (x64) and try again`)
    copyFileSync(src, join(PACK, dll))
  }

  console.log('Checking it runs…')
  const work = mkdtempSync(join(tmpdir(), 'speech-check-'))
  try {
    run(join(PACK, 'python.exe'), ['-I', join(PACK, 'find-words.py'), resolve('e2e', 'fixtures', 'John 03.mp3'), join(work, 'w.json')])
    const w = JSON.parse(readFileSync(join(work, 'w.json'), 'utf8')) as { duration: number; pauses: unknown[] }
    if (!(w.duration > 30) || !Array.isArray(w.pauses)) throw new Error('find-words.py wrote something unexpected')
  } finally {
    rmSync(work, { recursive: true, force: true })
  }

  console.log('Zip…')
  const zipBase = join(OUT, ZIP_NAME.replace(/\.zip$/, ''))
  rmSync(zipBase + '.zip', { force: true })
  run(PY, ['-I', '-c', 'import shutil,sys; shutil.make_archive(sys.argv[1], "zip", sys.argv[2])', zipBase, PACK])
  const zip = zipBase + '.zip'
  const size = statSync(zip).size
  const sha256 = createHash('sha256').update(readFileSync(zip)).digest('hex')
  const info = { version: SPEECH_PACK_VERSION, url: URL, size, sha256 }
  writeFileSync(join(OUT, 'speech-pack.json'), JSON.stringify(info, null, 2) + '\n')
  console.log(`\n${zip}\n${(size / 1e6).toFixed(0)} MB, SHA-256 ${sha256}`)
  console.log(`Upload it to the GitHub release speech-pack-${SPEECH_PACK_VERSION}, then copy ${join(OUT, 'speech-pack.json')} to resources/audio/.`)
}

main().catch(e => {
  console.error((e as Error).message)
  process.exit(1)
})
