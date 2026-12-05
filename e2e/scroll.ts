import type { Page } from '@playwright/test'

/**
 * Walk the whole page so lazily-mounted content (the /kit sections, F2) is in
 * the DOM before a spec asserts on it. Without this a scan or a computed-style
 * assertion only sees the sections near the top.
 *
 * Each step waits two frames: one for the IntersectionObserver callback to
 * fire, one for Vue to render the section it unblocked.
 */
export async function walkPage(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const step = Math.max(1, Math.round(window.innerHeight * 0.75))
    const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))
    for (let y = 0; y <= document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y)
      await frame()
      await frame()
    }
    window.scrollTo(0, 0)
    await frame()
    await frame()
  })
}
