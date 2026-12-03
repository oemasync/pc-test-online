// W5 perf audit: static server for dist/ with the SHIPPED nginx security headers
// and cache policy, plus request logging for later offline analysis.
// Read-only with respect to the product; writes nothing outside audits/w5-perf.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../..')
const DIST = path.join(ROOT, 'dist')
const CONF = path.join(ROOT, 'nginx', 'security-headers.conf')
const PORT = Number(process.env.PERF_PORT ?? 4204)

const headers = {}
for (const line of fs.readFileSync(CONF, 'utf8').split('\n')) {
  const m = line.match(/^\s*add_header\s+(\S+)\s+"((?:[^"\\]|\\.)*)"\s*(always)?\s*;/)
  if (m) headers[m[1]] = m[2].replace(/\\"/g, '"')
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url ?? '/').split('?')[0]
  let filePath = path.join(DIST, urlPath)
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) filePath = path.join(DIST, 'index.html')
  const ext = path.extname(filePath).toLowerCase()
  try {
    const data = fs.readFileSync(filePath)
    res.statusCode = 200
    res.setHeader('Content-Type', MIME[ext] ?? 'application/octet-stream')
    for (const [k, v] of Object.entries(headers)) res.setHeader(k, v)
    if (urlPath.startsWith('/assets/')) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
    } else if (['/', '/index.html', '/sw.js', '/manifest.webmanifest'].includes(urlPath)) {
      res.setHeader('Cache-Control', 'no-cache')
    }
    console.log(`${req.method} ${urlPath} ${res.statusCode} ${data.length}`)
    res.end(data)
  } catch {
    res.statusCode = 404
    res.end('not found')
    console.log(`${req.method} ${urlPath} 404`)
  }
})

server.listen(PORT, '127.0.0.1', () => console.log(`serving dist on http://127.0.0.1:${PORT}`))