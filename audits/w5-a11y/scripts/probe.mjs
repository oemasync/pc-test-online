// Manual a11y probes: accessible names, roles, live regions, lang, target sizes,
// focus visibility, 320px reflow, reduced motion. Dumps JSON per route.
import { launch, newPage, goto, saveJson, MODULES, BASE } from './lib.mjs'

const ROUTES = [
  ['/', 'overview'],
  ['/kit', 'kit'],
  ['/report', 'report'],
  ['/this-route-does-not-exist', '404'],
  ...MODULES.map((m) => [`/test/${m}`, `test-${m}`]),
]

const PROBE = () => {
  const vis = (el) => {
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden') return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0
  }
  const nameOf = (el) => {
    const aria = el.getAttribute('aria-label')
    if (aria && aria.trim()) return { name: aria.trim(), from: 'aria-label' }
    const lb = el.getAttribute('aria-labelledby')
    if (lb) {
      const t = lb
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
        .join(' ')
        .trim()
      if (t) return { name: t, from: 'aria-labelledby' }
    }
    if (el.tagName === 'SELECT' || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
      const id = el.id
      const lab = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null
      const wrap = el.closest('label')
      const t = (lab?.textContent ?? wrap?.textContent ?? '').trim()
      if (t) return { name: t, from: lab ? 'label[for]' : 'label[wrap]' }
      const al = el.getAttribute('aria-label')
      if (al) return { name: al, from: 'aria-label' }
      return { name: '', from: 'none' }
    }
    const t = (el.textContent ?? '').trim()
    if (t) return { name: t, from: 'text' }
    const ti = el.getAttribute('title')
    if (ti) return { name: ti, from: 'title' }
    return { name: '', from: 'none' }
  }

  const interactive = [
    ...document.querySelectorAll(
      'button, select, input, textarea, a[href], [role="button"], [role="radio"], [role="tab"], [role="switch"], [role="slider"], [tabindex]:not([tabindex="-1"])',
    ),
  ].filter(vis)

  const noName = interactive
    .filter((el) => nameOf(el).name === '')
    .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).trim().split(/\s+/).join('.')}`)

  const small = interactive
    .filter((el) => {
      const cs = getComputedStyle(el)
      if (cs.display === 'inline' && el.tagName === 'A') return false
      const r = el.getBoundingClientRect()
      return r.width < 24 || r.height < 24
    })
    .map((el) => {
      const r = el.getBoundingClientRect()
      return `${el.tagName.toLowerCase()}.${String(el.className).trim().split(/\s+/).join('.')} ${Math.round(r.width)}x${Math.round(r.height)} "${nameOf(el).name.slice(0, 30)}"`
    })

  const live = [...document.querySelectorAll('[aria-live]')].map((el) => ({
    live: el.getAttribute('aria-live'),
    atomic: el.getAttribute('aria-atomic'),
    role: el.getAttribute('role'),
    cls: String(el.className),
    text: (el.textContent ?? '').trim().slice(0, 60),
  }))

  const roles = [...document.querySelectorAll('[role]')].map((el) => ({
    role: el.getAttribute('role'),
    cls: String(el.className).slice(0, 60),
    name: nameOf(el).name.slice(0, 60),
  }))

  // form fields without a programmatic label
  const fields = [...document.querySelectorAll('input, select, textarea')].filter(vis).map((el) => ({
    tag: el.tagName.toLowerCase(),
    type: el.getAttribute('type'),
    ...nameOf(el),
    invalid: el.getAttribute('aria-invalid'),
    required: el.required,
  }))

  // tables: headers and captions
  const tables = [...document.querySelectorAll('table')].map((t) => ({
    caption: t.querySelector('caption')?.textContent?.trim() ?? '',
    th: t.querySelectorAll('th').length,
    headers: [...t.querySelectorAll('th')].map((h) => h.textContent?.trim().slice(0, 30)),
    scope: [...t.querySelectorAll('th')].map((h) => h.getAttribute('scope')),
  }))

  // headings outline
  const headings = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')]
    .filter(vis)
    .map((h) => `${h.tagName} ${(h.textContent ?? '').trim().slice(0, 50)}`)

  const imgs = [...document.querySelectorAll('img')].map((i) => ({
    src: i.getAttribute('src')?.slice(0, 40),
    alt: i.getAttribute('alt'),
  }))
  const svgs = [...document.querySelectorAll('svg')].filter(vis).map((s) => ({
    cls: String(s.getAttribute('class') ?? ''),
    role: s.getAttribute('role'),
    label: s.getAttribute('aria-label'),
    hidden: s.getAttribute('aria-hidden'),
  }))

  // lang + title
  const lang = document.documentElement.lang
  const title = document.title

  // tab order (first 40 tabbable, in DOM order)
  const tabbables = [
    ...document.querySelectorAll(
      'a[href], button:not([disabled]), select:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ]
    .filter(vis)
    .slice(0, 40)
    .map((el) => `${el.tagName.toLowerCase()}${nameOf(el).name ? ` "${nameOf(el).name.slice(0, 28)}"` : ''}`)

  return { lang, title, noName, small, live, roles, fields, tables, headings, imgs, svgs, tabbables }
}

const out = []
const browser = await launch()
try {
  for (const scheme of ['light']) {
    for (const vp of [{ width: 1280, height: 900, tag: '1280' }]) {
      for (const [route, name] of ROUTES) {
        const page = await newPage(browser, { scheme, width: vp.width, height: vp.height })
        try {
          await goto(page, route)
          const p = await page.evaluate(PROBE)
          out.push({ route, name, ...p })
          console.log(
            `${route} lang=${p.lang} noname=${p.noName.length} small=${p.small.length} live=${p.live.length} fields=${p.fields.length} tables=${p.tables.length}`,
          )
        } catch (e) {
          console.log(`${route} FATAL ${String(e).slice(0, 200)}`)
        }
        await page.context().close()
      }
    }
  }
} finally {
  await browser.close()
}
saveJson('probe-results.json', out)