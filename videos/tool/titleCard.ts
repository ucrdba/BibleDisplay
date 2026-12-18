import { writeFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'

export function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** The 2-second opening card: the logo, "Bible Display" and the video's title. */
export function titleSvg(title: string, logoPng: Buffer): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="#1c2433"/>
  <image href="data:image/png;base64,${logoPng.toString('base64')}" x="880" y="250" width="160" height="160"/>
  <text x="960" y="500" text-anchor="middle" font-family="Segoe UI" font-size="44" fill="#9fb3d1">Bible Display</text>
  <text x="960" y="610" text-anchor="middle" font-family="Segoe UI" font-weight="600" font-size="72" fill="#ffffff">${escapeXml(title)}</text>
</svg>`
}

/** The small label above the "On the monitor or projector" inset. */
export function labelSvg(text = 'On the monitor or projector'): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="36" viewBox="0 0 480 36">
  <rect x="0" y="4" width="300" height="32" rx="6" fill="#000000" fill-opacity="0.75"/>
  <text x="150" y="27" text-anchor="middle" font-family="Segoe UI" font-weight="600" font-size="20" fill="#ffffff">${escapeXml(text)}</text>
</svg>`
}

export function renderPng(svg: string, out: string): void {
  const png = new Resvg(svg, { font: { loadSystemFonts: true, defaultFontFamily: 'Segoe UI' } }).render().asPng()
  writeFileSync(out, png)
}
