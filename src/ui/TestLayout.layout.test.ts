import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

/* W5 visual E-F: the verdict pill ellipsized between 640 and 1023px, and the
   sticky dock covered scrolled content at 390px. Asserted on the stylesheet
   source: happy-dom does not lay out. */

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

  it('F: the scroller reserves the dock height as scroll padding', () => {
    const body = /\.tl\s*\{([^}]*)\}/.exec(source)
    expect(body).not.toBeNull()
    expect(body![1]).toMatch(/scroll-padding-bottom:\s*calc\(/)
  })
})