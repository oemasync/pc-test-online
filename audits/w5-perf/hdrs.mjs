// W5 perf audit: does the static server match nginx for the assets the audit
// relies on? Compares content-type + cache-control for the routes nginx defines.
import http from 'node:http'

const PORT = Number(process.env.PERF_PORT ?? 4204)
const paths = ['/', '/index.html', '/sw.js', '/manifest.webmanifest', '/theme-boot.js', '/icon-192.png', '/favicon.svg']

for (const p of paths) {
  const r = await fetch(`http://127.0.0.1:${PORT}${p}`)
  console.log(
    `${p.padEnd(24)} ${r.status} ${(r.headers.get('content-type') ?? '-').padEnd(40)} cache=${
      r.headers.get('cache-control') ?? '-'
    }`,
  )
}
const asset = await fetch(`http://127.0.0.1:${PORT}/assets/index-k8LRDb5z.js`)
console.log(`asset js`.padEnd(24), asset.status, asset.headers.get('content-type'), 'cache=', asset.headers.get('cache-control'))