import { launch, newPage, AXE_SRC } from './lib.mjs'
const b = await launch()
for (const scheme of ['light','dark']) {
  const p = await newPage(b, { scheme, width: 320, height: 640 })
  await p.goto('http://localhost:4203/test/display', { waitUntil: 'load', timeout: 120000 })
  await p.locator('h1').first().waitFor({ timeout: 90000 })
  await p.addScriptTag({ content: AXE_SRC })
  const r = await p.evaluate(async () => {
    const res = await window.axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast'] } })
    return res.violations.flatMap(v => v.nodes.map(n => ({ html: n.html.slice(0,200), summary: n.failureSummary?.replace(/\n/g,' ') })))
  })
  console.log(scheme, JSON.stringify(r, null, 1))
  await p.context().close()
}
await b.close()
