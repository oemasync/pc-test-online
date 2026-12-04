import { launch, newPage } from './lib.mjs'
const b = await launch()
for (const vp of [{width:1280,height:900},{width:390,height:844}]) {
  const p = await newPage(b, { scheme: 'light', width: vp.width, height: vp.height })
  await p.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
  await p.locator('.tabs__item').first().waitFor({ state: 'attached', timeout: 90000 })
  const out = []
  for (let i = 0; i < 16; i++) {
    await p.keyboard.press('Tab')
    out.push(await p.evaluate(() => {
      const a = document.activeElement
      const cs = getComputedStyle(a)
      const r = a.getBoundingClientRect()
      const fv = a.matches(':focus-visible')
      const ring = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0
      const shadow = cs.boxShadow !== 'none'
      return { n: (a.getAttribute('aria-label') ?? a.textContent ?? a.tagName).trim().slice(0,16), fv, ring, shadow, ow: cs.outlineWidth, os: cs.outlineStyle, r: [Math.round(r.width), Math.round(r.height)] }
    }))
  }
  console.log(vp.width, 'noVisibleRing=' + out.filter(x => !x.ring && !x.shadow).length, JSON.stringify(out.filter(x => !x.ring && !x.shadow)))
  await p.context().close()
}
await b.close()
