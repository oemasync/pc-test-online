// W5 perf audit: what the entry chunk and the eagerly-loaded shell actually pull in.
// Walks the Vite manifest from index.html following STATIC imports only (the
// dynamicImports edges are the lazy ones) and reports the closure, its raw/gzip
// size, and the source modules each chunk holds.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../..')
const DIST = path.join(ROOT, 'dist')
const manifest = JSON.parse(fs.readFileSync(path.join(DIST, '.vite/manifest.json'), 'utf8'))

const byKey = new Map()
const byFile = new Map()
for (const [k, e] of Object.entries(manifest)) {
  if (!e?.file) continue
  byKey.set(k, e)
  byFile.set(e.file, { key: k, e })
}

function size(file) {
  const b = fs.readFileSync(path.join(DIST, file))
  return { raw: b.length, gzip: zlib.gzipSync(b).length }
}

function closure(startKeys) {
  const seen = new Set()
  const queue = [...startKeys]
  const dynEdges = []
  while (queue.length) {
    const k = queue.shift()
    if (seen.has(k)) continue
    const e = byKey.get(k)
    if (!e) continue
    seen.add(k)
    for (const i of e.imports ?? []) {
      const t = byKey.get(i)
      if (t && !seen.has(i)) queue.push(i)
    }
    for (const d of e.dynamicImports ?? []) {
      const t = byKey.get(d)
      if (t) dynEdges.push([k, d, t.file])
    }
  }
  return { seen, dynEdges }
}

const { seen, dynEdges } = closure(['index.html'])
let raw = 0
let gzip = 0
const rows = []
for (const k of seen) {
  const e = byKey.get(k)
  if (!e) continue
  const s = size(e.file)
  raw += s.raw
  gzip += s.gzip
  const rawSrc = e.src
  const srcmods = (Array.isArray(rawSrc) ? rawSrc : rawSrc ? [rawSrc] : []).filter(
    (x) => typeof x === 'string' && x.length > 3 && !x.endsWith('.css'),
  )
  rows.push({
    key: k,
    file: e.file,
    rawKB: Number((s.raw / 1024).toFixed(1)),
    gzipKB: Number((s.gzip / 1024).toFixed(1)),
    eager: true,
    src: srcmods.slice(0, 12),
  })
  if (e.css) for (const c of e.css) {
    const cs = size(c)
    raw += cs.raw
    gzip += cs.gzip
    rows.push({ key: `${k} (css)`, file: c, rawKB: Number((cs.raw / 1024).toFixed(1)), gzipKB: Number((cs.gzip / 1024).toFixed(1)), eager: true })
  }
}
rows.sort((a, b) => b.rawKB - a.rawKB)
console.log('=== eager closure of index.html (static imports only) ===')
for (const r of rows) {
  console.log(`${r.file.padEnd(36)} ${String(r.rawKB).padStart(7)}KB raw ${String(r.gzipKB).padStart(6)}KB gz  ${r.src?.join(' ') ?? ''}`)
}
console.log(`\nEAGER TOTAL: ${(raw / 1024).toFixed(1)} KB raw, ${(gzip / 1024).toFixed(1)} KB gzip`)
console.log('\n=== dynamic (lazy) edges from the eager closure ===')
const lazy = new Map()
for (const [from, to, file] of dynEdges) {
  if (!lazy.has(to)) lazy.set(to, { file, from: new Set() })
  lazy.get(to).from.add(from)
}
for (const [to, v] of [...lazy].sort()) {
  const e = byKey.get(to)
  const s = e ? size(e.file) : { raw: 0, gzip: 0 }
  console.log(
    `${to.padEnd(40)} ${String((s.raw / 1024).toFixed(1)).padStart(7)}KB raw ${String((s.gzip / 1024).toFixed(1)).padStart(6)}KB gz  <- ${[...v.from].join(',')}`,
  )
}

// fonts referenced by the eager CSS
console.log('\n=== fonts ===')
for (const f of fs.readdirSync(path.join(DIST, 'assets')).filter((x) => x.endsWith('.woff2'))) {
  const s = size(path.join('assets', f))
  console.log(`  ${f.padEnd(50)} ${(s.raw / 1024).toFixed(1)} KB`)
}
fs.writeFileSync(
  path.join(__dirname, 'closure.json'),
  JSON.stringify({ eagerTotalRaw: raw, eagerTotalGzip: gzip, rows, lazy: [...lazy].map(([k, v]) => ({ key: k, file: v.file, from: [...v.from] })) }, null, 2),
)