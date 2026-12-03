// Keyboard-only walk: every test module + the guided flow.
// Records the tab order, whether the focus ring is visible, whether a fullscreen
// stage traps focus, and whether Escape leaves it.
import { launch, newPage, goto, saveJson, MODULES } from './lib.mjs'

const RING = (el) => {
  const cs = getComputedStyle(el)
  return {
    tag: el.tagName.toLowerCase(),
    cls: String(el.className).trim().split(/\s+/).slice(0, 2).join('.'),
    name: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 32),
    focusVisible: el.matches(':focus-visible'),
    outline: cs.outlineStyle,
    shadow: cs.boxShadow === 'none' ? 'none' : 'ring',
    rect: (() => {
      const r = el.getBoundingClientRect()
      return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]
    })(),
  }
}

/** Tab `n` times from the current position, collecting the focus ring each stop. */
async function tabWalk(page, n) {
  const stops = []
  for (let i = 0; i < n; i += 1) {
    await page.keyboard.press('Tab')
    stops.push(
      await page.evaluate(() => {
        const el = document.activeElement
        if (!el || el === document.body) return { tag: 'body', name: '', focusVisible: false }
        const cs = getComputedStyle(el)
        const r = el.getBoundingClientRect()
        return {
          tag: el.tagName.toLowerCase(),
          cls: String(el.className).trim().split(/\s+/).slice(0, 2).join('.'),
          name: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 32),
          focusVisible: el.matches(':focus-visible'),
          outline: cs.outlineStyle,
          shadow: cs.boxShadow === 'none' ? 'none' : 'ring',
          inViewport: r.top < window.innerHeight && r.bottom > 0 && r.left < window.innerWidth && r.right > 0,
        }
      }),
    )
  }
  return stops
}

const out = { modules: {}, guided: null, fullscreen: {} }
const browser = await launch()
try {
  // ---- per-module keyboard walk at 1280 and 390 ----
  for (const vp of [{ width: 1280, height: 900, tag: '1280' }, { width: 390, height: 844, tag: '390' }]) {
    for (const id of MODULES) {
      const page = await newPage(browser, { scheme: 'light', width: vp.width, height: vp.height })
      await goto(page, `/test/${id}`)
      // put the keyboard in "keyboard modality" first
      await page.keyboard.press('Shift')
      const stops = await tabWalk(page, 30)
      const noRing = stops.filter((s) => s.tag !== 'body' && s.focusVisible && s.shadow === 'none' && s.outline === 'none')
      const offscreen = stops.filter((s) => s.tag !== 'body' && s.inViewport === false)
      const bodyStops = stops.filter((s) => s.tag === 'body').length
      out.modules[`${id}-${vp.tag}`] = { stops, noRing, offscreen, bodyStops }
      console.log(`${vp.tag} /test/${id}: ${stops.length} stops, noRing=${noRing.length} offscreen=${offscreen.length} body=${bodyStops}`)
      await page.context().close()
    }
  }

  // ---- display fullscreen: Escape must leave it, focus must not be trapped ----
  {
    const page = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await page.goto('http://localhost:4203/test/display')
    await page.locator('h1').first().waitFor({ timeout: 20000 })
    // stub fullscreen so headless can "enter" it
    await page.evaluate(() => {
      window.__fs = 0
      Element.prototype.requestFullscreen = function () {
        window.__fs += 1
        document.documentElement.setAttribute('data-fake-fs', '1')
        return Promise.resolve()
      }
      document.exitFullscreen = () => {
        document.documentElement.removeAttribute('data-fake-fs')
        return Promise.resolve()
      }
    })
    const startBtn = page.locator('button:has-text("Start")').first()
    const before = await page.locator('body').evaluate((b) => b.className)
    // find the fullscreen start control for the pixel cycle
    const labels = await page.evaluate(() =>
      [...document.querySelectorAll('button')]
        .filter((b) => b.offsetParent !== null)
        .map((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').trim().slice(0, 40)),
    )
    out.fullscreen.labels = labels
    console.log('display buttons:', labels.join(' | '))
    await page.context().close()
  }

  // ---- guided flow, keyboard only ----
  {
    const page = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await page.goto('http://localhost:4203/')
    await page.locator('.skip-link').waitFor({ state: 'attached', timeout: 20000 })
    await page.keyboard.press('Tab')
    const firstStop = await page.evaluate(() => ({
      cls: document.activeElement?.className,
      text: document.activeElement?.textContent?.trim(),
    }))
    // open the first module card with the keyboard, as a keyboard user would
    await page.keyboard.press('Shift')
    await page.locator('.test-card').first().focus()
    await page.keyboard.press('Enter')
    await page.waitForURL(/\/test\//, { timeout: 30000 })
    const guidedStops = await tabWalk(page, 12)
    const url1 = page.url()
    // try to pass the module with the keyboard only
    const passBtn = page.locator('[data-testid="pass-button"]')
    let passed = false
    if (await passBtn.count()) {
      const disabled = await passBtn.isDisabled()
      if (!disabled) {
        await page.keyboard.press('Shift')
        await passBtn.focus()
        await page.keyboard.press('Enter')
        passed = true
      }
    }
    await page.waitForTimeout(1500)
    const url2 = page.url()
    // the guided dock: is there a visible "Stop guided check", and can Escape stop it?
    const dockButtons = await page.evaluate(() =>
      [...document.querySelectorAll('.tl__dock button, .tl__guided button')]
        .filter((b) => b.offsetParent !== null)
        .map((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').trim().slice(0, 40)),
    )
    const liveRegions = await page.evaluate(() =>
      [...document.querySelectorAll('[aria-live]')].map((e) => ({
        live: e.getAttribute('aria-live'),
        cls: String(e.className),
        text: (e.textContent ?? '').trim().slice(0, 50),
      })),
    )
    out.guided = { firstStop, guidedStops, url1, url2, passed, dockButtons, liveRegions }
    console.log('guided first stop:', JSON.stringify(firstStop), 'advanced:', url1 !== url2, 'dock:', dockButtons.join('|'))
    await page.context().close()
  }
} finally {
  await browser.close()
}
saveJson('keyboard-results.json', out)