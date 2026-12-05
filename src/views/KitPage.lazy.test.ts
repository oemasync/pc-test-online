import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/* F2 (S3): /kit mounted all ten design-system sections at once (mobile TBT
   58.6 s on the loaded host). Each section is now behind a KitLazy wrapper that
   renders its slot only once an IntersectionObserver reports the placeholder
   near the viewport. happy-dom has no layout, so the structure is asserted on
   the source, the way ReportPage.layout.test.ts does. */

const source = () => readFileSync(resolve(process.cwd(), 'src/views/KitPage.vue'), 'utf8')

describe('KitPage lazy sections', () => {
  it('wraps every KitSection in the lazy observer wrapper', () => {
    const css = source()
    const sections = (css.match(/<KitSection\b/g) ?? []).length
    const wrappers = (css.match(/<KitLazy>/g) ?? []).length
    expect(sections).toBeGreaterThan(1)
    expect(wrappers).toBe(sections)
  })

  it('renders the slot only once the observer has fired', () => {
    const css = source()
    expect(css).toMatch(/shown\.value \? slots\.default\?\.\(\) : \[\]/)
    expect(css).toMatch(/new IntersectionObserver\(/)
    // The observer must be disconnected on unmount, not left behind.
    expect(css).toMatch(/onUnmounted\(\(\) => \{\s*observer\?\.disconnect\(\)/)
  })

  it('keeps a placeholder box so an unmounted section takes no space', () => {
    const body = /\.kit-page__lazy\s*\{([^}]*)\}/.exec(source())
    expect(body).not.toBeNull()
    expect(body![1]).toMatch(/min-block-size:\s*1px/)
  })
})