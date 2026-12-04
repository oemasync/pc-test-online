// Remaining manual checks:
//  * focus ring visibility on every module's first 12 tab stops (1280 + 390)
//  * target sizes at 390 for every module
//  * report page: headings, tables, form labels, live regions
//  * 320px reflow: which elements leave the viewport, and whether a
//    scroll-container legitimately owns them
import { launch, newPage, goto, saveJson, MODULES } from './lib.mjs'

const out = { focus: {}, targets: {}, report: {}, reflow: {} }
const browser = await launch()
try {
  for (const vp of [{ width: 1280, height: 900, tag: '1280' }, { width: 390, height: 844, tag: '390' }]) {
    for (const id of MODULES) {
      const page = await newPage(browser, { scheme: 'light', width: vp.width, height: vp.height })
      await goto(page, `/test/${id}`)
      await page.keyboard.press('Shift')
      const stops = []
      for (let i = 0; i < 14; i += 1) {
        await page.keyboard.press('Tab')
        stops.push(
          await page.evaluate(() => {
            const el = document.activeElement
            if (!el || el === document.body) return { tag: 'body' }
            const cs = getComputedStyle(el)
            return {
              tag: el.tagName.toLowerCase(),
              cls: String(el.className).trim().split(/\s+/).slice(0, 2).join('.'),
              name: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30),
              fv: el.matches(':focus-visible'),
              ring: cs.boxShadow !== 'none' || cs.outlineStyle !== 'none',
            }
          }),
        )
      }
      const bad = stops.filter((s) => s.tag !== 'body' && !s.ring)
      const noName = stops.filter((s) => s.tag !== 'body' && !s.name)
      out.focus[`${id}-${vp.tag}`] = { bad, noName }
      console.log(`${vp.tag} ${id}: ${stops.length} stops, no-ring=${bad.length} no-name=${noName.length}`)

      const small = await page.evaluate(() => {
        const sel =
          'button:not([disabled]), select, input, textarea, a[href], [role="button"], [role="radio"], [role="tab"], [role="switch"], [tabindex]:not([tabindex="-1"])'
        const bad = []
        document.querySelectorAll(sel).forEach((el) => {
          const cs = getComputedStyle(el)
          if (cs.display === 'none' || cs.visibility === 'hidden') return
          if (cs.display === 'inline' && el.tagName === 'A') return
          const r = el.getBoundingClientRect()
          if (r.width === 0 || r.height === 0) return
          if (r.width < 24 || r.height < 24)
            bad.push(
              `${el.tagName.toLowerCase()}.${String(el.className).trim().split(/\s+/).join('.')} ${Math.round(r.width)}x${Math.round(r.height)}`,
            )
        })
        return bad
      })
      out.targets[`${id}-${vp.tag}`] = small
      if (small.length) console.log(`   small targets ${vp.tag} ${id}: ${small.join(', ')}`)
      await page.context().close()
    }
  }

  // report page inventory
  {
    const page = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await goto(page, '/report')
    out.report = await page.evaluate(() => ({
      headings: [...document.querySelectorAll('h1,h2,h3,h4')].map((h) => `${h.tagName} ${(h.textContent ?? '').trim().slice(0, 44)}`),
      tables: [...document.querySelectorAll('table')].map((t) => ({
        caption: t.querySelector('caption')?.textContent?.trim() ?? '',
        headers: [...t.querySelectorAll('th')].map((h) => `${h.getAttribute('scope') ?? '-'}:${h.textContent?.trim()}`),
      })),
      fields: [...document.querySelectorAll('input,select,textarea')].map((e) => ({
        tag: e.tagName,
        labelled:
          e.getAttribute('aria-label') ??
          document.querySelector(`label[for="${CSS.escape(e.id)}"]`)?.textContent?.trim() ??
          e.closest('label')?.textContent?.trim() ??
          '',
      })),
      live: [...document.querySelectorAll('[aria-live]')].map((e) => `${e.getAttribute('aria-live')} ${String(e.className)}`),
    }))
    console.log('report:', JSON.stringify(out.report).slice(0, 400))
    await page.context().close()
  }

  // 320px reflow with scroll-container attribution
  for (const route of ['/', '/report', '/kit', '/test/keyboard', '/test/display', '/test/mouse', '/test/system']) {
    const page = await newPage(browser, { scheme: 'light', width: 320, height: 640 })
    await goto(page, route)
    out.reflow[route] = await page.evaluate(() => {
      const docW = document.documentElement.clientWidth
      const bad = []
      document.querySelectorAll('body *').forEach((el) => {
        const cs = getComputedStyle(el)
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') return
        const r = el.getBoundingClientRect()
        if (r.width === 0 || r.height === 0) return
        if (r.right <= docW + 1) return
        // a scroll container legitimately holds content wider than the viewport
        let n = el.parentElement
        let scroller = ''
        while (n) {
          const p = getComputedStyle(n)
          if (p.overflowX === 'auto' || p.overflowX === 'scroll') {
            scroller = `${n.tagName.toLowerCase()}.${String(n.className).trim().split(/\s+/).join('.')}`
            break
          }
          n = n.parentElement
        }
        bad.push(
          `${el.tagName.toLowerCase()}.${String(el.className).trim().split(/\s+/).slice(0, 2).join('.')} right=${Math.round(r.right)} scroller=${scroller || 'NONE'}`,
        )
      })
      return { docW, scrollW: document.documentElement.scrollWidth, hScroll: document.documentElement.scrollWidth > docW + 1, bad: [...new Set(bad)].slice(0, 12) }
    })
    console.log('320', route, JSON.stringify(out.reflow[route]))
    await page.context().close()
  }
} finally {
  await browser.close()
}
saveJson('manual-results.json', out)