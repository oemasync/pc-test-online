// Corrected loose ends: lang via the real <select>, benchmark mounted twice.
import { launch, newPage, saveJson, AXE_SRC } from './lib.mjs'

const R = {}
const browser = await launch()
const settle = async (p) => {
  await p.waitForTimeout(900)
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
}
const read = (p) =>
  p.evaluate(() => ({
    lang: document.documentElement.lang,
    title: document.title,
    h1: document.querySelector('h1')?.textContent?.trim().slice(0, 34),
    nav: [...document.querySelectorAll('.tabs__item')].map((a) => a.textContent?.trim()).join('|'),
  }))

try {
  // lang: en -> es -> reload -> en
  const p = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
  await p.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
  await p.locator('select').first().waitFor({ state: 'attached', timeout: 90000 })
  await settle(p)
  const before = await read(p)
  await p.selectOption('select', 'es')
  await settle(p)
  const es = await read(p)
  await p.reload({ waitUntil: 'load', timeout: 120000 })
  await settle(p)
  const afterReload = await read(p)
  await p.selectOption('select', 'en')
  await settle(p)
  const backToEn = await read(p)
  R.lang = { before, es, afterReload, backToEn }
  await p.context().close()

  // benchmark at dark 320, mounted properly, twice
  R.benchmark = []
  for (let i = 0; i < 2; i++) {
    const q = await newPage(browser, { scheme: 'dark', width: 320, height: 900 })
    await q.goto('http://localhost:4203/test/benchmark', { waitUntil: 'load', timeout: 120000 })
    await q.locator('h1').first().waitFor({ state: 'attached', timeout: 90000 })
    await settle(q)
    const tabs = await q.evaluate(() =>
      [...document.querySelectorAll('.tabs__item')].map((a) => ({
        href: a.getAttribute('href'),
        labelDisplay: getComputedStyle(a.querySelector('.tabs__label')).display,
      })),
    )
    await q.addScriptTag({ content: AXE_SRC })
    const axe = await q.evaluate(async () => {
      const r = await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'] },
      })
      return r.violations.map((x) => ({ id: x.id, n: x.nodes.length }))
    })
    R.benchmark.push({ tabs, axe })
    await q.context().close()
  }
} finally {
  await browser.close()
}
saveJson('loose-ends2.json', R)
console.log(JSON.stringify(R, null, 1))