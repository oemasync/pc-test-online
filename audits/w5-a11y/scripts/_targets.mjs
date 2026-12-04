import { launch, newPage } from './lib.mjs'
const b = await launch()
for (const vp of [{width:320,height:640},{width:390,height:844},{width:1280,height:900}]) {
  const p = await newPage(b, { scheme: 'light', width: vp.width, height: vp.height })
  await p.goto('http://localhost:4203/test/system', { waitUntil: 'load', timeout: 120000 })
  await p.locator('.rows__row').first().waitFor({ state: 'attached', timeout: 90000 })
  const r = await p.evaluate(() => {
    const out = []
    const sel = 'button, select, input, textarea, a[href], [role="button"], [role="radio"], [role="tab"], [role="switch"], [tabindex]:not([tabindex="-1"])'
    document.querySelectorAll(sel).forEach(el => {
      const cs = getComputedStyle(el)
      if (cs.display === 'none' || cs.visibility === 'hidden') return
      if (cs.display === 'inline' && el.tagName === 'A') return
      const b = el.getBoundingClientRect()
      if (!b.width || !b.height) return
      if (b.width < 24 || b.height < 24) out.push({ tag: el.tagName, cls: String(el.className).slice(0,40), w: Math.round(b.width), h: Math.round(b.height), name: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0,20), display: cs.display })
    })
    return out
  })
  console.log(vp.width, JSON.stringify(r))
  await p.context().close()
}
await b.close()
