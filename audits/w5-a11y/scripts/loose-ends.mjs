// Loose ends at e33b043:
//  * why is /test/benchmark dark 320 clean when every other route flags link-name?
//  * re-verify the "clean" items: lang switch, reduced motion, 320 reflow
import { launch, newPage, saveJson, AXE_SRC } from './lib.mjs'

const R = {}
const browser = await launch()
const settle = async (p) => {
  await p.waitForTimeout(900)
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
}

try {
  // benchmark dark 320, twice, with tab detail
  R.benchmark = []
  for (let i = 0; i < 2; i++) {
    const p = await newPage(browser, { scheme: 'dark', width: 320, height: 900 })
    await p.goto('http://localhost:4203/test/benchmark', { waitUntil: 'load', timeout: 120000 })
    await settle(p)
    R.benchmark.push(
      await p.evaluate(() => ({
        tabs: [...document.querySelectorAll('.tabs__item')].map((a) => ({
          href: a.getAttribute('href'),
          labelDisplay: getComputedStyle(a.querySelector('.tabs__label')).display,
          text: a.textContent?.trim(),
        })),
        h1: document.querySelector('h1')?.textContent?.trim(),
      })),
    )
    await p.addScriptTag({ content: AXE_SRC })
    R.benchmark[i].axe = await p.evaluate(async () => {
      const r = await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'] },
      })
      return r.violations.map((x) => ({ id: x.id, n: x.nodes.length, targets: x.nodes.map((n) => n.target.join(' ')) }))
    })
    await p.context().close()
  }

  // lang switch
  {
    const p = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await p.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
    await settle(p)
    const read = () =>
      p.evaluate(() => ({
        lang: document.documentElement.lang,
        title: document.title,
        h1: document.querySelector('h1')?.textContent?.trim().slice(0, 30),
      }))
    const before = await read()
    await p.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) => /language|EN|ES/i.test(x.textContent))
      b?.click()
    })
    await p.waitForTimeout(500)
    const es = await read()
    await p.reload({ waitUntil: 'load', timeout: 120000 })
    await settle(p)
    const afterReload = await read()
    R.lang = { before, es, afterReload }
    await p.context().close()
  }

  // reduced motion, every route
  R.reduced = {}
  for (const route of ['/', '/kit', '/report', '/nope', '/test/keyboard', '/test/display', '/test/system']) {
    const p = await newPage(browser, { scheme: 'light', width: 1280, height: 900, reducedMotion: 'reduce' })
    await p.goto('http://localhost:4203' + route, { waitUntil: 'load', timeout: 120000 })
    await settle(p)
    R.reduced[route] = await p.evaluate(() => {
      const dur = (v) =>
        v
          .split(',')
          .map((x) => parseFloat(x))
          .reduce((m, x) => (Number.isFinite(x) ? Math.max(m, x) : m), 0)
      const bad = []
      document.querySelectorAll('body *').forEach((el) => {
        const cs = getComputedStyle(el)
        if (dur(cs.transitionDuration) > 0.05) bad.push('transition ' + el.className)
        if (dur(cs.animationDuration) > 0.05) bad.push('animation ' + el.className)
      })
      return [...new Set(bad)].slice(0, 5)
    })
    await p.context().close()
  }

  // 320 reflow: horizontal document scroll
  R.reflow = {}
  for (const route of ['/', '/kit', '/report', '/test/keyboard', '/test/display', '/test/system']) {
    const p = await newPage(browser, { scheme: 'light', width: 320, height: 640 })
    await p.goto('http://localhost:4203' + route, { waitUntil: 'load', timeout: 120000 })
    await settle(p)
    R.reflow[route] = await p.evaluate(() => ({
      docW: document.documentElement.scrollWidth,
      winW: innerWidth,
      hScroll: document.documentElement.scrollWidth > innerWidth + 1,
    }))
    await p.context().close()
  }
} finally {
  await browser.close()
}
saveJson('loose-ends.json', R)
console.log(JSON.stringify(R, null, 1))