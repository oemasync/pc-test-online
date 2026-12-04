import { launch, newPage } from './lib.mjs'
const b = await launch()
for (const vp of [{width:320,height:640},{width:390,height:844},{width:1280,height:900}]) {
  for (const scheme of ['light','dark']) {
    const p = await newPage(b, { scheme, width: vp.width, height: vp.height })
    await p.goto('http://localhost:4203/test/display', { waitUntil: 'load', timeout: 120000 })
    await p.locator('.tl__dock').first().waitFor({ state: 'attached', timeout: 90000 })
    console.log(vp.width, scheme, JSON.stringify(await p.evaluate(() => {
      const btn = document.querySelector('.tl__dock .kit-button--danger')
      const label = btn.querySelector('.kit-button__label')
      const dock = document.querySelector('.tl__dock')
      const r = btn.getBoundingClientRect()
      return { btnBg: getComputedStyle(btn).backgroundColor, color: getComputedStyle(label).color,
        dockBg: getComputedStyle(dock).backgroundColor, dockRect: [Math.round(dock.getBoundingClientRect().width), Math.round(dock.getBoundingClientRect().height)],
        btnRect: [Math.round(r.width), Math.round(r.height)], dockWrap: getComputedStyle(document.querySelector('.tl__dock-wrap')).flexWrap }
    })))
    await p.context().close()
  }
}
await b.close()
