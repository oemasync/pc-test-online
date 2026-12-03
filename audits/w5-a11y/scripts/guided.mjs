// Guided flow + fullscreen Escape, keyboard only.
import { launch, newPage, saveJson } from './lib.mjs'

const out = { guided: {}, fullscreen: {} }
const browser = await launch()
try {
  // ---------- guided flow ----------
  {
    const page = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await page.goto('http://localhost:4203/')
    await page.locator('.skip-link').waitFor({ state: 'attached', timeout: 30000 })
    await page.keyboard.press('Tab')
    out.guided.firstTab = await page.evaluate(() => ({
      cls: document.activeElement?.className,
      text: document.activeElement?.textContent?.trim(),
    }))
    // start the guided check with the keyboard
    await page.getByRole('button', { name: 'Start full check' }).focus()
    await page.keyboard.press('Enter')
    await page.waitForURL(/\/test\//, { timeout: 30000 })
    out.guided.landedOn = page.url()

    // tab order on the first guided module
    const stops = []
    for (let i = 0; i < 14; i += 1) {
      await page.keyboard.press('Tab')
      stops.push(
        await page.evaluate(() => {
          const el = document.activeElement
          if (!el || el === document.body) return { tag: 'body' }
          return {
            tag: el.tagName.toLowerCase(),
            cls: String(el.className).trim().split(/\s+/).slice(0, 2).join('.'),
            name: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 34),
            fv: el.matches(':focus-visible'),
          }
        }),
      )
    }
    out.guided.stops = stops

    // is the guided state exposed to assistive tech?
    out.guided.guidedSemantics = await page.evaluate(() => {
      const dock = document.querySelector('.tl__dock')
      return {
        dockText: dock?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 160),
        dockAriaLive: dock?.getAttribute('aria-live'),
        stopBtn: [...document.querySelectorAll('button')]
          .filter((b) => /stop guided/i.test(b.getAttribute('aria-label') ?? b.textContent ?? ''))
          .map((b) => ({ label: b.getAttribute('aria-label') ?? b.textContent?.trim(), pressed: b.getAttribute('aria-pressed') })),
        live: [...document.querySelectorAll('[aria-live]')].map((e) => ({
          live: e.getAttribute('aria-live'),
          cls: String(e.className),
          text: (e.textContent ?? '').trim().slice(0, 60),
        })),
      }
    })

    // pass the module by keyboard and see whether the flow advances + announces
    const pass = page.locator('[data-testid="pass-button"]')
    if (await pass.count()) {
      // some modules gate Pass on input; give the focused surface a key first
      const surface = page.locator('[data-testid="keyboard-surface"]')
      if (await surface.count()) {
        await surface.focus()
        await page.keyboard.press('KeyA')
      }
      if (!(await pass.isDisabled())) {
        await page.keyboard.press('Shift')
        await pass.focus()
        await page.keyboard.press('Enter')
        out.guided.passAnnouncement = await page.evaluate(
          () =>
            [...document.querySelectorAll('[aria-live]')]
              .map((e) => (e.textContent ?? '').trim())
              .filter(Boolean)
              .join(' || '),
        )
        await page.waitForTimeout(2000)
        out.guided.urlAfterPass = page.url()
        out.guided.advanced = out.guided.urlAfterPass !== out.guided.landedOn
      } else {
        out.guided.passDisabled = true
      }
    }
    // Escape must not be swallowed by the guided dock
    await page.keyboard.press('Escape')
    out.guided.urlAfterEsc = page.url()
    await page.context().close()
    console.log('guided:', JSON.stringify(out.guided, null, 1).slice(0, 1200))
  }

  // ---------- display fullscreen ----------
  {
    const page = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await page.goto('http://localhost:4203/test/display')
    await page.locator('h1').first().waitFor({ timeout: 30000 })
    await page.evaluate(() => {
      window.__fsCalls = 0
      Element.prototype.requestFullscreen = function () {
        window.__fsCalls += 1
        document.documentElement.setAttribute('data-fake-fs', '1')
        return Promise.resolve()
      }
      document.exitFullscreen = () => {
        document.documentElement.removeAttribute('data-fake-fs')
        return Promise.resolve()
      }
    })
    await page.getByRole('button', { name: /start fullscreen/i }).click()
    await page.waitForTimeout(400)
    out.fullscreen.entered = await page.evaluate(() => ({
      fs: window.__fsCalls,
      attr: document.documentElement.getAttribute('data-fake-fs'),
      active: document.activeElement?.tagName + '.' + String(document.activeElement?.className).slice(0, 30),
      activeName: (document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '')
        .trim()
        .slice(0, 40),
    }))
    // is focus trapped in the stage? tab 10 times and see where it goes
    const seq = []
    for (let i = 0; i < 10; i += 1) {
      await page.keyboard.press('Tab')
      seq.push(
        await page.evaluate(() => {
          const el = document.activeElement
          if (!el || el === document.body) return 'body'
          return `${el.tagName.toLowerCase()}.${String(el.className).trim().split(/\s+/)[0]}`
        }),
      )
    }
    out.fullscreen.tabSeq = seq
    await page.keyboard.press('Escape')
    await page.waitForTimeout(400)
    out.fullscreen.afterEsc = await page.evaluate(() => ({
      attr: document.documentElement.getAttribute('data-fake-fs'),
      label: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim().slice(0, 40),
    }))
    await page.context().close()
    console.log('fullscreen:', JSON.stringify(out.fullscreen))
  }
} finally {
  await browser.close()
}
saveJson('guided-results.json', out)