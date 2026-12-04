import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

/* W5 visual E: the verdict pill ellipsized between 640 and 1023px. Asserted on
   the stylesheet source: happy-dom does not lay out.

   Visual F (the sticky dock covering the last content at 390px) used to have a
   source-text case here. It was tautological — .tl is not a scroll container, so
   scroll-padding-bottom on it can never change anything, and a text assertion
   cannot fail on the real behaviour. F is now covered by e2e/dock-overlap.spec.ts,
   which measures the dock and the last content element in a real browser. */

const source = readFileSync(resolve(process.cwd(), 'src/ui/TestLayout.vue'), 'utf8')

describe('TestLayout narrow-width layout', () => {
  it('E: the suggestion pill wraps up to 1023px, not only under 640px', () => {
    const blocks = [...source.matchAll(/@media \(max-width: (\d+)px\) \{([\s\S]*?)\n\}/g)]
    const wide = blocks.find((b) => b[1] === '1023')
    expect(wide, 'a max-width:1023px block exists').toBeDefined()
    const body = wide![2]!
    expect(body).toMatch(/\.tl__suggestion\s*\{[^}]*align-items:\s*flex-start/)
    expect(body).toMatch(/\.tl__suggestion-text\s*\{[^}]*white-space:\s*normal/)
    expect(body).toMatch(/\.tl__suggestion-text\s*\{[^}]*text-overflow:\s*clip/)
  })
})
