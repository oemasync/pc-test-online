// Prove the cause: when the watcher focuses the h1, is that h1 inside the
// leaving (out-in) component? Poll every 20ms and record the focused element,
// its h1 class, and whether it has a .route-leave-active ancestor.
import { launch, newPage, saveJson } from './lib.mjs'

const R = {}
const browser = await launch()
try {
  const p = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
  await p.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
  await p.locator('.tabs__item').first().waitFor({ state: 'attached', timeout: 90000 })
  await p.waitForTimeout(1200)
  await p.evaluate(() => document.querySelector('.tabs__item[href="/report"]').focus())

  const seqP = p.evaluate(() =>
    new Promise((resolve) => {
      const out = []
      const t0 = performance.now()
      const tick = () => {
        const a = document.activeElement
        const h1 = document.querySelector('h1')
        const focusedH1 = a && a.tagName === 'H1' ? a : null
        out.push({
          t: Math.round(performance.now() - t0),
          tag: a?.tagName,
          cls: String(a?.className ?? '').slice(0, 22),
          h1cls: focusedH1 ? String(focusedH1.className) : (h1 ? 'other:' + String(h1.className).slice(0, 18) : null),
          leavingAncestor: focusedH1 ? Boolean(focusedH1.closest('.route-leave-active')) : null,
          h1InLeaving: h1 ? Boolean(h1.closest('.route-leave-active')) : null,
        })
        if (performance.now() - t0 >= 1600) resolve(out)
        else setTimeout(tick, 20)
      }
      tick()
    }),
  )
  await p.keyboard.press('Enter')
  const seq = await seqP

  // condense to transitions
  const brief = []
  let prev = null
  for (const s of seq) {
    const k = [s.tag, s.cls, s.h1cls, s.leavingAncestor, s.h1InLeaving].join('|')
    if (k !== prev) brief.push(s)
    prev = k
  }
  R.transitions = brief
  R.focusedOldH1 = seq.some((s) => s.leavingAncestor === true)
  R.h1EverInLeaving = seq.some((s) => s.h1InLeaving === true)
  R.endedOn = seq[seq.length - 1]
  await p.context().close()
} finally {
  await browser.close()
}
saveJson('focus-cause.json', R)
console.log(JSON.stringify(R, null, 1))