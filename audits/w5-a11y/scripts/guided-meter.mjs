// Guided step indicator semantics + meter aria-valuenow, with generous budgets
// (host load is high; the 30s default is not enough).
import { launch, newPage, saveJson } from './lib.mjs'

const out = {}
const browser = await launch()
try {
  {
    const page = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await page.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
    const btn = page.getByRole('button', { name: 'Start full check' })
    await btn.waitFor({ state: 'visible', timeout: 90000 })
    await btn.click({ timeout: 90000 })
    await page.waitForURL(/\/test\//, { timeout: 90000 })
    out.guidedIndicator = await page.evaluate(() => {
      const g = document.querySelector('.tp-head__guided')
      const stop = document.querySelector('.tp-head__guided-stop')
      return {
        text: g?.textContent?.replace(/\s+/g, ' ').trim(),
        ariaLive: g?.getAttribute('aria-live'),
        role: g?.getAttribute('role'),
        stopName: stop?.textContent?.trim(),
        stopAria: stop?.getAttribute('aria-label'),
        stopTag: stop?.tagName,
      }
    })
    console.log('guided:', JSON.stringify(out.guidedIndicator))
    await page.context().close()
  }

  {
    const page = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await page.goto('http://localhost:4203/test/microphone', { waitUntil: 'load', timeout: 120000 })
    const allow = page.locator('[data-testid="allow-mic-button"]')
    await allow.waitFor({ state: 'visible', timeout: 90000 }).catch(() => {})
    if (await allow.count()) await allow.click({ timeout: 60000 }).catch(() => {})
    const meter = page.locator('[role="meter"]').first()
    await meter.waitFor({ state: 'attached', timeout: 90000 }).catch(() => {})
    const values = []
    for (let i = 0; i < 16; i += 1) {
      await page.waitForTimeout(800)
      const now = await meter.getAttribute('aria-valuenow').catch(() => null)
      if (now !== null) values.push(now)
    }
    out.meter = {
      distinct: [...new Set(values)].length,
      values: [...new Set(values)].slice(0, 10),
      label: await meter.getAttribute('aria-label').catch(() => null),
      min: await meter.getAttribute('aria-valuemin').catch(() => null),
      max: await meter.getAttribute('aria-valuemax').catch(() => null),
    }
    console.log('meter:', JSON.stringify(out.meter))
    await page.context().close()
  }
} finally {
  await browser.close()
}
saveJson('guided-meter.json', out)