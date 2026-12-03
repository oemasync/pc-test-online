// Contrast + target size for the overview and report pages at 320/390/1280,
// light and dark, using the same compositing model as lib.mjs layoutAudit.
import { launch, newPage, goto, layoutAudit, saveJson } from './lib.mjs'

const out = []
const browser = await launch()
try {
  for (const scheme of ['light', 'dark']) {
    for (const vp of [{ width: 320, height: 640, tag: '320' }, { width: 390, height: 844, tag: '390' }, { width: 1280, height: 900, tag: '1280' }]) {
      for (const route of ['/', '/report', '/test/system']) {
        const page = await newPage(browser, { scheme, width: vp.width, height: vp.height })
        await goto(page, route)
        const L = await layoutAudit(page)
        out.push({ scheme, vp: vp.tag, route, contrast: L.contrast })
        console.log(`${scheme} ${vp.tag} ${route}: ${L.contrast.length} contrast hits`)
        for (const c of L.contrast) console.log('   ', c)
        await page.context().close()
      }
    }
  }
} finally {
  await browser.close()
}
saveJson('contrast-results.json', out)