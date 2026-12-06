import { describe, expect, it, vi, beforeEach } from 'vitest'
import { nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory, type Router } from 'vue-router'
import { i18n } from '@/i18n'
import TestPage from '@/views/TestPage.vue'
import * as results from '@/core/results'
import { useCapabilities } from '@/ui/shell/useCapabilities'

/* Audit round 1 #4. enter() itself does leave()+re-enter() for an id that is
   already active, so the watcher in TestPage must not call it again when
   `usable` flips false -> true for the module the tester is already on. The
   sequence under test is the real one: capability detection resolves
   asynchronously, so `usable` goes true -> false -> true on a single id.

   This file deliberately uses the REAL results store and the REAL capability
   path (only detectCapabilities is stubbed) — the point is the visit count and
   the active-time clock. */

const Probe = { name: 'Probe', template: '<div>probe</div>' }

const globals = vi.hoisted(() => ({
  mod: null as unknown,
  caps: { value: {} as Record<string, string> },
}))

vi.mock('@/core/registry', () => ({
  getTestModule: (id: string) =>
    globals.mod && (globals.mod as { id: string }).id === id ? globals.mod : undefined,
  getTestModules: () => (globals.mod ? [globals.mod] : []),
}))

vi.mock('@/core/environment', () => ({
  detectCapabilities: () => Promise.resolve(globals.caps.value),
}))

function makeRouter(): Router {
  return createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/test/:id', component: TestPage }],
  })
}

function mod(id: string) {
  return {
    id,
    order: 0,
    capability: 'camera',
    titleKey: `tests.${id}.title`,
    descriptionKey: `tests.${id}.description`,
    component: () => Promise.resolve({ default: Probe }),
    isSupported: () => true,
    profiles: { desktop: 'flow' },
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

async function open(router: Router, id: string) {
  await router.push(`/test/${id}`)
  await router.isReady()
  const wrapper = mount(TestPage, { global: { plugins: [i18n, router] } })
  await flushPromises()
  return wrapper
}

describe('TestPage usable transitions', () => {
  beforeEach(() => {
    results.reset()
    globals.caps.value = { camera: 'available' }
    globals.mod = mod('a')
  })

  it('usable true -> false -> true keeps one visit and stops the clock while unusable', async () => {
    const router = makeRouter()
    const wrapper = await open(router, 'a')

    expect(results.getResult('a')?.visits).toBe(1)
    expect(results.getResult('a')?.activeMs).toBeUndefined()

    // While usable the active clock runs (elapsed grows, activeMs not yet frozen).
    await sleep(120)
    const running = results.elapsed('a')
    expect(running).toBeGreaterThanOrEqual(80)
    expect(results.getResult('a')?.activeMs).toBeUndefined()

    // Capability detection now says the module cannot run here: leave() freezes
    // the active time at its current value.
    globals.caps.value = { camera: 'unsupported' }
    await useCapabilities().refresh()
    await nextTick()
    const frozen = results.getResult('a')?.activeMs ?? 0
    expect(frozen).toBeGreaterThanOrEqual(80)

    // It stays frozen for as long as the module is unusable.
    await sleep(150)
    expect(results.getResult('a')?.activeMs).toBe(frozen)
    expect(results.getResult('a')?.visits).toBe(1)

    // Becoming usable again restarts the clock (resume, not enter) and must not
    // count a second visit.
    globals.caps.value = { camera: 'available' }
    await useCapabilities().refresh()
    await nextTick()
    expect(results.getResult('a')?.visits).toBe(1)
    expect(results.getResult('a')?.activeMs).toBe(frozen)

    // The clock is running again: a later leave() adds to activeMs.
    await sleep(120)
    globals.caps.value = { camera: 'unsupported' }
    await useCapabilities().refresh()
    await nextTick()
    expect(results.getResult('a')?.visits).toBe(1)
    expect(results.getResult('a')?.activeMs ?? 0).toBeGreaterThan(frozen)

    wrapper.unmount()
  })

  // Audit round 2 #1 (b): a page that opens while capabilities are still loading
  // (usable=false) and then becomes usable must be entered exactly once.
  it('a page opened unusable is entered once when it becomes usable', async () => {
    globals.caps.value = { camera: 'unsupported' }
    const router = makeRouter()
    const wrapper = await open(router, 'a')

    expect(results.getResult('a')?.visits).toBeUndefined()

    globals.caps.value = { camera: 'available' }
    await useCapabilities().refresh()
    await nextTick()

    expect(results.getResult('a')?.visits).toBe(1)
    await sleep(120)
    expect(results.elapsed('a')).toBeGreaterThanOrEqual(80)

    wrapper.unmount()
  })

  it('a real id change leaves the old module and enters the new one', async () => {
    const router = makeRouter()
    const wrapper = await open(router, 'a')
    expect(results.getResult('a')?.visits).toBe(1)

    globals.mod = mod('b')
    await router.push('/test/b')
    await flushPromises()

    expect(results.getResult('b')?.visits).toBe(1)
    // The old module was left, so its active time is frozen.
    expect(results.getResult('a')?.activeMs).toBeGreaterThanOrEqual(0)
    expect(results.getResult('a')?.visits).toBe(1)
    wrapper.unmount()
  })
})
