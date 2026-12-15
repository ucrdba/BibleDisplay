// Run before building an installer: every map in the catalog must have its picture.
import { existsSync, readFileSync } from 'node:fs'

const dir = 'resources/maps'
let catalog
try {
  catalog = JSON.parse(readFileSync(`${dir}/catalog.json`, 'utf8'))
} catch {
  console.error(`No map catalog at ${dir}/catalog.json. Run: npm run import-maps`)
  process.exit(1)
}
const missing = catalog.maps.filter(m => !existsSync(`${dir}/${m.id}.jpg`)).map(m => m.id)
if (missing.length > 0) {
  console.error(`Map pictures missing (run: npm run import-maps): ${missing.join(', ')}`)
  process.exit(1)
}
console.log(`All ${catalog.maps.length} map pictures are present.`)
