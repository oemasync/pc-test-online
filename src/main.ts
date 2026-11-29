import './styles/index.css'
import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'

async function bootstrap() {
  const { i18n } = await import('./i18n')
  const app = createApp(App)
  app.use(router)
  app.use(i18n)
  app.mount('#app')
}

void bootstrap()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('service worker registration failed', err)
    })
  })
}
