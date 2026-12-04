// Finding 3 re-probe: sample document.activeElement every 100ms for 3s after
// navigating, to see whether the route-focus watcher lands focus on the h1 and
// whether anything then blurs it.
import { launch, newPage, saveJson } from './lib.mjs'

const SAMPLE_MS = 100
const WINDOW_MS = 3000

const sample = (p) =>
  p.evaluate(
    ([ms, win]) =>
      new Promise((resolve) => {
        const out = []
        const t0 = performance.now()
        const tick = () => {
          const a = document.activeElement
          out.push({
            t: Math.round(performance.now() - t0),
            tag: a?.tagName,
            cls: String(a?.className ?? '').slice(0, 26),
            text: (a?.textContent ?? '').trim().slice(0, 24),
            isH1: a === document.querySelector('h1'),
          })
          if (performance.now() - t0 >= win) resolve(out)
          else setTimeout(tick, ms)
        }
        tick()
      }),
    [SAMPLE_MS, WINDOW_MS],
  )

const R = {}
const browser = await launch()
try {
  // A: / -> /report via the top-bar link, keyboard
  {
    const p = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await p.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
    await p.locator('.tabs__item').first().waitFor({ state: 'attached', timeout: 90000 })
    await p.waitForTimeout(1200)
    await p.evaluate(() => document.querySelector('.tabs__item[href="/report"]').focus())
    const seqP = p.evaluate(
      ([ms, win]) =>
        new Promise((resolve) => {
          const out = []
          const t0 = performance.now()
          const tick = () => {
            const a = document.activeElement
            out.push({ t: Math.round(performance.now() - t0), tag: a?.tagName, cls: String(a?.className ?? '').slice(0, 26), text: (a?.textContent ?? '').trim().slice(0, 24), isH1: a === document.querySelector('h1') })
            if (performance.now() - t0 >= win) resolve(out)
            else setTimeout(tick, ms)
          }
          tick()
        }),
      [SAMPLE_MS, WINDOW_MS],
    )
    await p.keyboard.press('Enter')
    R.toReport = await seqP
    await p.context().close()
  }

  // B: / -> /test/keyboard via the top-bar Tests link, keyboard
  {
    const p = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await p.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
    await p.locator('.tabs__item').first().waitFor({ state: 'attached', timeout: 90000 })
    await p.waitForTimeout(1200)
    await p.evaluate(() => document.querySelector('.tabs__item[href="/test/keyboard"]').focus())
    const seqP = p.evaluate(
      ([ms, win]) =>
        new Promise((resolve) => {
          const out = []
          const t0 = performance.now()
          const tick = () => {
            const a = document.activeElement
            out.push({ t: Math.round(performance.now() - t0), tag: a?.tagName, cls: String(a?.className ?? '').slice(0, 26), text: (a?.textContent ?? '').trim().slice(0, 24), isH1: a === document.querySelector('h1') })
            if (performance.now() - t0 >= win) resolve(out)
            else setTimeout(tick, ms)
          }
          tick()
        }),
      [SAMPLE_MS, WINDOW_MS],
    )
    await p.keyboard.press('Enter')
    R.toKeyboard = await seqP
    await p.context().close()
  }

  // C: prev/next navigation inside the guided flow (Next test button)
  {
    const p = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await p.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
    const b = p.getByRole('button', { name: 'Start full check' })
    await b.waitFor({ state: 'visible', timeout: 90000 })
    await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /start full check/i.test(x.textContent)).click())
    await p.waitForURL(/\/test\//, { timeout: 90000 })
    await p.waitForTimeout(2500)
    const before = await p.evaluate(() => ({ tag: document.activeElement?.tagName, isH1: document.activeElement === document.querySelector('h1') }))
    await p.evaluate(() => {
      const n = [...document.querySelectorAll('a,button')].find((x) => /next/i.test(x.getAttribute('aria-label') ?? ''))
      n?.focus()
      window.__nf = n
    })
    const seqP = p.evaluate(
      ([ms, win]) =>
        new Promise((resolve) => {
          const out = []
          const t0 = performance.now()
          const tick = () => {
            const a = document.activeElement
            out.push({ t: Math.round(performance.now() - t0), tag: a?.tagName, cls: String(a?.className ?? '').slice(0, 26), text: (a?.textContent ?? '').trim().slice(0, 24), isH1: a === document.querySelector('h1') })
            if (performance.now() - t0 >= win) resolve(out)
            else setTimeout(tick, ms)
          }
          tick()
        }),
      [SAMPLE_MS, WINDOW_MS],
    )
    await p.keyboard.press('Enter')
    R.nextTest = { before, seq: await seqP }
    await p.context().close()
  }
} finally {
  await browser.close()
}

// condense: only the transitions
const brief = (seq) => {
  const out = []
  let prev = null
  for (const s of seq) {
    const k = s.tag + '.' + s.cls + ' isH1=' + s.isH1
    if (k !== prev) out.push({ t: s.t, tag: s.tag, cls: s.cls, isH1: s.isH1, text: s.text })
    prev = k
  }
  return out
}
R.brief = { toReport: brief(R.toReport), toKeyboard: brief(R.toKeyboard), nextTest: brief(R.nextTest.seq) }
R.nextTest.before = R.nextTest.before
saveJson('focus-probe.json', R)
console.log(JSON.stringify(R.brief, null, 1))