// W5 perf audit: duplicate-code and dependency-usage checks.
// 1. For every built chunk, list which other chunks statically import it and
//    which import() it (from the Vite manifest) -> spot shared modules that are
//    duplicated across route chunks.
// 2. For each declared dependency, count how many source files reference it.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../..')
const DIST = path.join(ROOT, 'dist')
const manifest = JSON.parse(fs.readFileSync(path.join(DIST, '.vite/manifest.json'), 'utf8'))
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))

const files = Object.values(manifest).filter((e) => e?.file).map((e) => e.file)
console.log('=== chunk graph (static imports) ===')
for (const [key, e] of Object.entries(manifest)) {
  if (!e?.file) continue
  const imports = (e.imports ?? []).filter(Boolean)
  const dyn = (e.dynamicImports ?? []).filter(Boolean)
  if (!imports.length && !dyn.length) continue
  const name = (x) => {
    const m = manifest[x]
    return m ? path.basename(m.file) : x
  }
  console.log(
    `${path.basename(e.file).padEnd(34)} imports: ${imports.map(name).join(' ') || '-'} | import(): ${
      dyn.map(name).join(' ') || '-'
    }`,
  )
}

// duplicated modules: a source file that appears in more than one chunk's
// `src` list is inlined into several chunks
console.log('\n=== modules listed by more than one chunk ===')
const owners = new Map()
for (const [key, e] of Object.entries(manifest)) {
  if (!e?.file) continue
  for (const s of e.src ?? []) {
    if (!owners.has(s)) owners.set(s, new Set())
    owners.get(s).add(path.basename(e.file))
  }
}
let dupes = 0
for (const [s, set] of owners) {
  if (set.size > 1) {
    dupes++
    console.log(`  ${s} -> ${[...set].join(', ')}`)
  }
}
console.log(`(${dupes} duplicated source modules)`)

console.log('\n=== declared dependencies: source references ===')
function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) walk(full, acc)
    else if (/\.(ts|vue|js|mjs|css|json)$/.test(e.name) && !e.name.endsWith('.test.ts')) acc.push(full)
  }
  return acc
}
const srcs = walk(path.join(ROOT, 'src')).concat(walk(path.join(ROOT, 'scripts')))
for (const dep of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) {
  const hits = srcs.filter((f) => fs.readFileSync(f, 'utf8').includes(dep))
  console.log(`  ${dep.padEnd(34)} ${hits.length} file(s)${hits.length ? ': ' + hits.slice(0, 3).map((h) => path.relative(ROOT, h)).join(', ') : '  <-- UNUSED'}`)
}

// which lucide icons are actually referenced
console.log('\n=== lucide-vue-next named imports ===')
const icons = new Map()
for (const f of srcs) {
  const text = fs.readFileSync(f, 'utf8')
  const re = /import\s*\{([^}]*)\}\s*from\s*'lucide-vue-next'/g
  let m
  while ((m = re.exec(text))) {
    for (const raw of m[1].split(',')) {
      const n = raw.trim().split(/\s+as\s+/)[0]
      if (n) icons.set(n, (icons.get(n) ?? 0) + 1)
    }
  }
}
console.log(`  ${icons.size} distinct icons: ${[...icons.keys()].sort().join(', ')}`)