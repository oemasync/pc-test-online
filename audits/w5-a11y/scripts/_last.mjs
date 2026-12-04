import { launch, newPage } from './lib.mjs'
const b = await launch()
// 1. guided flow, keyboard only
{
  const p = await newPage(b, { scheme: 'light', width: 1280, height: 900 })
  await p.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
  const start = p.getByRole('button', { name: 'Start full check' })
  await start.waitFor({ state: 'visible', timeout: 90000 })
  await start.focus()
  const ring = await p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle)
  await p.keyboard.press('Enter')
  await p.waitForURL(/\/test\//, { timeout: 90000 })
  await p.waitForTimeout(800)
  console.log('guided: focusRing=' + ring, JSON.stringify(await p.evaluate(() => ({
    url: location.pathname, guided: sessionStorage.getItem('pc-test-online:guided'),
    indicator: document.querySelector('.tp-head__guided')?.textContent?.replace(/\s+/g,' ').trim(),
    live: document.querySelector('.tp-head__guided')?.getAttribute('aria-live'),
    focused: document.activeElement?.tagName + '.' + String(document.activeElement?.className).slice(0,30),
  }))))
  // tab through the dock
  const seq = []
  for (let i = 0; i < 8; i++) {
    await p.keyboard.press('Tab')
    seq.push(await p.evaluate(() => { const a = document.activeElement; return (a.getAttribute('aria-label') ?? a.textContent ?? a.tagName).trim().slice(0,18) }))
  }
  console.log('guided tab order:', JSON.stringify(seq))
  await p.context().close()
}
// 2. 320px tip overflow
{
  const p = await newPage(b, { scheme: 'light', width: 320, height: 640 })
  await p.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
  await p.locator('.system-map__tip').first().waitFor({ state: 'attached', timeout: 90000 })
  console.log('tip:', JSON.stringify(await p.evaluate(() => {
    const t = document.querySelector('.system-map__tip'); const r = t.getBoundingClientRect()
    const cs = getComputedStyle(t)
    return { right: Math.round(r.right), vw: innerWidth, pos: cs.position, opacity: cs.opacity, text: t.textContent?.trim().slice(0,40), clipped: r.right > innerWidth }
  })))
  await p.context().close()
}
// 3. report table semantics with data
{
  const p = await newPage(b, { scheme: 'light', width: 1280, height: 900 })
  await p.goto('http://localhost:4203/report', { waitUntil: 'load', timeout: 120000 })
  await p.locator('h1').first().waitFor({ timeout: 90000 })
  console.log('report tables:', JSON.stringify(await p.evaluate(() => ({
    nativeTables: document.querySelectorAll('table').length,
    roleTable: document.querySelectorAll('[role=table],[role=grid]').length,
    rowDivs: document.querySelectorAll('.table__row').length,
    rowsHaveHeaders: [...document.querySelectorAll('.table__row')].map(r => r.querySelector('[role=columnheader],th') !== null),
  }))))
  await p.context().close()
}
await b.close()
