// Final confirmations: report h1, focus after in-app nav, 404 heading tree.
import { launch, newPage, saveJson } from './lib.mjs'

const out = {}
const browser = await launch()
try {
  const p = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
  await p.goto('http://localhost:4203/report', { waitUntil: 'load', timeout: 120000 })
  await p.waitForTimeout(1200)
  out.report = await p.evaluate(() => ({
    headings: [...document.querySelectorAll('h1,h2,h3')].map((h) => h.tagName + ' ' + h.textContent?.trim().slice(0, 40)),
  }))

  // in-app nav by keyboard, then wait for the new h1 to be the focused one
  await p.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
  await p.locator('.tabs__item').first().waitFor({ state: 'attached', timeout: 90000 })
  await p.evaluate(() => document.querySelector('.tabs__item[href="/report"]').focus())
  await p.keyboard.press('Enter')
  await p.waitForURL(/\/report/, { timeout: 90000 })
  await p.waitForTimeout(1500)
  out.focusAfterNav = await p.evaluate(() => ({
    tag: document.activeElement?.tagName,
    cls: String(document.activeElement?.className ?? '').slice(0, 40),
    text: (document.activeElement?.textContent ?? '').trim().slice(0, 40),
    h1: document.querySelector('h1')?.textContent?.trim().slice(0, 40),
    h1IsFocused: document.activeElement === document.querySelector('h1'),
  }))
  await p.context().close()

  const p2 = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
  await p2.goto('http://localhost:4203/nope', { waitUntil: 'load', timeout: 120000 })
  await p2.waitForTimeout(1200)
  out.notFound = await p2.evaluate(() => ({
    headings: [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => h.tagName + ' ' + h.textContent?.trim()),
    h1Count: document.querySelectorAll('h1').length,
  }))
  await p2.context().close()
} finally {
  await browser.close()
}
saveJson('confirm-results.json', out)
console.log(JSON.stringify(out, null, 1))