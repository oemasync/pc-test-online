// Service worker for pc-test-online (hand-written, no dependencies).
//
// Update strategy: "clean activate, network-first navigations".
//
//   1. The build id (__BUILD_VERSION__, replaced at build time by
//      vite.config.ts's precacheManifestPlugin) names both caches. A new deploy
//      therefore gets NEW cache names, so `install` can never read or overwrite
//      the previous deploy's entries.
//   2. `activate` deletes every cache whose name is not one of this build's two
//      names. Old caches are always removed on activate, so a returning user
//      does not accumulate one cache per deploy and does not keep stale
//      hashed assets around forever.
//   3. A returning user is never stuck on the old build. Navigations are
//      network-first: the request goes to the network and only falls back to
//      the cache when the network is unavailable. `clients.claim()` in
//      `activate` means the new worker controls the already-open page without
//      waiting for a reload, so the next navigation is served by the new build.
//   4. Hashed assets are cache-first and immutable by construction (the hash
//      changes with the content), so a cache hit is always correct.
const PRECACHE_NAME = 'pc-test-online-precache-__BUILD_VERSION__'
const RUNTIME_NAME = 'pc-test-online-runtime-__BUILD_VERSION__'

const PRECACHE_ASSETS = "__PRECACHE_MANIFEST__"

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PRECACHE_NAME)
      await cache.addAll(PRECACHE_ASSETS)
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter((k) => k !== PRECACHE_NAME && k !== RUNTIME_NAME)
          .map((k) => caches.delete(k)),
      )
      await self.clients.claim()
    })(),
  )
})

function isSameOrigin(url) {
  return url.origin === self.location.origin
}

function isNavigation(request) {
  return request.mode === 'navigate'
}

function isMedia(request, url) {
  if (request.destination === 'video' || request.destination === 'audio') return true
  if (request.headers.has('range')) return true
  if (url.protocol === 'blob:' || url.protocol === 'mediastream:') return true
  return false
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)

  // Never cache cross-origin requests or media streams: fall through to network.
  if (!isSameOrigin(url)) return
  if (isMedia(request, url)) return

  if (isNavigation(request)) {
    event.respondWith(
      (async () => {
        try {
          const network = await fetch(request)
          if (network.ok) {
            const cache = await caches.open(RUNTIME_NAME)
            event.waitUntil(cache.put(request, network.clone()))
          }
          return network
        } catch {
          const cached = await caches.match(request, { ignoreVary: true })
          if (cached) return cached
          const precache = await caches.open(PRECACHE_NAME)
          // Resolve index.html against this worker's own scope, not "/": on
          // GitHub Pages the app lives under /<repo>/, so a root-absolute
          // fallback would miss the precached copy.
          const fallback = await precache.match(new URL('index.html', self.registration.scope), {
            ignoreVary: true,
          })
          return fallback || Response.error()
        }
      })(),
    )
    return
  }

  // Cache-first for hashed assets and other same-origin GETs.
  event.respondWith(
    (async () => {
      try {
        const cached = await caches.match(request, { ignoreVary: true })
        if (cached) return cached
        const network = await fetch(request)
        if (network && network.ok) {
          const cache = await caches.open(RUNTIME_NAME)
          event.waitUntil(cache.put(request, network.clone()))
        }
        return network
      } catch {
        const cached = await caches.match(request, { ignoreVary: true })
        if (cached) return cached
        return Response.error()
      }
    })(),
  )
})