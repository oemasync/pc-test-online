// Escape-from-fullscreen at 6b922dc, plus the 320px icon-btn width.
import { launch, newPage, saveJson } from './lib.mjs'

const R = {}
const browser = await launch()
try {
  const p = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
  await p.goto('http://localhost:4203/test/display', { waitUntil: 'load', timeout: 120000 })
  await p.locator('h1').first().waitFor({ timeout: 90000 })
  await p.waitForTimeout(1200)
  const ack = p.getByRole('button', { name: /i understand/i })
  if (await ack.count()) await ack.click({ timeout: 60000 })
  const start = p.locator('[data-testid="runner-start"]')
  await start.scrollIntoViewIfNeeded()
  await start.click({ timeout: 60000 })
  await p.waitForTimeout(600)
  R.afterStart = await p.evaluate(() => ({
    fs: Boolean(document.fullscreenElement),
    hud: Boolean(document.querySelector('[data-testid="runner-hud"]')),
    progress: document.querySelector('[data-testid="runner-progress"]')?.textContent?.trim(),
  }))
  // real browser Esc leaves fullscreen; mirror that and fire fullscreenchange
  await p.evaluate(() => document.exitFullscreen())
  await p.waitForTimeout(700)
  R.afterEsc = await p.evaluate(() => ({
    fs: Boolean(document.fullscreenElement),
    hudPreview: document.querySelector('[data-testid="runner-hud"]')?.className,
    exitBtn: Boolean(document.querySelector('[data-testid="runner-exit"]')),
    progress: document.querySelector('[data-testid="runner-progress"]')?.textContent?.trim(),
  }))
  await p.context().close()

  // 320 icon buttons: computed width vs the 32px rule
  const q = await newPage(browser, { scheme: 'light', width: 320, height: 900 })
  await q.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
  await q.locator('.icon-btn').first().waitFor({ state: 'attached', timeout: 90000 })
  await q.waitForTimeout(900)
  R.iconBtns320 = await q.evaluate(() =>
    [...document.querySelectorAll('.icon-btn')].map((b) => {
      const r = b.getBoundingClientRect()
      const cs = getComputedStyle(b)
      return { name: (b.getAttribute('aria-label') ?? b.textContent ?? '').trim().slice(0, 18), w: Math.round(r.width), h: Math.round(r.height), cssW: cs.width, flexShrink: cs.flexShrink }
    }),
  )
  await q.context().close()
} finally {
  await browser.close()
}
saveJson('escape-check.json', R)
console.log(JSON.stringify(R, null, 1))