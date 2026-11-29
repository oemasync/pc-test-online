import { mountWithPlugins } from '@/test-utils/mount'
import { describe, expect, it } from 'vitest'
import KitStatusBadge from './KitStatusBadge.vue'

describe('KitStatusBadge', () => {
  for (const s of ['pending', 'running', 'passed', 'failed', 'skipped'] as const) {
    it(`renders ${s}`, () => {
      const w = mountWithPlugins(KitStatusBadge, { props: { status: s } })
      expect(w.text().length).toBeGreaterThan(0)
    })
  }
})

