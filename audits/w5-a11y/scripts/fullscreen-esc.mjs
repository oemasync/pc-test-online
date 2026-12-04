// Does the keyboard handler that claims "Esc exits fullscreen" actually exit?
// Compares the real product code path with a control (document.exitFullscreen).
import { launch, newPage, saveJson } from './lib.mjs'

const out = {}
const browser = await launch()
try {
  // ---- product path: click Start fullscreen test, then Escape ----
  {
    const page = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await page.goto('http://localhost:4203/test/display')
    await page.locator('h1').first().waitFor({ timeout: 30000 })
    // accept the photosensitivity gate if present
    const understood = page.getByRole('button', { name: /i understand/i })
    if (await understood.count()) await understood.click()
    await page.evaluate(() => {
      window.__log = []
      const origReq = Element.prototype.requestFullscreen
      Element.prototype.requestFullscreen = function (...a) {
        window.__log.push('requestFullscreen')
        return origReq ? origReq.apply(this, a) : Promise.resolve()
      }
      const origExit = Document.prototype.exitFullscreen
      Document.prototype.exitFullscreen = function (...a) {
        window.__log.push('exitFullscreen')
        return origExit ? origExit.apply(this, a) : Promise.resolve()
      }
      document.addEventListener('fullscreenchange', () => window.__log.push('fullscreenchange:' + Boolean(document.fullscreenElement)))
    })
    const start = page.locator('[data-testid="runner-start"]')
    await start.scrollIntoViewIfNeeded()
    await start.click()
    await page.waitForTimeout(600)
    out.afterStart = await page.evaluate(() => ({
      log: window.__log.slice(),
      fullscreen: Boolean(document.fullscreenElement),
      overlay: document.documentElement.getAttribute('data-fake-fs'),
      hudVisible: (() => {
        const hud = document.querySelector('[data-testid="runner-hud"]')
        return hud ? getComputedStyle(hud).opacity : null
      })(),
    }))
    await page.keyboard.press('Escape')
    await page.waitForTimeout(600)
    out.afterEsc = await page.evaluate(() => ({
      log: window.__log.slice(),
      fullscreen: Boolean(document.fullscreenElement),
    }))
    // control: does document.exitFullscreen itself work headless?
    out.control = await page.evaluate(async () => {
      const el = document.documentElement
      let req = 'n/a'
      try {
        await el.requestFullscreen()
        req = 'ok:' + Boolean(document.fullscreenElement)
      } catch (e) {
        req = 'threw:' + e.name
      }
      let ex = 'n/a'
      try {
        await document.exitFullscreen()
        ex = 'ok:' + Boolean(document.fullscreenElement)
      } catch (e) {
        ex = 'threw:' + e.name
      }
      return { req, ex }
    })
    console.log('product:', JSON.stringify(out))
    await page.context().close()
  }
} finally {
  await browser.close()
}
saveJson('fullscreen-esc.json', out)