import { launch, newPage } from './lib.mjs'
const b = await launch()
for (const vp of [{width:1280,height:900},{width:390,height:844}]) {
  const p = await newPage(b, { scheme: 'light', width: vp.width, height: vp.height })
  await p.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
  await p.locator('.tabs__item').first().waitFor({ state: 'attached', timeout: 90000 })
  console.log(vp.width, JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('.tabs__item')].map(a => {
    const cs = getComputedStyle(a)
    const label = a.querySelector('.tabs__label')
    return { text: a.textContent?.trim(), aria: a.getAttribute('aria-label'), title: a.getAttribute('title'),
      labelDisplay: label ? getComputedStyle(label).display : null,
      labelVisible: label ? label.getBoundingClientRect().width > 0 : null,
      display: cs.display, w: Math.round(a.getBoundingClientRect().width) }
  }))))
  await p.context().close()
}
await b.close()
