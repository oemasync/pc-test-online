import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { i18n } from '@/i18n'
import { pass, reset, start, fail } from '@/core/results'
import OverviewPage from './OverviewPage.vue'
import { useDeviceProfile } from '@/ui/shell/useDeviceProfile'

/** Stub icon / lazy component: defined once, outside the factory, because
 *  vue/one-component-per-file counts every component in the file. */
const StubIcon = defineComponent({ render: () => h('svg') })
const stubComponent = () => Promise.resolve(StubIcon)

/** A stub module list: the registry is mocked so the cards are deterministic. */
function mod(over: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'keyboard',
    order: 1,
    titleKey: 'tests.keyboard.title',
    descriptionKey: 'tests.keyboard.description',
    icon: StubIcon,
    component: stubComponent,
    estimatedSeconds: 45,
    // M1: the stub modules are desktop flow modules unless a test says otherwise.
    profiles: { desktop: 'flow' },
    ...over,
  }
}

let currentModules = [mod()]

vi.mock('@/core/registry', () => ({
  getTestModules: () => [...currentModules],
  getTestModule: (id: string) => currentModules.find((m) => m.id === id),
}))

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: OverviewPage },
    { path: '/test/:id', component: { template: '<div />' } },
  ],
})

async function mountPage() {
  const wrapper = mount(OverviewPage, { global: { plugins: [i18n, router] } })
  await flushPromises()
  await nextTick()
  return wrapper
}

function cardFor(wrapper: ReturnType<typeof mount>, title: string) {
  return wrapper.findAll('.test-card').find((c) => c.find('.test-card__title').text() === title)!
}

describe('OverviewPage test cards', () => {
  beforeEach(async () => {
    reset()
    currentModules = [
      mod(),
      mod({
        id: 'battery',
        order: 2,
        titleKey: 'tests.battery.title',
        descriptionKey: 'tests.battery.description',
      }),
      mod({
        id: 'touch',
        order: 3,
        titleKey: 'tests.touch.title',
        descriptionKey: 'tests.touch.description',
      }),
      mod({
        id: 'system',
        order: 4,
        titleKey: 'tests.system.title',
        descriptionKey: 'tests.system.description',
      }),
    ]
    await router.push('/')
    await router.isReady()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  /* ---------- H1: one status per card ---------- */
  it('H1: a card that never ran shows readiness in the footer and no top pill', async () => {
    const wrapper = await mountPage()
    const card = cardFor(wrapper, 'Keyboard Test')

    expect(card.find('.kit-badge').exists()).toBe(false)
    expect(card.get('.test-card__foot').text()).toContain('Ready · ~45s')
    expect(card.get('.test-card__foot').text()).not.toContain('Not started')
  })

  it('H1: the real state once run is the one status, on the badge alone', async () => {
    pass('keyboard')
    const wrapper = await mountPage()
    const card = cardFor(wrapper, 'Keyboard Test')

    expect(card.get('.kit-badge').text()).toContain('Passed')
    // the footer stays silent rather than repeating the state a second time
    expect(card.get('.test-card__foot').text()).not.toContain('Passed')
    expect(card.get('.test-card__foot').text()).not.toContain('Ready')
    expect(card.findAll('.kit-badge').length).toBe(1)
  })

  it('H1: a running test shows the running pill, not readiness', async () => {
    start('keyboard')
    const wrapper = await mountPage()
    const card = cardFor(wrapper, 'Keyboard Test')
    expect(card.get('.kit-badge').text()).toContain('In progress')
    expect(card.get('.test-card__foot').text()).not.toContain('Ready')
  })

  it('H1: a blocked card shows the Unavailable pill and never "Ready"', async () => {
    currentModules = [
      mod(),
      mod({
        id: 'touch',
        order: 2,
        titleKey: 'tests.touch.title',
        descriptionKey: 'tests.touch.description',
        isSupported: () => false,
      }),
    ]
    const wrapper = await mountPage()
    const card = cardFor(wrapper, 'Touch Test')

    const foot = card.get('.test-card__foot')
    expect(foot.text()).toContain('Unavailable')
    expect(foot.text()).not.toContain('Ready')
    expect(foot.find('.test-card__eta').exists()).toBe(false)
  })

  /* ---------- H2: unsupported is neutral and keeps the description ---------- */
  it('H2: an unsupported test uses a neutral Unavailable pill', async () => {
    currentModules = [
      mod(),
      mod({
        id: 'touch',
        order: 2,
        titleKey: 'tests.touch.title',
        descriptionKey: 'tests.touch.description',
        isSupported: () => false,
      }),
    ]
    const wrapper = await mountPage()
    const card = cardFor(wrapper, 'Touch Test')

    const chip = card.get('.test-card__foot .chip')
    // H2: the pill says "Unavailable"; the specific reason is its title and
    // accessible description, not the visible text
    expect(chip.text()).toContain('Unavailable')
    expect(chip.attributes('title')).toBe('This browser does not support the required API.')
    expect(chip.text()).toContain('This browser does not support the required API.')
    expect(chip.classes().join(' ')).not.toMatch(/chip--err|chip--warn/)
    expect(chip.classes().join(' ')).toContain('chip')
  })

  it('H2: an unsupported card keeps its real description', async () => {
    currentModules = [
      mod(),
      mod({
        id: 'touch',
        order: 2,
        titleKey: 'tests.touch.title',
        descriptionKey: 'tests.touch.description',
        isSupported: () => false,
      }),
    ]
    const wrapper = await mountPage()
    const card = cardFor(wrapper, 'Touch Test')
    // the module's own description key is used, not the capability help text
    const desc = card.get('.test-card__desc').text()
    expect(desc).toContain('multi-touch')
    expect(desc).not.toMatch(/does not support the required API/i)
  })

  /* ---------- H4: filter row scrolls instead of clipping ---------- */
  it('H4: the filter row is flagged scrollable at 390px when it overflows', async () => {
    const mm = {
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => mm),
    )
    const wrapper = await mountPage()
    // happy-dom lays nothing out, so the overflow is stubbed on the segmented
    // control (the element that scrolls) and the viewport change is replayed
    // through the media-query listener
    const seg = wrapper.get('.tests__filter .kit-segmented').element
    Object.defineProperty(seg, 'scrollWidth', { value: 400 })
    Object.defineProperty(seg, 'clientWidth', { value: 200 })
    // several components register matchMedia listeners; replay all of them
    for (const [type, fn] of mm.addEventListener.mock.calls) {
      if (type === 'change')
        (fn as (e: MediaQueryListEvent) => void)({ matches: true } as MediaQueryListEvent)
    }
    await nextTick()
    expect(wrapper.get('.tests__filter').classes()).toContain('tests__filter--scroll')
    expect(wrapper.get('.tests__filter-hint').text()).toBe('Scroll for more filters')
    wrapper.unmount()
    expect(mm.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function))
    vi.unstubAllGlobals()
  })

  it('H4: a narrow viewport that fits shows no fade or hint', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    )
    const wrapper = await mountPage()
    // scrollWidth === clientWidth: nothing to scroll, so no affordance
    expect(wrapper.get('.tests__filter').classes()).not.toContain('tests__filter--scroll')
    expect(wrapper.find('.tests__filter-hint').exists()).toBe(false)
    vi.unstubAllGlobals()
  })

  it('H4: the filter row is not scrollable on a wide viewport', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    )
    const wrapper = await mountPage()
    expect(wrapper.get('.tests__filter').classes()).not.toContain('tests__filter--scroll')
    vi.unstubAllGlobals()
  })

  /* ---------- H6: real track, not placeholder dashes ---------- */
  it('H6: the time card renders a meter, not a row of dashes', async () => {
    const wrapper = await mountPage()
    const timeCard = wrapper
      .findAll('.stat')
      .find((s) => s.get('.stat__head').text().includes('Time spent'))!
    expect(timeCard.find('.stat__meter').exists()).toBe(true)
    expect(timeCard.find('.stat__bars').exists()).toBe(false)
    expect(timeCard.text()).not.toContain('____')
  })

  it('H6: the time meter stays empty until time is recorded', async () => {
    const wrapper = await mountPage()
    const timeCard = wrapper
      .findAll('.stat')
      .find((s) => s.get('.stat__head').text().includes('Time spent'))!
    const fill = timeCard.get('.stat__meter-fill')
    expect(fill.attributes('style')).toContain('width: 0%')
  })

  /* ---------- H7: no duplicated OS row ---------- */
  it('H7: the device list shows the architecture instead of a repeating platform', async () => {
    // A Linux desktop, the case the review screenshotted: platform "Linux" under
    // OS "Linux" was the duplicate.
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      platform: 'Linux x86_64',
      languages: ['en-US'],
      language: 'en-US',
      hardwareConcurrency: 8,
      deviceMemory: 16,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 1920, height: 1080, colorDepth: 24 },
      devicePixelRatio: 1,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 1920, height: 1080, colorDepth: 24 })
    const wrapper = await mountPage()
    // wait for the env probe
    for (let i = 0; i < 40 && wrapper.findAll('.device__row').length === 0; i++) {
      await flushPromises()
      await new Promise((r) => setTimeout(r, 10))
    }
    const labels = wrapper.findAll('.device__row dt').map((dt) => dt.text())
    expect(labels).toContain('Architecture')
    expect(labels).not.toContain('Platform')
    // and the architecture never just repeats the OS name
    const osRow = wrapper.findAll('.device__row').find((r) => r.get('dt').text() === 'OS')!
    const archRow = wrapper
      .findAll('.device__row')
      .find((r) => r.get('dt').text() === 'Architecture')!
    const osName = osRow.get('dd').text().split(' ')[0]
    expect(archRow.get('dd').text()).not.toBe(osName)
    vi.unstubAllGlobals()
  })

  /* ---------- H3: two-line descriptions everywhere ---------- */
  it('H3: every card description uses the same two-line clamp', async () => {
    const wrapper = await mountPage()
    const descs = wrapper.findAll('.test-card__desc')
    expect(descs.length).toBe(currentModules.length)
    // happy-dom drops -webkit-line-clamp, so assert on the shared class rule the
    // component ships — that rule is what makes every card's clamp identical
    const { readFileSync } = await import('node:fs')
    const source = readFileSync(resolve(process.cwd(), 'src/views/OverviewPage.vue'), 'utf8')
    const rule = /\.test-card__desc\s*\{([^}]*)\}/.exec(source)
    expect(rule).not.toBeNull()
    expect(rule![1]).toMatch(/-webkit-line-clamp:\s*3/)
    expect(rule![1]).toMatch(/line-clamp:\s*3/)
    // the clamp is a floor too: a one-line description still reserves two lines
    expect(rule![1]).toMatch(/min-height:\s*calc\(var\(--fs-sm\) \* 1\.5 \* 2\)/)
    for (const d of descs) {
      expect(d.classes()).toContain('test-card__desc')
    }
  })

  /* ---------- score / time cards ---------- */
  it('shows an em dash for the score with no results', async () => {
    const wrapper = await mountPage()
    const scoreCard = wrapper
      .findAll('.stat')
      .find((s) => s.get('.stat__head').text().includes('Health score'))!
    expect(scoreCard.get('.stat__num').text()).toContain('—')
  })

  it('a failed test is reflected in the card border class', async () => {
    fail('keyboard')
    const wrapper = await mountPage()
    const card = cardFor(wrapper, 'Keyboard Test')
    expect(card.classes()).toContain('test-card--failed')
  })

  /* ---------- D1: the extras are a separate section below the grid ---------- */
  it('D1: the main grid holds the core flow and the extras sit in their own section', async () => {
    currentModules = [
      mod(),
      mod({
        id: 'battery',
        order: 2,
        titleKey: 'tests.battery.title',
        descriptionKey: 'tests.battery.description',
      }),
      mod({
        id: 'gamepad',
        order: 3,
        category: 'input',
        profiles: { desktop: 'extra' },
        titleKey: 'tests.gamepad.title',
        descriptionKey: 'tests.gamepad.description',
      }),
    ]
    const wrapper = await mountPage()
    const sections = wrapper.findAll('section.tests')
    expect(sections).toHaveLength(2)
    // The main grid's count is the core flow (2), not the module count (3).
    expect(sections[0]!.get('.section-title').text()).toContain('2')
    // The extras section has its own heading and marks the card optional.
    const extras = sections[1]!
    expect(extras.get('.section-title').text()).toMatch(/Extras/i)
    expect(extras.findAll('.test-card')).toHaveLength(1)
    expect(extras.get('.chip--optional').text()).toMatch(/Optional/i)
    // ...and the gamepad card is not in the main grid.
    expect(sections[0]!.findAll('.test-card')).toHaveLength(2)
    // The "Tests completed n/N" card's segmented bar has one segment per
    // main-flow test, so it agrees with the 0/2 above it (not 0/3).
    expect(wrapper.get('.stat__num').text()).toContain('/2')
    expect(wrapper.findAll('.stat__bar')).toHaveLength(2)
  })

  /* ---------- U6: an optional extra is never scored ---------- */
  it('U6: gamepad is an extra, so it is not part of the health score total', async () => {
    currentModules = [
      mod(),
      mod({
        id: 'battery',
        order: 2,
        titleKey: 'tests.battery.title',
        descriptionKey: 'tests.battery.description',
      }),
      mod({
        id: 'gamepad',
        order: 3,
        category: 'input',
        profiles: { desktop: 'extra' },
        titleKey: 'tests.gamepad.title',
        descriptionKey: 'tests.gamepad.description',
      }),
    ]
    const wrapper = await mountPage()
    // The hero's "N tests · ~M min" fact counts the main flow (2), not the
    // module count (3): an extra is optional and is not part of the check.
    const facts = wrapper.findAll('.hero__facts li').map((li) => li.text())
    expect(facts.some((f) => /2 tests/.test(f))).toBe(true)
    expect(facts.some((f) => /3 tests/.test(f))).toBe(false)
  })
})

describe('OverviewPage per-profile estimate and filters', () => {
  beforeEach(async () => {
    reset()
    // the profile is shared module state: a previous test may have left it set
    useDeviceProfile().setProfile(null)
    // a phone flow (display, touch) + one phone extra (benchmark)
    currentModules = [
      mod({
        id: 'display',
        order: 60,
        category: 'display',
        profiles: { phone: 'flow', desktop: 'flow' },
      }),
      mod({
        id: 'touch',
        order: 20,
        category: 'input',
        profiles: { phone: 'flow', desktop: 'flow' },
      }),
      mod({
        id: 'benchmark',
        order: 90,
        category: 'performance',
        profiles: { phone: 'extra', desktop: 'flow' },
      }),
      // a desktop-only extra, so the desktop chip row has an Extras chip
      mod({ id: 'gamepad', order: 100, category: 'input', profiles: { desktop: 'extra' } }),
    ]
  })

  it('the "~M min" estimate follows a live profile switch', async () => {
    const wrapper = await mountPage()
    const read = () => wrapper.find('[data-testid="hero-time"]').text()
    const desktop = read()
    await wrapper.find('[data-testid="profile-phone"]').trigger('click')
    await flushPromises()
    const phone = read()
    expect(phone).not.toBe(desktop)
    await wrapper.find('[data-testid="profile-desktop"]').trigger('click')
    await flushPromises()
    expect(read()).toBe(desktop)
  })

  // Audit M1 r1 #13: chips come from the groups this profile actually has, so a
  // phone never shows an empty Performance filter, and desktop keeps Extras.
  it('builds the filter chips from the visible groups', async () => {
    const wrapper = await mountPage()
    const labels = () => wrapper.findAll('.kit-segmented__option').map((b) => b.text())
    const desktop = labels()
    expect(desktop).toContain('Extras')
    expect(desktop).toContain('Performance')

    await wrapper.find('[data-testid="profile-phone"]').trigger('click')
    await flushPromises()
    const phone = labels()
    // benchmark is a phone EXTRA, so Performance is gone but Extras stays
    expect(phone).not.toContain('Performance')
    expect(phone).toContain('Extras')
    expect(phone).toContain('Display')
  })

  it('resets a filter that the new profile does not have', async () => {
    const wrapper = await mountPage()
    // Performance exists on desktop (benchmark is a flow test there)…
    const perf = wrapper.findAll('.kit-segmented__option').find((b) => b.text() === 'Performance')!
    await perf.trigger('click')
    await flushPromises()
    expect(wrapper.find('#all-tests').exists()).toBe(true)

    // …but not on a phone, where benchmark is an extra: the chip must go and the
    // grid must fall back to the whole phone flow instead of filtering to nothing.
    await wrapper.find('[data-testid="profile-phone"]').trigger('click')
    await flushPromises()
    const after = wrapper.findAll('.kit-segmented__option').map((b) => b.text())
    expect(after).not.toContain('Performance')
    expect(after[0]).toBe('All')
    expect(wrapper.find('#all-tests').exists()).toBe(true)
  })
})
