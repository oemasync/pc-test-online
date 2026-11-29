import './styles/index.css'
import { createApp } from 'vue'
import { router } from './router'

/**
 * Resolve the theme before the first render. App.vue owns the theme afterwards, but
 * setting the attribute only after mount makes every colour transition animate from
 * the OS default on first paint (a visible flash, and a mid-transition frame that
 * fails contrast checks).
 */
function applyInitialTheme(): void {
  let mode: string | null = null
  try {
    mode = localStorage.getItem('pc-test-online:theme')
  } catch {
    /* storage unavailable */
  }
  if (mode !== 'system' && mode !== 'dark' && mode !== 'light') mode = null
  const resolved =
    mode ?? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
  document.documentElement.setAttribute('data-theme', resolved)
}

async function bootstrap() {
  applyInitialTheme()
  // App pulls in the i18n bundle and the test-module registry, so it stays out of
  // the entry chunk to keep the entry within ENTRY_BUDGET_GZIP.
  const { default: App } = await import('./App.vue')
  const { i18n } = await import('./i18n')
  const app = createApp(App)
  app.use(router)
  app.use(i18n)
  app.mount('#app')
  // The theme was resolved before the first render. Commit the initial computed
  // styles while transitions are still disabled, then re-enable them: dropping the
  // guard before the first style resolution makes every colour animate from the
  // pre-paint default (a visible flash, and a mid-transition frame that fails
  // contrast checks).
  void document.documentElement.offsetHeight
  requestAnimationFrame(() => document.documentElement.classList.remove('theme-booting'))
}

void bootstrap()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('service worker registration failed', err)
    })
  })
}