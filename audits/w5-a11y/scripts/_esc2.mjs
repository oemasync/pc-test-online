import { launch, newPage } from './lib.mjs'
const b = await launch()
const p = await newPage(b, { scheme: 'light', width: 1280, height: 900 })
await p.goto('http://localhost:4203/test/display', { waitUntil: 'load', timeout: 120000 })
await p.locator('h1').first().waitFor({ timeout: 90000 })
const ack = p.getByRole('button', { name: /i understand/i })
if (await ack.count()) await ack.click({ timeout: 60000 })
const start = p.locator('[data-testid="runner-start"]')
await start.scrollIntoViewIfNeeded()
await start.click({ timeout: 60000 })
await p.waitForTimeout(500)
const s1 = await p.evaluate(() => ({
  fs: Boolean(document.fullscreenElement),
  gate: Boolean(document.querySelector('.runner__gate')),
  hudPreview: document.querySelector('[data-testid="runner-hud"]')?.className,
  progress: document.querySelector('[data-testid="runner-progress"]')?.textContent?.trim(),
}))
// simulate what a REAL browser does on Esc: leave fullscreen, fire fullscreenchange
await p.evaluate(() => document.exitFullscreen())
await p.waitForTimeout(500)
const s2 = await p.evaluate(() => ({
  fs: Boolean(document.fullscreenElement),
  gate: Boolean(document.querySelector('.runner__gate')),
  hudPreview: document.querySelector('[data-testid="runner-hud"]')?.className,
  progress: document.querySelector('[data-testid="runner-progress"]')?.textContent?.trim(),
  exitBtn: Boolean(document.querySelector('[data-testid="runner-exit"]')),
}))
console.log('after start   :', JSON.stringify(s1))
console.log('after native Esc:', JSON.stringify(s2))
await b.close()
