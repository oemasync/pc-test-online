// W5 perf audit: per-chunk raw + gzip sizes and contents, from dist/.vite/manifest.json.
// Read-only. Writes audits/w5-perf/chunks.json and prints a table.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../..')
const DIST = path.join(ROOT, 'dist')
const OUT = path.join(__dirname, 'chunks.json')

const manifest = JSON.parse(fs.readFileSync(path.join(DIST, '.vite/manifest.json'), 'utf8'))

function size(p) {
  const b = fs.readFileSync(p)
  return { raw: b.length, gzip: zlib.gzipSync(b).length }
}

const byFile = new Map()
for (const [key, e] of Object.entries(manifest)) {
  if (!e || !e.file) continue
  const abs = path.join(DIST, e.file)
  if (!fs.existsSync(abs)) continue
  let s = byFile.get(e.file)
  if (!s) {
    s = { ...size(abs), isEntry: false, isDynamicEntry: false, src: [], importers: [], css: [] }
    byFile.set(e.file, s)
  }
  if (e.isEntry) s.isEntry = true
  if (e.isDynamicEntry) s.isDynamicEntry = true
  s.src.push(key)
  for (const im of e.imports ?? []) s.importers.push(im)
  for (const c of e.css ?? []) s.css.push(c)
}

// dynamic chunk -> importer map (which manifest keys import() it)
const rows = []
for (const [file, s] of byFile) {
  const importers = new Set()
  for (const [key, e] of Object.entries(manifest)) {
    if (!e || !e.file) continue
    if ((e.imports ?? []).includes(file)) importers.add(key)
    if ((e.dynamicImports ?? []).includes(file)) importers.add(`import()<-${key}`)
  }
  rows.push({
    file,
    ...s,
    rawKB: Number((s.raw / 1024).toFixed(2)),
    gzipKB: Number((s.gzip / 1024).toFixed(2)),
    importers: [...importers],
  })
}
rows.sort((a, b) => b.raw - a.raw)

// css files
const cssFiles = fs.readdirSync(path.join(DIST, 'assets')).filter((f) => f.endsWith('.css'))
const css = cssFiles
  .map((f) => ({ file: f, ...size(path.join(DIST, 'assets', f)) }))
  .sort((a, b) => b.raw - a.raw)

// fonts / public assets
const fonts = fs
  .readdirSync(path.join(DIST, 'assets'))
  .filter((f) => f.endsWith('.woff2'))
  .map((f) => ({ file: f, ...size(path.join(DIST, 'assets', f)) }))

const pub = fs
  .readdirSync(DIST)
  .filter((f) => fs.statSync(path.join(DIST, f)).isFile())
  .map((f) => ({ file: f, ...size(path.join(DIST, f)) }))

const totalRaw = rows.reduce((a, r) => a + r.raw, 0)
const totalGzip = rows.reduce((a, r) => a + r.gzip, 0)

fs.writeFileSync(OUT, JSON.stringify({ rows, css, fonts, pub, totalRaw, totalGzip }, null, 2))

console.log(
  `${'file'.padEnd(44)} ${'rawKB'.padStart(9)} ${'gzKB'.padStart(8)}  entry dyn  importers`,
)
for (const r of rows) {
  console.log(
    `${r.file.padEnd(44)} ${String(r.rawKB).padStart(9)} ${String(r.gzipKB).padStart(8)}  ${
      r.isEntry ? 'E' : ' '
    }     ${r.isDynamicEntry ? 'D' : ' '}    ${r.importers.slice(0, 3).join(',')}`,
  )
}
console.log(`\nTOTAL js raw ${(totalRaw / 1024).toFixed(1)} KB, gzip ${(totalGzip / 1024).toFixed(1)} KB`)
console.log('\nCSS:')
for (const c of css) console.log(`  ${c.file.padEnd(40)} ${(c.raw / 1024).toFixed(2)} KB raw ${(c.gzip / 1024).toFixed(2)} gz`)
console.log('\nfonts:')
for (const f of fonts) console.log(`  ${f.file.padEnd(46)} ${(f.raw / 1024).toFixed(2)} KB`)
console.log('\npublic:')
for (const f of pub) console.log(`  ${f.file.padEnd(30)} ${(f.raw / 1024).toFixed(2)} KB`)