import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { injectIntoHtml } from './scripts/htmlInject.ts'
import { selectFirstViewportFonts } from './scripts/fontPreloads.ts'
import { httpsOptions } from './scripts/httpsOptions.ts'
import { readMetaCsp } from './scripts/pagesCsp.ts'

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
      const fonts = selectFirstViewportFonts(emitted).map(
        (f) => `    <link rel="preload" href="${rootUrl(`assets/${f}`)}" as="font" type="font/woff2" crossorigin />`
      )
      const fontCount = injectIntoHtml(htmlPath, '<!--FONT_PRELOADS-->', fonts)
      if (fontCount > 0) console.log(`html preloads: ${fontCount} fonts`)

      if (pages) {
        // GitHub Pages cannot send custom headers, so the Pages build carries the
        // nginx CSP as a meta tag instead (frame-ancestors and friends dropped:
        // a meta policy cannot express them). The default build keeps the header.
        const csp = readMetaCsp(path.join(process.cwd(), 'nginx', 'security-headers.conf'))
        const meta = `    <meta http-equiv="Content-Security-Policy" content="${csp}" />`
        const injected = injectIntoHtml(htmlPath, CSP_META_PLACEHOLDER, [meta])
        if (injected === 0) throw new Error('pages build: CSP_META placeholder missing from index.html')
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
        .map((f) => base + path.relative(dist, f).split(path.sep).join('/'))
        .filter((f) => {
          if (f === rootUrl('sw.js')) return false
          if (f.endsWith('.map')) return false
          if (f.startsWith(rootUrl('.vite/'))) return false
          return true
        })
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
    // CI runs on a loaded shared host, so allow slower tests to finish instead of flaking.
    testTimeout: process.env.CI ? 20000 : 5000,
    environment: 'happy-dom',
    globals: false,
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.ts', 'src/**/*.vue'],
      thresholds: {
        'src/core/**': { lines: 90, branches: 90, functions: 90, statements: 90 },
        'src/lib/**': { lines: 90, branches: 90, functions: 90, statements: 90 },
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
