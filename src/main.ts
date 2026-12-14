import './styles/index.css'
import { createApp } from 'vue'
import { router } from './router'
import { applyInitialTheme } from './ui/shell/theme'
import { renderFallback } from './bootFallback'

async function bootstrap() {
  // Resolve the theme before the first render: App.vue owns the theme afterwards, but
  // setting the attribute only after mount makes every colour transition animate from
  // the OS default on first paint (a visible flash, and a mid-transition frame that
  // fails contrast checks). index.html already did this synchronously from
  // public/theme-boot.js; this call is the same resolution for the dev server and a
  // no-op when the attribute is already correct.
  applyInitialTheme()
  // App pulls in the i18n bundle and the test-module registry, so it stays out of
  // the entry chunk to keep the entry within ENTRY_BUDGET_GZIP.
  const { default: App } = await import('./App.vue')
  const { i18n } = await import('./i18n')
  const app = createApp(App)
  app.use(router)
  app.use(i18n)
  // Resolve the first navigation before mounting: otherwise the active-route
  // class lands a tick later, after the theme-booting guard is off, and the tab
  // pills animate in from their inactive colour on every page load.
  await router.isReady()
  app.mount('#app')
  // The theme was resolved before the first render. Commit the initial computed
  // styles while transitions are still disabled, then re-enable them: dropping the
  // guard before the first style resolution makes every colour animate from the
  // pre-paint default (a visible flash, and a mid-transition frame that fails
  // contrast checks).
  //
  // Two frames, not one: the router applies the active-route classes during the
  // mount tick, so the tab pills' first computed colour is the active one. Removing
  // the guard after one frame can land between the class being added and its style
  // being resolved, which animates the pill in on every page load.
  // Reading the border box forces the style/layout commit the guard needs.
  document.documentElement.getBoundingClientRect()
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      document.documentElement.classList.remove('theme-booting')
    })
  })
}

bootstrap().catch(renderFallback)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    // BASE_URL is "/" at the root and "/<repo>/" on GitHub Pages: registering
    // with that scope keeps the worker (and its caches) under the sub-path.
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .catch((err) => {
        console.warn('service worker registration failed', err)
      })
  })
}
