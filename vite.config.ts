import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { injectIntoHtml } from './scripts/htmlInject.ts'
import { selectFirstViewportFonts } from './scripts/fontPreloads.ts'
import { httpsOptions } from './scripts/httpsOptions.ts'
import { readMetaCsp } from './scripts/pagesCsp.ts'
import { isPrecached, precacheUrl } from './scripts/precache.ts'

// HTTPS is opt-in (HTTPS=1 or HTTPS_CERT/HTTPS_KEY) so CI, e2e and the size /
// CSP checks keep serving plain http. See README "Testing over HTTPS".
const https = httpsOptions(process.env, (file) => fs.readFileSync(file, 'utf8'))

// The default build (no BASE_PATH) stays at base "/", which is what nginx /
// Coolify and the :4300 preview serve. BASE_PATH is opt-in for GitHub Pages
// (a project site lives under /<repo>/), so every other deploy is untouched.
const base = process.env.BASE_PATH ?? '/'
const pages = base !== '/'

/** A base-aware absolute URL for a file that lives at the dist root. */
function rootUrl(file: string): string {
  return `${base}${file}`
}

/** The index.html marker the Pages build replaces with the meta CSP tag. */
const CSP_META_PLACEHOLDER =
  '<!-- CSP_META: the Pages build (BASE_PATH) replaces this with a meta CSP tag -->'

function precacheManifestPlugin() {
  let outDir = 'dist'
  return {
    name: 'precache-manifest',
    apply: 'build' as const,
    configResolved(config: { build: { outDir: string } }) {
      outDir = config.build.outDir
    },
    closeBundle() {
      const dist = path.resolve(process.cwd(), outDir)
      const assetsDir = path.join(dist, 'assets')
      const htmlPath = path.join(dist, 'index.html')
      const emitted = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : []

      // Preload the two latin-subset variable fonts the first viewport uses
      // (Inter for body and hero, JetBrains Mono for the numeric readouts).
      // Without this the font is discovered only after the CSS is parsed, the
      // first paint uses the fallback face, and the hero reflows when the web
      // font lands - measured as the entire CLS on / (0.054 at 1440x900).
      const fonts = selectFirstViewportFonts(emitted).map((f) => {
        const href = rootUrl(['assets', f].join('/'))
        return `    <link rel="preload" href="${href}" as="font" type="font/woff2" crossorigin />`
      })
      const fontCount = injectIntoHtml(htmlPath, '<!--FONT_PRELOADS-->', fonts)
      if (fontCount > 0) console.log(`html preloads: ${fontCount} fonts`)

      if (pages) {
        // GitHub Pages cannot send custom headers, so the Pages build carries the
        // nginx CSP as a meta tag instead (frame-ancestors and friends dropped:
        // a meta policy cannot express them). The default build keeps the header.
        const csp = readMetaCsp(path.join(process.cwd(), 'nginx', 'security-headers.conf'))
        const meta = `    <meta http-equiv="Content-Security-Policy" content="${csp}" />`
        const injected = injectIntoHtml(htmlPath, CSP_META_PLACEHOLDER, [meta])
        if (injected === 0)
          throw new Error('pages build: CSP_META placeholder missing from index.html')
        // Pages serves 404.html for unknown paths: a copy of index.html makes
        // /<repo>/test/webcam render the app instead of the Pages 404 page.
        fs.copyFileSync(htmlPath, path.join(dist, '404.html'))
        // .nojekyll keeps Jekyll from ignoring files/dirs that start with "_".
        fs.writeFileSync(path.join(dist, '.nojekyll'), '')
        console.log('pages build: 404.html + .nojekyll written, meta CSP injected')
      }

      function walk(dir: string): string[] {
        const res: string[] = []
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name)
          if (entry.isDirectory()) res.push(...walk(full))
          else res.push(full)
        }
        return res
      }
      const files = walk(dist)
        .map((f) => path.relative(dist, f).split(path.sep).join('/'))
        .filter((f) => isPrecached(f, base))
        .map((f) => precacheUrl(f, base))
        .sort()
      const hash = crypto.createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 8)
      const swPath = path.join(dist, 'sw.js')
      let sw = fs.readFileSync(swPath, 'utf8')
      sw = sw.replace('"__PRECACHE_MANIFEST__"', JSON.stringify(files))
      sw = sw.replace(/__BUILD_VERSION__/g, hash)
      fs.writeFileSync(swPath, sw)
      console.log(`precache manifest: ${files.length} files, build ${hash}`)
    },
  }
}

export default defineConfig({
  base,
  plugins: [vue(), precacheManifestPlugin()],
  ...(https ? { server: { https }, preview: { https } } : {}),
  resolve: {
    alias: {
      '@': '/src',
    },
  },
  test: {
    // V10: measured on this host. 'vmThreads' was tried and REJECTED: vitest
    // itself reports happy-dom creation as 47% of tracked time (84 envs, 975s)
    // and recommends vmThreads, which keeps per-file isolation (a fresh VM
    // context per test file). But measured wall time for the full suite was
    // forks 1306s vs vmThreads >2873s (still running when the host load average
    // passed 260) — vmThreads was slower here, so the default 'forks' is kept
    // and this comment records the measurement.
    // Local and CI use the same budget on purpose. The loaded machine is the
    // developer's own, which may be heavily loaded, not the GitHub runner, so a
    // 5s local budget against CI's 20s made the same commit red locally and
    // green in CI. One number means "green" means the same thing in both places.
    testTimeout: 20000,
    hookTimeout: 20000,
    environment: 'happy-dom',
    globals: false,
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.ts', 'src/**/*.vue'],
      // Without this a failing test writes no report at all, so the floors below
      // go unverified in exactly the runs where you want them checked.
      reportOnFailure: true,
      // Ratchet: every floor is a few points under the coverage measured on main
      // (2026-12-05, commit 158ee9e), so today's code passes and a large
      // regression fails. Per-module floors under src/tests/** rather than one
      // glob: a single aggregate lets one module collapse behind the others,
      // while a per-module floor makes each module its own ratchet.
      thresholds: {
        // Global totals: 83.08 / 75.02 / 84.09 / 85.27 measured.
        lines: 82,
        branches: 72,
        functions: 81,
        statements: 80,
        'src/core/**': { lines: 90, branches: 90, functions: 90, statements: 90 },
        'src/lib/**': { lines: 90, branches: 90, functions: 90, statements: 90 },
        // src/ui 89.47 / 81.91 / 93.18 / 91.53, kit 94.87 / 83.42 / 100 /
        // 98.64, shell 96.95 / 97.29 / 91.48 / 96.5, views 71.89 / 61.25 /
        // 71.87 / 75.71 measured.
        'src/ui/**': { lines: 86, branches: 78, functions: 90, statements: 86 },
        'src/ui/kit/**': { lines: 91, branches: 80, functions: 97, statements: 91 },
        'src/ui/shell/**': { lines: 93, branches: 94, functions: 88, statements: 93 },
        'src/views/**': { lines: 68, branches: 58, functions: 68, statements: 68 },
        // src/tests/<id> measured (stmts / branch / funcs / lines).
        'src/tests/battery/**': { statements: 90, branches: 81, functions: 91, lines: 91 },
        'src/tests/benchmark/**': { statements: 72, branches: 70, functions: 80, lines: 74 },
        'src/tests/camera-back/**': { statements: 70, branches: 90, functions: 45, lines: 70 },
        'src/tests/camera-front/**': { statements: 70, branches: 90, functions: 45, lines: 70 },
        'src/tests/display/**': { statements: 84, branches: 77, functions: 85, lines: 85 },
        'src/tests/flashlight/**': { statements: 82, branches: 72, functions: 78, lines: 83 },
        'src/tests/gamepad/**': { statements: 74, branches: 67, functions: 80, lines: 77 },
        'src/tests/keyboard/**': { statements: 82, branches: 69, functions: 87, lines: 83 },
        'src/tests/microphone/**': { statements: 82, branches: 66, functions: 80, lines: 85 },
        'src/tests/mouse/**': { statements: 76, branches: 71, functions: 77, lines: 77 },
        // M2-MOTION raised this to 93.83 / 85.55 / 96.59 / 94.79 measured;
        // the audit fixes (gravityTilt, permission guard) measured
        // 92.51 / 85.22 / 96.42 / 94.85, a few points under each.
        'src/tests/sensors/**': { statements: 88, branches: 81, functions: 92, lines: 91 },
        'src/tests/speakers/**': { statements: 69, branches: 55, functions: 68, lines: 72 },
        'src/tests/system/**': { statements: 86, branches: 79, functions: 84, lines: 87 },
        'src/tests/touch/**': { statements: 76, branches: 71, functions: 87, lines: 78 },
        'src/tests/webcam/**': { statements: 87, branches: 83, functions: 88, lines: 89 },
        // M2 additions, measured (stmts / branch / funcs / lines):
        // vibration 96.47 / 89.79 / 93.33 / 97.26, location 94.93 / 92 / 95.55 /
        // 95.55, nfc 91.01 / 84 / 92.85 / 94.87. Floors sit a few points under.
        'src/tests/vibration/**': { statements: 92, branches: 85, functions: 89, lines: 93 },
        'src/tests/location/**': { statements: 91, branches: 88, functions: 91, lines: 91 },
        'src/tests/nfc/**': { statements: 87, branches: 80, functions: 88, lines: 90 },
      },
    },
  },
  build: {
    outDir: 'dist',
    manifest: true,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (
            id.includes('node_modules/vue/') ||
            id.includes('node_modules/vue-router/') ||
            id.includes('node_modules/vue-i18n/')
          ) {
            return 'vendor-vue'
          }
          return null
        },
      },
    },
  },
})
