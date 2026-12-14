import { createRouter, createWebHistory } from 'vue-router'

const CHUNK_RELOAD_KEY = 'pc-test-online:chunk-reload'

export function isChunkLoadError(err: unknown): boolean {
  let message = ''
  if (err instanceof Error) message = err.message
  else if (typeof err === 'string') message = err
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError/i.test(
    message,
  )
}

export function handleRouterError(err: unknown, to: { fullPath: string }): boolean {
  if (!isChunkLoadError(err)) return false
  let guardState: 'reloaded' | 'fresh' | 'unavailable'
  try {
    guardState = sessionStorage.getItem(CHUNK_RELOAD_KEY) === '1' ? 'reloaded' : 'fresh'
  } catch {
    guardState = 'unavailable'
  }
  if (guardState !== 'fresh') return false
  try {
    sessionStorage.setItem(CHUNK_RELOAD_KEY, '1')
  } catch {
    return false
  }
  window.location.assign(to.fullPath)
  return true
}

export const router = createRouter({
  // import.meta.env.BASE_URL is "/" for the default build and the BASE_PATH
  // (e.g. "/pc-test-online/") for the GitHub Pages build, so the same router
  // serves both the root deploy and a project sub-path.
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'overview', component: () => import('./views/OverviewPage.vue') },
    { path: '/test/:id', name: 'test', component: () => import('./views/TestPage.vue') },
    { path: '/report', name: 'report', component: () => import('./views/ReportPage.vue') },
    { path: '/summary', name: 'summary', redirect: '/report' },
    { path: '/kit', name: 'kit', component: () => import('./views/KitPage.vue') },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('./views/NotFoundPage.vue'),
    },
  ],
})

router.onError((err, to) => {
  handleRouterError(err, to)
})

router.afterEach(() => {
  try {
    sessionStorage.removeItem(CHUNK_RELOAD_KEY)
  } catch {
    // ignore
  }
})
