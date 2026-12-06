import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { i18n } from '@/i18n'
import TestPage from './TestPage.vue'
import { enter, leave, markStarted } from '@/core/results'

const deferreds: Record<string, { resolve: (value: unknown) => void }> = {}

const modules = [
  {
    id: 'a',
    order: 1,
    titleKey: 'tests.a.title',
    descriptionKey: 'tests.a.description',
    component: () =>
      new Promise((resolve) => {
        deferreds.a = { resolve }
      }),
    isSupported: () => true,
    profiles: { desktop: 'flow' },
  },
  {
    id: 'b',
    order: 2,
    titleKey: 'tests.b.title',
    descriptionKey: 'tests.b.description',
    component: () =>
      new Promise((resolve) => {
        deferreds.b = { resolve }
      }),
    isSupported: () => true,
    profiles: { desktop: 'flow' },
  },
  {
    id: 'c',
    order: 3,
    titleKey: 'tests.c.title',
    descriptionKey: 'tests.c.description',
    component: () =>
      new Promise((resolve) => {
        deferreds.c = { resolve }
      }),
    isSupported: () => false,
    profiles: { desktop: 'flow' },
  },
]

vi.mock('@/core/registry', () => ({
  getTestModule: (id: string) => modules.find((m) => m.id === id),
  getTestModules: () => [...modules],
}))

vi.mock('@/core/results', () => ({
  getStatus: () => 'pending',
  skip: vi.fn(),
  start: vi.fn(),
  enter: vi.fn(),
  leave: vi.fn(),
  markStarted: vi.fn(),
}))

describe('TestPage', () => {
  beforeEach(() => {
    for (const k of Object.keys(deferreds)) delete deferreds[k]
    vi.mocked(enter).mockClear()
    vi.mocked(leave).mockClear()
    vi.mocked(markStarted).mockClear()
  })

  it('ignores a stale module load that resolves out of order', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/test/:id', component: TestPage }],
    })
    await router.push('/test/a')
    await router.isReady()
    const wrapper = mount(TestPage, { global: { plugins: [i18n, router] } })
    await flushPromises()

    await router.push('/test/b')
    await flushPromises()

    // resolve the stale 'a' loader first
    deferreds.a!.resolve({ default: { template: '<div data-testid="mod-a">A</div>' } })
    await flushPromises()

    // 'a' must not have rendered
    expect(wrapper.find('[data-testid="mod-a"]').exists()).toBe(false)

    // resolve the current 'b' loader
    deferreds.b!.resolve({ default: { template: '<div data-testid="mod-b">B</div>' } })
    await flushPromises()

    expect(wrapper.find('[data-testid="mod-b"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="mod-a"]').exists()).toBe(false)
  })

  it('does not mark a blocked module as started when it is visited', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/test/:id', component: TestPage }],
    })
    await router.push('/test/c')
    await router.isReady()
    mount(TestPage, { global: { plugins: [i18n, router] } })
    await flushPromises()

    expect(enter).not.toHaveBeenCalled()
    expect(leave).not.toHaveBeenCalled()
  })

  it('says Unavailable in the header and names the problem once (U1/U1b)', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/test/:id', component: TestPage }],
    })
    await router.push('/test/c')
    await router.isReady()
    const wrapper = mount(TestPage, { global: { plugins: [i18n, router] } })
    await flushPromises()

    // U1: the header pill is the neutral Unavailable, not "Not started"
    const header = wrapper.find('[data-testid="test-status"]')
    expect(header.text()).toBe('Unavailable')
    expect(header.classes().join(' ')).not.toMatch(
      /kit-badge--(danger|warning|success|accent|info)/,
    )

    // U1b: the header pill says it once — the block itself carries no second
    // pill — and the heading names the problem with the reason as body.
    const block = wrapper.find('[data-testid="module-unavailable"]')
    expect(block.text()).not.toContain('Unavailable')
    expect(block.text()).toContain("isn't available on this device")
    expect(block.text()).not.toContain('Not supported in this browser')
    expect(block.find('.tp-blocked__title').exists()).toBe(false)
  })

  it('enters a usable module (the clock runs) without marking it started when it is visited', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/test/:id', component: TestPage }],
    })
    await router.push('/test/a')
    await router.isReady()
    mount(TestPage, { global: { plugins: [i18n, router] } })
    await flushPromises()

    expect(enter).toHaveBeenCalledWith('a')
    // U3: visiting is not an interaction. `enter` starts the active-time clock
    // and must never mark the module started — that needs an explicit
    // `markStarted(id)` from the module itself.
    expect(markStarted).not.toHaveBeenCalled()
  })
})
