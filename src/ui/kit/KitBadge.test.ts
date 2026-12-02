import badgeSrc from './KitBadge.vue?raw'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import KitBadge from './KitBadge.vue'

describe('KitBadge', () => {
  it('renders slot', () => {
    const w = mount(KitBadge, { slots: { default: 'New' } })
    expect(w.text()).toContain('New')
  })
  it('dot renders', () => {
    const w = mount(KitBadge, { props: { dot: true }, slots: { default: 'New' } })
    expect(w.find('.kit-badge__dot').exists()).toBe(true)
  })
  it('uppercase class', () => {
    const w = mount(KitBadge, { props: { uppercase: true }, slots: { default: 'New' } })
    expect(w.classes()).toContain('kit-badge--uppercase')
  })

  /* CHIP: the pill had a fixed 22px height, so a badge whose text wrapped (a
     long "Detected layout…" value in a 390px card) spilled its second line
     outside the pill. The box has to grow with its content. */
  it('grows with wrapped content instead of clipping it', () => {
    const rule = badgeSrc.match(/\.kit-badge\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(rule).toMatch(/height:\s*auto/)
    expect(rule).toMatch(/min-height:\s*22px/)
    expect(rule).toMatch(/white-space:\s*normal/)
    // the only height declaration is `auto` — no fixed 22px box left
    const heights = (rule.match(/^\s*height:\s*[^;]+/gm) ?? []).map((s) => s.trim())
    expect(heights).toEqual(['height: auto'])
  })
})

