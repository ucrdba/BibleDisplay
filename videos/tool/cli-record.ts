import { findVideo, VIDEOS, videoId } from '../list'
import { SCRIPTS } from '../scripts'
import { requireTools } from './ffmpeg'
import { recordVideo } from './record'

async function main(): Promise<void> {
  requireTools()
  const args = process.argv.slice(2)
  const list = args.length > 0 ? args.map(a => findVideo(a) ?? a) : VIDEOS.filter(v => SCRIPTS[videoId(v)])
  let failed = 0
  for (const item of list) {
    if (typeof item === 'string') {
      console.error(`No video "${item}". Use a number from 0 to ${VIDEOS.length - 1}.`)
      failed++
      continue
    }
    const script = SCRIPTS[videoId(item)]
    if (!script) {
      console.error(`${videoId(item)}: no script yet.`)
      failed++
      continue
    }
    console.log(`Recording ${videoId(item)}…`)
    try {
      const { overruns } = await recordVideo(item, script)
      if (overruns.length > 0) console.warn(`  Actions run longer than the narration in: ${overruns.join(', ')}`)
      console.log(`  Done.`)
    } catch (e) {
      console.error(`  ${videoId(item)} failed at ${e instanceof Error ? e.message : e}`)
      failed++
    }
  }
  if (failed > 0) process.exit(1)
}

main().catch(e => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
