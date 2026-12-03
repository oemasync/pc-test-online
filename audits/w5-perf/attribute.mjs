// W5 perf audit: per-chunk module attribution.
// Parses each built chunk and counts how many module specifiers it contains,
// grouped by package / src area, so we can see what each chunk actually holds.
// Also estimates duplicated code: the same module id string appearing in more
// than one chunk of the same route.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../..')
const DIST = path.join(ROOT, 'dist')
const assets = path.join(DIST, 'assets')

function classify(spec) {
  if (spec.startsWith('\0')) return 'virtual'
  if (spec.includes('node_modules')) {
    const m = /node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(spec)
    return m ? `pkg:${m[1]}` : 'pkg:?'
  }
  if (spec.includes('/src/')) {
    const m = /\/src\/([^/]+)/.exec(spec)
    return m ? `src:${m[1]}` : 'src:?'
  }
  return 'other'
}

const rows = []
const moduleOwners = new Map() // module id -> Set(chunk)
for (const f of fs.readdirSync(assets).filter((x) => x.endsWith('.js'))) {
  const text = fs.readFileSync(path.join(assets, f), 'utf8')
  const specs = new Set()
  // rollup/rolldown emits `import ... from "mod"` / `import("mod")` and leaves
  // the original module path in comments only in dev; in prod the specifiers
  // survive as plain string literals in the import statements.
  for (const m of text.matchAll(/from\s*["']([^"']+)["']/g)) specs.add(m[1])
  for (const m of text.matchAll(/import\(\s*["']([^"']+)["']\s*\)/g)) specs.add(m[1])
  const counts = {}
  for (const s of specs) {
    const k = classify(s)
    counts[k] = (counts[k] ?? 0) + 1
    if (!moduleOwners.has(s)) moduleOwners.set(s, new Set())
    moduleOwners.get(s).add(f)
  }
  const top = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([k, v]) => `${k}=${v}`)
    .join(' ')
  rows.push({ file: f, bytes: fs.statSync(path.join(assets, f)).size, specs: specs.size, top })
}
rows.sort((a, b) => b.bytes - a.bytes)
for (const r of rows.slice(0, 30)) {
  console.log(`${r.file.padEnd(36)} ${String(r.bytes).padStart(7)}  specs=${String(r.specs).padStart(4)}  ${r.top}`)
}

// how many module specifiers appear in more than one chunk
let shared = 0
const sharedList = []
for (const [s, set] of moduleOwners) {
  if (set.size > 1) {
    shared++
    sharedList.push([s, set.size])
  }
}
console.log(`\n${shared} module specifiers appear in >1 chunk`)
sharedList.sort((a, b) => b[1] - a[1])
for (const [s, n] of sharedList.slice(0, 20)) console.log(`  ${n}x ${s}`)