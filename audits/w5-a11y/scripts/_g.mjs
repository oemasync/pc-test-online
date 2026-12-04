import { launch, newPage } from './lib.mjs'
const b = await launch()
const p = await newPage(b, { scheme: 'light', width: 1280, height: 900 })
await p.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
const btn = p.getByRole('button', { name: 'Start full check' })
await btn.waitFor({ state: 'visible', timeout: 90000 })
await btn.click({ timeout: 90000 })
await p.waitForURL(/\/test\//, { timeout: 90000 })
await p.locator('.tp-head').first().waitFor({ state: 'attached', timeout: 60000 })
console.log('url:', p.url())
console.log(await p.evaluate(() => {
  const g = document.querySelector('.tp-head__guided')
  return { txt: g?.textContent?.replace(/\s+/g,' ').trim(), live: g?.getAttribute('aria-live'), role: g?.getAttribute('role'),
    stop: document.querySelector('.tp-head__guided-stop')?.outerHTML?.slice(0,200) }
}))
await b.close()
