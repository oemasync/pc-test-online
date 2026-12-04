import { launch, newPage } from './lib.mjs'
const b = await launch()
const p = await newPage(b, { scheme: 'light', width: 1280, height: 900 })
await p.goto('http://localhost:4203/test/display', { waitUntil: 'load', timeout: 120000 })
await p.locator('.kit-tabs__tab').first().waitFor({ state: 'attached', timeout: 90000 })
console.log(await p.evaluate(() => {
  const tabs = [...document.querySelectorAll('.kit-tabs__tab')]
  const first = tabs[0]
  return {
    firstControls: first.getAttribute('aria-controls'),
    panelById: !!document.getElementById(first.getAttribute('aria-controls')),
    panels: [...document.querySelectorAll('[role="tabpanel"]')].map(x => ({ id: x.id, lb: x.getAttribute('aria-labelledby') })),
    allIds: [...document.querySelectorAll('[id^="kit-tabpanel"]')].map(x => x.id),
  }
}))
await b.close()
