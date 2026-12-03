// Language switching, 320px reflow (200% zoom), reduced motion, target sizes,
// and the accessible-name / role / live-region inventory for the report page.
import { launch, newPage, goto, saveJson, BASE } from './lib.mjs'

const out = { lang: {}, reflow320: {}, reduced: {}, report: {}, kit: {} }

const browser = await launch()
try {
  // ---------- lang attribute when switching en<->es ----------
  {
    const page = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await goto(page, '/')
    const read = () =>
      page.evaluate(() => ({
        lang: document.documentElement.lang,
        title: document.title,
        h1: document.querySelector('h1')?.textContent?.trim(),
        nav: [...document.querySelectorAll('.tabs__item')].map((a) => a.textContent?.trim()),
      }))
    out.lang.initial = await read()
    await page.locator('.lang select').selectOption('es')
    await page.waitForTimeout(300)
    out.lang.afterEs = await read()
    await page.reload({ waitUntil: 'load' })
    await page.locator('.lang select').waitFor({ timeout: 20000 })
    out.lang.afterReload = await read()
    await page.locator('.lang select').selectOption('en')
    await page.waitForTimeout(200)
    out.lang.backToEn = await read()
    console.log('lang:', JSON.stringify(out.lang))
    await page.context().close()
  }

  // ---------- 200% zoom / reflow at 320px ----------
  for (const route of ['/', '/kit', '/report', '/test/keyboard', '/test/display', '/test/system']) {
    const page = await newPage(browser, { scheme: 'light', width: 320, height: 640 })
    await goto(page, route)
    out.reflow320[route] = await page.evaluate(() => {
      const docW = document.documentElement.clientWidth
      const bad = []
      document.querySelectorAll('body *').forEach((el) => {
        const cs = getComputedStyle(el)
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') return
        const r = el.getBoundingClientRect()
        if (r.width === 0 || r.height === 0) return
        if (r.right > docW + 1) {
          bad.push(`${el.tagName.toLowerCase()}.${String(el.className).trim().split(/\s+/).slice(0, 2).join('.')} right=${Math.round(r.right)}`)
        }
      })
      // scrollable containers are allowed to scroll, but the page itself must not
      return {
        docW,
        scrollW: document.documentElement.scrollWidth,
        hScroll: document.documentElement.scrollWidth > docW + 1,
        offenders: [...new Set(bad)].slice(0, 15),
      }
    })
    console.log('320', route, JSON.stringify(out.reflow320[route]))
    await page.context().close()
  }

  // ---------- reduced motion ----------
  {
    const page = await newPage(browser, { scheme: 'light', width: 1280, height: 900, reducedMotion: 'reduce' })
    await goto(page, '/test/display')
    out.reduced = await page.evaluate(() => {
      const offenders = []
      document.querySelectorAll('body *').forEach((node) => {
        const cs = getComputedStyle(node)
        const dur = (v) =>
          v
            .split(',')
            .map((p) => parseFloat(p))
            .reduce((m, n) => (Number.isFinite(n) ? Math.max(m, n) : m), 0)
        if (dur(cs.transitionDuration) > 0.05) offenders.push(`transition ${node.className}`)
        if (dur(cs.animationDuration) > 0.05) offenders.push(`animation ${node.className}`)
      })
      return { offenders: [...new Set(offenders)].slice(0, 20), count: offenders.length }
    })
    console.log('reduced-motion offenders:', out.reduced.count)
    await page.context().close()
  }

  // ---------- report page inventory ----------
  {
    const page = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await goto(page, '/report')
    out.report = await page.evaluate(() => ({
      headings: [...document.querySelectorAll('h1,h2,h3')].map((h) => `${h.tagName} ${h.textContent?.trim().slice(0, 40)}`),
      tables: [...document.querySelectorAll('table')].map((t) => ({
        caption: t.querySelector('caption')?.textContent?.trim() ?? '',
        th: [...t.querySelectorAll('th')].map((h) => h.textContent?.trim()),
      })),
      live: [...document.querySelectorAll('[aria-live]')].map((e) => `${e.getAttribute('aria-live')} ${e.className}`),
      buttons: [...document.querySelectorAll('button')].map((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').trim().slice(0, 40)),
    }))
    console.log('report:', JSON.stringify(out.report).slice(0, 500))
    await page.context().close()
  }

  // ---------- kit page inventory (segmented/tabs meter roles) ----------
  {
    const page = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await goto(page, '/kit')
    out.kit = await page.evaluate(() => ({
      roles: [...document.querySelectorAll('[role]')].map((e) => `${e.getAttribute('role')} "${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 30)}"`),
      meters: [...document.querySelectorAll('[role="meter"], meter, progress')].map((e) => ({
        tag: e.tagName,
        now: e.getAttribute('aria-valuenow'),
        min: e.getAttribute('aria-valuemin'),
        max: e.getAttribute('aria-valuemax'),
        label: e.getAttribute('aria-label'),
        text: e.getAttribute('aria-valuetext'),
      })),
      small: [...document.querySelectorAll('button, select, [role="tab"], [role="radio"], [role="switch"]')]
        .filter((e) => e.offsetParent !== null)
        .map((e) => {
          const r = e.getBoundingClientRect()
          return `${e.tagName.toLowerCase()} ${Math.round(r.width)}x${Math.round(r.height)} "${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 24)}"`
        })
        .filter((s) => {
          const m = s.match(/(\d+)x(\d+)/)
          return m && (+m[1] < 24 || +m[2] < 24)
        }),
    }))
    console.log('kit roles:', out.kit.roles.length, 'meters:', out.kit.meters.length, 'small:', out.kit.small)
    await page.context().close()
  }
} finally {
  await browser.close()
}
saveJson('misc-results.json', out)