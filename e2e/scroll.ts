import type { Page } from '@playwright/test'

/**
 * Walk the whole page so lazily-mounted content (the /kit sections, F2) is in
 * the DOM before a spec asserts on it. Without this a scan or a computed-style
 * assertion only sees the sections near the top.
 *
 * Each step waits two frames: one for the IntersectionObserver callback to
 * fire, one for Vue to render the section it unblocked.
 */
function oneFrame(): Promise<void> {
  return new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve())
  })
}

async function walkInPage(): Promise<void> {
  const step = Math.max(1, Math.round(window.innerHeight * 0.75))
  for (let y = 0; y <= document.documentElement.scrollHeight; y += step) {
    window.scrollTo(0, y)
    await oneFrame()
    await oneFrame()
  }
  window.scrollTo(0, 0)
  await oneFrame()
  await oneFrame()
}

export async function walkPage(page: Page): Promise<void> {
  await page.evaluate(walkInPage)
}

function twoFramesInPage(): Promise<void> {
  return new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve())
    })
  })
}

/** Wait for two painted frames (the settle condition used by a11y/theme specs). */
export async function waitTwoFrames(page: Page): Promise<void> {
  await page.evaluate(twoFramesInPage)
}
