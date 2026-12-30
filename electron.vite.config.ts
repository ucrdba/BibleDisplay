import { readFileSync } from 'node:fs'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

/** PDF.js loads its JPEG 2000 and JBIG2 decoders by name when a PDF needs them. These are the plain JavaScript ones, so the window's security rules stay as they are. */
const pdfDecoders: Plugin = {
  name: 'pdf-decoders',
  apply: 'build',
  generateBundle() {
    for (const file of ['openjpeg_nowasm_fallback.js', 'jbig2_nowasm_fallback.js'])
      this.emitFile({ type: 'asset', fileName: `assets/pdf/${file}`, source: readFileSync(new URL(`./node_modules/pdfjs-dist/wasm/${file}`, import.meta.url)) })
  },
}

export default defineConfig({
  main: { plugins: [externalizeDepsPlugin()] },
  preload: { plugins: [externalizeDepsPlugin()] },
  renderer: {
    plugins: [react(), pdfDecoders],
    define: { __APP_VERSION__: JSON.stringify(version) },
  },
})
