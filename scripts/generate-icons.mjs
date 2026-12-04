// Renders the PNG app icons from public/favicon.svg.
//
//   node scripts/generate-icons.mjs                 # public/favicon.png, icon-192.png, icon-512.png
//   node scripts/generate-icons.mjs --shots <dir>   # also write icon-64.png + icon-512.png there
//
// ImageMagick (`magick`), rsvg-convert and sharp are not installed on the build
// host, so this renders with the Chromium that Playwright already provides as a
// dev dependency. The SVG is drawn edge to edge in a transparent page and
// captured at the exact pixel size, so the maskable safe zone in the source
// geometry is preserved.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const SVG = path.join(ROOT, 'public', 'favicon.svg')

const args = process.argv.slice(2)
const shotsIndex = args.indexOf('--shots')
const SHOTS = shotsIndex >= 0 ? args[shotsIndex + 1] : undefined
if (shotsIndex >= 0 && !SHOTS) {
  throw new Error('--shots needs a directory argument')
}

const svg = readFileSync(SVG, 'utf8')
const targets = [
  { size: 32, out: path.join(ROOT, 'public', 'favicon.png') },
  { size: 192, out: path.join(ROOT, 'public', 'icon-192.png') },
  { size: 512, out: path.join(ROOT, 'public', 'icon-512.png') },
]
if (SHOTS) {
  targets.push({ size: 64, out: path.join(SHOTS, 'icon-64.png') })
  targets.push({ size: 512, out: path.join(SHOTS, 'icon-512.png') })
}

const browser = await chromium.launch()
try {
  for (const { size, out } of targets) {
    const page = await browser.newPage({
      viewport: { width: size, height: size },
      deviceScaleFactor: 1,
    })
    await page.setContent(
      `<style>html,body{margin:0;padding:0;background:transparent}svg{display:block;width:100%;height:100%}</style>${svg}`
    )
    await page.screenshot({ path: out, omitBackground: true })
    await page.close()
    console.log(`rendered ${out} (${size}x${size})`)
  }
} finally {
  await browser.close()
}