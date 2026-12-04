/**
 * Last-resort UI for a bootstrap() failure (W5 review #2): a chunk 404, a CSP
 * violation, or an error in the module graph. `void bootstrap()` used to drop
 * the rejection, leaving the tester with the theme-booting guard on and an empty
 * #app.
 *
 * Built with DOM APIs only — no innerHTML, no inline style attribute strings, no
 * network — so it survives a strict CSP. `theme-booting` is removed here: the
 * guard sets opacity:0 on everything, so leaving it on would hide the message.
 */
export function renderFallback(err: unknown): void {
  console.error('app bootstrap failed', err)
  // The guard sets opacity:0 on everything, so it must come off even when there
  // is no #app to render into: a hidden page is worse than a blank one.
  document.documentElement.classList.remove('theme-booting')
  const root = document.getElementById('app')
  if (!root) return

  const main = document.createElement('main')
  main.className = 'boot-fallback'
  main.setAttribute('role', 'alert')

  const title = document.createElement('h1')
  title.className = 'boot-fallback__title'
  title.textContent = "This page couldn't start"
  main.appendChild(title)

  const body = document.createElement('p')
  body.className = 'boot-fallback__body'
  body.textContent = 'Something stopped the app from loading. Reload the page to try again.'
  main.appendChild(body)

  const retry = document.createElement('button')
  retry.className = 'boot-fallback__retry'
  retry.type = 'button'
  retry.textContent = 'Reload'
  retry.addEventListener('click', () => window.location.reload())
  main.appendChild(retry)

  root.replaceChildren(main)
}
