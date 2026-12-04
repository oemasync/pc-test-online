import { launch, newPage } from './lib.mjs'
const b = await launch()
for (const vp of [{width:320,height:640},{width:390,height:844}]) {
  const p = await newPage(b, { scheme: 'light', width: vp.width, height: vp.height })
  await p.goto('http://localhost:4203/test/display', { waitUntil: 'load', timeout: 120000 })
  await p.locator('.kit-tabs__tab').first().waitFor({ state: 'attached', timeout: 90000 })
  const first = p.locator('.kit-tabs__tab').first()
  await first.focus()
  for (const key of ['ArrowRight','ArrowRight','ArrowRight','ArrowRight','ArrowRight','ArrowRight']) {
    await p.keyboard.press(key)
    await p.waitForTimeout(120)
    const st = await p.evaluate(() => {
      const a = document.activeElement
      const r = a.getBoundingClientRect()
      const list = a.parentElement
      return { name: a.textContent?.trim().slice(0,14), left: Math.round(r.left), right: Math.round(r.right),
        inView: r.left >= 0 && r.right <= window.innerWidth, listScrollLeft: list.scrollLeft }
    })
    console.log(vp.width, key, JSON.stringify(st))
  }
  await p.context().close()
}
await b.close()
