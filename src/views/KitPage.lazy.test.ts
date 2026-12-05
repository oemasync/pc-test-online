import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/* F2 (S3): /kit mounted all ten design-system sections at once (mobile TBT
   58.6 s on the loaded host). Each section is now gated on a flag that flips
   when its 1px sentinel comes within 300px of the viewport. happy-dom has no
   layout, so the structure is asserted on the source, the way
   ReportPage.layout.test.ts does. */

const source = () => readFileSync(resolve(process.cwd(), 'src/views/KitPage.vue'), 'utf8')

describe('KitPage lazy sections', () => {
  it('gates every KitSection behind a per-section flag', () => {
    const css = source()
    const sections = (css.match(/<KitSection\b/g) ?? []).length
    const gates = (css.match(/v-if="shown\['/g) ?? []).length
    expect(sections).toBeGreaterThan(1)
    expect(gates).toBe(sections)
  })

  it('observes a 1px sentinel per section and disconnects on unmount', () => {
    const css = source()
    const sentinels = (css.match(/class="kit-page__sentinel"/g) ?? []).length
    expect(sentinels).toBe((css.match(/<KitSection\b/g) ?? []).length)
    expect(css).toMatch(/new IntersectionObserver\(/)
    expect(css).toMatch(/rootMargin: '300px 0px'/)
    expect(css).toMatch(/onUnmounted\(\(\) => \{[\s\S]*observer\?\.disconnect\(\)/)
  })

  it('keeps the sentinel box at 1px so an unmounted section takes no space', () => {
    const body = /\.kit-page__sentinel\s*\{([^}]*)\}/.exec(source())
    expect(body).not.toBeNull()
    expect(body![1]).toMatch(/min-block-size:\s*1px/)
  })

  it('falls back to rendering everything without IntersectionObserver', () => {
    expect(source()).toMatch(/typeof IntersectionObserver === 'undefined'/)
  })
})
