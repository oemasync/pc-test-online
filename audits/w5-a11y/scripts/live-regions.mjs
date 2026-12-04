// Live-region mutation test: does a status change actually reach the polite
// announcer, and does the meter expose a changing aria-valuenow?
import { launch, newPage, goto, saveJson } from './lib.mjs'

const out = {}
const browser = await launch()
try {
  // verdict change -> announcer text
  {
    const page = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await goto(page, '/test/speakers')
    const live = page.locator('.toast-host[aria-live="polite"]')
    const before = (await live.textContent()) ?? ''
    await page.locator('[data-testid="skip-button"]').click()
    await page.waitForTimeout(400)
    const after = (await live.textContent()) ?? ''
    out.verdictAnnouncement = { before: before.trim(), after: after.trim(), changed: before !== after }
    // is the dock status itself a live region (double announcement risk)?
    out.dockStatusLive = await page.locator('.tl__status').evaluate((e) => ({
      ariaLive: e.getAttribute('aria-live'),
      role: e.getAttribute('role'),
    }))
    console.log('verdict:', JSON.stringify(out.verdictAnnouncement), 'dock:', JSON.stringify(out.dockStatusLive))
    await page.context().close()
  }

  // meter aria-valuenow changes with the signal (microphone, fake device)
  {
    const page = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await page.goto('http://localhost:4203/test/microphone', { waitUntil: 'load', timeout: 90000 })
    await page.locator('h1').first().waitFor({ timeout: 60000 }).catch(() => {})
    const allow = page.locator('[data-testid="allow-mic-button"]')
    if (await allow.count()) await allow.click({ timeout: 30000 }).catch(() => {})
    const meter = page.locator('[role="meter"]').first()
    let samples = []
    for (let i = 0; i < 20; i += 1) {
      await page.waitForTimeout(900)
      if (await meter.count()) {
        samples.push({
          now: await meter.getAttribute('aria-valuenow'),
          label: await meter.getAttribute('aria-label'),
          min: await meter.getAttribute('aria-valuemin'),
          max: await meter.getAttribute('aria-valuemax'),
        })
      } else if (i === 3) {
        samples.push({ missing: true, html: (await page.locator('main').innerHTML()).slice(0, 300) })
      }
    }
    const values = [...new Set(samples.map((s) => s.now).filter(Boolean))]
    out.meter = { samples: samples.slice(0, 6), distinctValues: values.length, values: values.slice(0, 8) }
    console.log('meter distinct aria-valuenow values:', values.length, values.slice(0, 6), JSON.stringify(samples[0] ?? {}))
    await page.context().close()
  }

  // guided step indicator: is it announced / does it expose state?
  {
    const page = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await page.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 90000 })
    await page.getByRole('button', { name: 'Start full check' }).click({ timeout: 60000 })
    await page.waitForURL(/\/test\//, { timeout: 60000 })
    out.guidedIndicator = await page.evaluate(() => {
      const g = document.querySelector('.tp-head__guided')
      return {
        text: g?.textContent?.replace(/\s+/g, ' ').trim(),
        ariaLive: g?.getAttribute('aria-live'),
        role: g?.getAttribute('role'),
        stopBtnName: document.querySelector('.tp-head__guided-stop')?.textContent?.trim(),
        stopAria: document.querySelector('.tp-head__guided-stop')?.getAttribute('aria-label'),
      }
    })
    console.log('guided:', JSON.stringify(out.guidedIndicator))
    await page.context().close()
  }
} finally {
  await browser.close()
}
saveJson('live-regions.json', out)