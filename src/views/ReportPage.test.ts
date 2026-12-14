import { resolve } from 'node:path'
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { i18n } from '@/i18n'
import { fail, pass, reset, setMetrics, start } from '@/core/results'
import { clearHistory } from '@/core/history'
import { useDeviceProfile } from '@/ui/shell/useDeviceProfile'
import ReportPage from './ReportPage.vue'

const t = (k: string, named?: Record<string, unknown>) =>
  named ? i18n.global.t(k, named) : i18n.global.t(k)

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: { template: '<div />' } },
    { path: '/report', component: ReportPage },
  ],
})

function mountPage() {
  return mount(ReportPage, { attachTo: document.body, global: { plugins: [i18n, router] } })
}

/**
 * The report is built asynchronously (dynamic import) after mount. The wait is on
 * the report itself — the score section only renders once `currentReport` exists —
 * so a missing card is a real failure instead of a wait that timed out.
 */
async function mountLoaded() {
  const wrapper = mountPage()
  for (let i = 0; i < 60 && !wrapper.find('.report-page__score').exists(); i++) {
    await flushPromises()
    await new Promise((r) => setTimeout(r, 10))
  }
  expect(wrapper.find('.report-page__score').exists()).toBe(true)
  return wrapper
}

describe('ReportPage', () => {
  beforeEach(async () => {
    reset()
    clearHistory()
    sessionStorage.clear()
    await router.push('/report')
    await router.isReady()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    // attachTo: document.body leaves nodes behind otherwise
    document.body.innerHTML = ''
  })

  it('shows the failure note even when the result has no metrics', async () => {
    // U4: gamepad is an optional extra and never reaches the report, so the
    // no-metrics note is exercised on a flow module.
    fail('keyboard', undefined, 'No controller detected — the Xbox pad never showed up.')
    const wrapper = await mountLoaded()

    const note = wrapper.get('.worker__note .kit-callout')
    expect(note.text()).toContain('No controller detected')

    // the card has no metric band at all, but the note still renders
    const card = wrapper.get('.worker')
    expect(card.find('.readings').exists()).toBe(false)
    expect(card.find('.worker__note').exists()).toBe(true)
  })

  it('shows both the metrics and the failure note when both exist', async () => {
    fail('keyboard', undefined, 'Two keys never registered.')
    setMetrics('keyboard', [
      { key: 'keys', labelKey: 'keyboard.metrics.keys', value: 2, unit: '', tone: 'danger' },
    ])
    const wrapper = await mountLoaded()

    const card = wrapper.get('.worker')
    expect(card.find('.readings').exists()).toBe(true)
    expect(card.find('.worker__note .kit-callout').text()).toContain('Two keys never registered')
  })

  it('renders no note block for a clean pass', async () => {
    pass('display')
    const wrapper = await mountLoaded()

    expect(wrapper.find('.worker__note').exists()).toBe(false)
  })

  /* ---------- R1: one real empty state ---------- */
  it('R1: shows a full empty state with heading, copy and a primary CTA when nothing ran', async () => {
    const wrapper = await mountLoaded()

    const empty = wrapper.get('.report-page__empty')
    expect(empty.get('.kit-empty__title').text()).toBe('No results yet')
    expect(empty.find('.kit-empty__body').text()).toBe('Run a check to build your health report.')
    const cta = empty.get('.kit-empty__actions a')
    expect(cta.text()).toBe('Start full check')
    expect(cta.attributes('href')).toBe('/')
  })

  it('R1: the empty state is the only empty message (no bare sentence, no bordered pill)', async () => {
    const wrapper = await mountLoaded()
    expect(wrapper.find('.report-page__empty.surface').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('No tests run yet.')
  })

  /* ---------- R4: no duplicate "Not run yet" card ---------- */
  it('R4: the duplicate "Not run yet" card is gone', async () => {
    const wrapper = await mountLoaded()
    expect(wrapper.find('.worker--pending').exists()).toBe(false)
    expect(wrapper.findAll('.worker').length).toBe(0)
  })

  /* ---------- R2: "—" until a result exists ---------- */
  it('R2: the health ring shows an em dash, not 0, with no results', async () => {
    const wrapper = await mountLoaded()
    // the em dash is the ring's; the sentence alone carries the state beside it
    expect(wrapper.find('.score-hero__nodata-value').exists()).toBe(false)
    expect(wrapper.get('.score-hero__nodata').text()).toBe('Run at least one test to get a score')
    expect(wrapper.find('.score-hero__grade').exists()).toBe(false)
    // the ring itself: an empty track and an em dash, never "0"
    const ring = wrapper.get('.score-hero__gauge')
    expect(ring.get('.score-hero__gauge-value').text()).toBe('—')
    expect(ring.find('circle').exists()).toBe(true)
    // labelled graphic, not meter: a meter would require aria-valuenow (axe);
    // GitRoll S?: native <img> is impossible for an inline SVG ring, so the
    // svg carries aria-label directly (implicit graphics-document semantics).
    expect(ring.get('svg').attributes('aria-label')).toBeTruthy()
    expect(ring.get('svg').attributes('aria-label')).toBe(t('score.noScore'))
  })

  /* ---------- P1: the unscored ring actually renders ---------- */
  it('P1: the no-results ring draws a full-size track circle', async () => {
    const wrapper = await mountLoaded()
    const ring = wrapper.get('.score-hero__gauge')
    const svg = ring.get('svg')
    expect(svg.attributes('width')).toBe('200')
    expect(svg.attributes('height')).toBe('200')
    const circle = svg.get('circle')
    expect(circle.attributes('cx')).toBe('100')
    expect(circle.attributes('cy')).toBe('100')
    expect(circle.attributes('r')).toBe('91')
    // centred inside the ring, not orphaned at the card's edge
    expect(ring.get('.score-hero__gauge-value').text()).toBe('—')
    expect(ring.get('.score-hero__gauge-label').text()).toBe('Health score')
  })

  /* ---------- D1: one primary CTA, in the empty state ---------- */
  it('D1: only the empty state carries a "Start full check" CTA', async () => {
    const wrapper = await mountLoaded()
    const ctas = wrapper
      .findAll('.kit-button--primary')
      .filter((b) => b.text().includes('Start full check'))
    expect(ctas.length).toBe(1)
    expect(wrapper.find('.score-hero__nodata .kit-button').exists()).toBe(false)
    expect(wrapper.find('.report-page__empty .kit-button--primary').exists()).toBe(true)
  })

  it('R2: a concluded result draws a real ring', async () => {
    pass('keyboard')
    const wrapper = await mountLoaded()
    expect(wrapper.find('.score-hero__gauge').exists()).toBe(false)
    expect(wrapper.get('.kit-gauge__value').text()).toBe('100')
  })

  it('R2: a concluded result replaces the dash with a grade', async () => {
    pass('keyboard')
    const wrapper = await mountLoaded()
    expect(wrapper.find('.score-hero__nodata').exists()).toBe(false)
    expect(wrapper.get('.score-hero__grade').text()).toBe('A')
  })

  /* ---------- R3: disabled exports + grouped secondary actions ---------- */
  it('R3: the 390px header keeps full labels (no ellipsis clipping)', async () => {
    const { readFileSync } = await import('node:fs')
    const source = readFileSync(resolve(process.cwd(), 'src/views/ReportPage.vue'), 'utf8')
    const block = /@media \(max-width: 639px\) \{([\s\S]*?)\n\}/.exec(source)
    expect(block).not.toBeNull()
    // the old rule squeezed the buttons until the label ellipsised
    expect(block![1]).not.toMatch(/text-overflow:\s*ellipsis/)
    expect(block![1]).toMatch(/min-width:\s*max-content/)
  })

  it('R3: download and share are disabled while there is nothing to report', async () => {
    const wrapper = await mountLoaded()
    expect(wrapper.get('[data-testid="report-download"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="report-share"]').attributes('disabled')).toBeDefined()
  })

  it('R3: download and share enable once a result exists', async () => {
    pass('keyboard')
    const wrapper = await mountLoaded()
    expect(wrapper.get('[data-testid="report-download"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="report-share"]').attributes('disabled')).toBeUndefined()
  })

  it('R3: the secondary actions live behind one More menu, closed by default', async () => {
    pass('keyboard')
    const wrapper = await mountLoaded()
    const more = wrapper.get('[data-testid="report-more"]')
    expect(more.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('[role="menu"]').exists()).toBe(false)
    // exactly three header actions: download, share, more
    expect(wrapper.findAll('.report-page__actions > *').length).toBe(3)

    await more.trigger('click')
    expect(more.attributes('aria-expanded')).toBe('true')
    const items = wrapper.findAll('[role="menuitem"]')
    expect(items.map((i) => i.text())).toEqual([
      'Export JSON',
      'Print',
      'Save to history',
      'Start over',
    ])
    expect(wrapper.get('[data-testid="report-export"]').attributes('disabled')).toBeUndefined()
  })

  it('R3: the export action is disabled inside the menu with no results', async () => {
    const wrapper = await mountLoaded()
    await wrapper.get('[data-testid="report-more"]').trigger('click')
    expect(wrapper.get('[data-testid="report-export"]').attributes('disabled')).toBeDefined()
  })

  it('R3: Escape closes the menu and returns focus to the More button', async () => {
    pass('keyboard')
    const wrapper = await mountLoaded()
    // focus() only sticks for a node that is in the document (attachTo above)
    const trigger = wrapper.get('[data-testid="report-more"]').element as HTMLElement
    trigger.focus()
    await wrapper.get('[data-testid="report-more"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="menu"]').exists()).toBe(true)
    // real keydown dispatch: the handler lives on the menu node, and trigger()
    // does not bubble the event up to it in a detached tree

    wrapper
      .get('[role="menu"]')
      .element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flushPromises()
    expect(wrapper.find('[role="menu"]').exists()).toBe(false)
    // focus restore targets the same DOM node the button rendered
    expect(document.activeElement).toBe(wrapper.get('[data-testid="report-more"]').element)
  })

  it('R3: a menu item runs its action and closes the menu', async () => {
    pass('keyboard')
    const wrapper = await mountLoaded()
    await wrapper.get('[data-testid="report-more"]').trigger('click')
    const print = vi.fn()
    vi.stubGlobal('print', print)
    await wrapper.findAll('[role="menuitem"]').at(1)!.trigger('click')
    expect(print).toHaveBeenCalled()
    expect(wrapper.find('[role="menu"]').exists()).toBe(false)
    vi.unstubAllGlobals()
  })

  /* ---------- R5: clear history only with history ---------- */
  it('R5: Clear history is hidden with no history entries', async () => {
    const wrapper = await mountLoaded()
    expect(wrapper.text()).not.toContain('Clear history')
    // No entries: the section is absent rather than an empty box.
    expect(wrapper.find('.report-page__history').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('No saved sessions')
  })

  it('R5: Clear history appears once an entry is saved', async () => {
    pass('keyboard')
    const wrapper = await mountLoaded()
    await wrapper.get('[data-testid="report-more"]').trigger('click')
    await wrapper.findAll('[role="menuitem"]').at(2)!.trigger('click')
    await flushPromises()
    await new Promise((r) => setTimeout(r, 20))
    await flushPromises()
    expect(wrapper.text()).toContain('Clear history')
  })

  /* ---------- V1: details rendered ---------- */
  it('V1: renders each result details as a labelled key/value list', async () => {
    pass('keyboard', { keysTested: 12, totalKeys: 104, coveragePct: 11.5, chatterSuspect: false })
    const wrapper = await mountLoaded()

    const card = wrapper.get('.worker')
    const details = card.get('.worker__body--details')
    expect(details.get('.worker__details-title').text()).toBe('Details')
    const rows = details.findAll('.readings__row')
    expect(rows.map((r) => r.find('dt').text())).toEqual([
      'Keys Tested',
      'Total Keys',
      'Coverage Pct',
      'Chatter Suspect',
    ])
    expect(rows[0]!.find('dd').text()).toBe('12')
    expect(rows[2]!.find('dd').text()).toBe('11.5')
    expect(rows[3]!.find('dd').text()).toBe('No')
  })

  it('V1: skips empty strings and caps the list at eight rows', async () => {
    const details: Record<string, string | number> = { blank: '', keep: 'yes' }
    for (let i = 0; i < 12; i++) details[`key${i}`] = i
    // U4: system is an extra now, so the report (flow only) needs a flow module
    pass('keyboard', details)
    const wrapper = await mountLoaded()

    const rows = wrapper.get('.worker').get('.worker__body--details').findAll('.readings__row')
    expect(rows.length).toBe(8)
    expect(rows.map((r) => r.find('dt').text())).not.toContain('Blank')
  })

  it('V1: no details block when the result carries none', async () => {
    pass('display')
    const wrapper = await mountLoaded()
    expect(wrapper.find('.worker__body--details').exists()).toBe(false)
  })

  /* ---------- V2: hashchange listener removed on unmount ---------- */
  it('V2: removes the hashchange listener on unmount', async () => {
    const add = vi.spyOn(window, 'addEventListener')
    const remove = vi.spyOn(window, 'removeEventListener')
    const wrapper = await mountLoaded()
    const added = add.mock.calls.filter(([type]) => type === 'hashchange')
    expect(added.length).toBe(1)

    wrapper.unmount()
    const removed = remove.mock.calls.filter(([type]) => type === 'hashchange')
    expect(removed.length).toBe(1)
    expect(removed[0]![1]).toBe(added[0]![1])
  })

  it('V2: a remount does not stack hashchange listeners', async () => {
    const live = new Set<EventListenerOrEventListenerObject>()
    const add = vi.spyOn(window, 'addEventListener').mockImplementation(((
      type: string,
      fn: EventListenerOrEventListenerObject,
    ) => {
      if (type === 'hashchange') live.add(fn)
    }) as typeof window.addEventListener)
    const remove = vi.spyOn(window, 'removeEventListener').mockImplementation(((
      type: string,
      fn: EventListenerOrEventListenerObject,
    ) => {
      if (type === 'hashchange') live.delete(fn)
    }) as typeof window.removeEventListener)

    const first = await mountLoaded()
    first.unmount()
    const second = await mountLoaded()
    expect(live.size).toBe(1)
    second.unmount()
    expect(live.size).toBe(0)
    add.mockRestore()
    remove.mockRestore()
  })

  /* ---------- share mode still works ---------- */
  it('renders a shared report from the hash', async () => {
    start('keyboard')
    pass('keyboard', { keysTested: 3 })
    const { buildReportV2 } = await import('@/core/report')
    const { encodeShare } = await import('@/core/share')
    const payload = await encodeShare(await buildReportV2('desktop'))
    await router.push(`/report#r=${payload}`)
    const wrapper = await mountLoaded()

    expect(wrapper.text()).toContain('You are viewing a shared report')
    expect(wrapper.get('.worker').text()).toContain('Keys Tested')
  })

  // Audit M1 r1 #5: the profile line is a translated sentence, not
  // "{{ translated noun }} check" — that produced "Teléfono check" in Spanish.
})

describe('ReportPage profile label', () => {
  beforeEach(async () => {
    reset()
    clearHistory()
    sessionStorage.clear()
    await router.push('/report')
    await router.isReady()
  })

  it('renders the translated sentence for the report profile', async () => {
    const wrapper = await mountLoaded()
    const label = () => wrapper.find('.report-page__profile').text()
    expect(label()).toBe(t('report.profileLabel', { profile: t('profile.desktop') }))
    // the whole point: not the English word "check" glued to a Spanish noun
    expect(label()).not.toMatch(/Teléfono check|Ordenador check/)
  })

  it('follows the profile when it is switched', async () => {
    const wrapper = await mountLoaded()
    await i18n.global.locale.value
    i18n.global.locale.value = 'es'
    await flushPromises()
    const es = wrapper.find('.report-page__profile').text()
    expect(es).toBe('Prueba de Ordenador')
    i18n.global.locale.value = 'en'
  })
})

// M3: the heading names the device profile the report was built for.
describe('ReportPage title follows the device profile', () => {
  beforeEach(async () => {
    reset()
    clearHistory()
    sessionStorage.clear()
    await router.push('/report')
    await router.isReady()
  })

  afterEach(() => {
    useDeviceProfile().setProfile(null)
    // loadFromHash reads window.location.hash on mount, so a payload set by
    // the shared-link test would leak into the next describe's local report.
    window.location.hash = ''
    i18n.global.locale.value = 'en'
    document.body.innerHTML = ''
  })

  const title = (wrapper: ReturnType<typeof mountPage>) => wrapper.get('.report-page__title').text()

  it('says PC on desktop', async () => {
    const wrapper = await mountLoaded()
    expect(title(wrapper)).toBe('Your PC health report')
  })

  it('says phone on a phone report', async () => {
    useDeviceProfile().setProfile('phone')
    const wrapper = await mountLoaded()
    expect(title(wrapper)).toBe('Your phone health report')
  })

  it('says tablet on a tablet report', async () => {
    useDeviceProfile().setProfile('tablet')
    const wrapper = await mountLoaded()
    expect(title(wrapper)).toBe('Your tablet health report')
  })

  it('says teléfono in Spanish on a phone report', async () => {
    useDeviceProfile().setProfile('phone')
    i18n.global.locale.value = 'es'
    const wrapper = await mountLoaded()
    expect(title(wrapper)).toBe('Informe de salud de tu teléfono')
  })

  it('says tableta in Spanish on a tablet report', async () => {
    useDeviceProfile().setProfile('tablet')
    i18n.global.locale.value = 'es'
    const wrapper = await mountLoaded()
    expect(title(wrapper)).toBe('Informe de salud de tu tableta')
  })

  // M3: a shared link renders in the profile the report carries, not the
  // viewer's — the heading and the exported title both follow it.
  it('a shared phone report keeps the phone title on a desktop viewer', async () => {
    pass('display')
    const { buildReportV2 } = await import('@/core/report')
    const { encodeShare } = await import('@/core/share')
    const report = await buildReportV2('phone')
    expect(report.profile).toBe('phone')
    const payload = await encodeShare(report)
    // loadFromHash reads window.location.hash, which the memory-history
    // router never sets — set it directly, as a real navigation would.
    window.location.hash = `#r=${payload}`
    await router.push('/report')
    const wrapper = await mountLoaded()
    for (let i = 0; i < 60 && !wrapper.text().includes('You are viewing a shared report'); i++) {
      await flushPromises()
      await new Promise((r) => setTimeout(r, 10))
    }
    expect(wrapper.text()).toContain('You are viewing a shared report')
    expect(title(wrapper)).toBe('Your phone health report')
  })
})

// Audit M1 r1 #11: the history row says which check produced the score.
describe('ReportPage history rows carry the profile', () => {
  beforeEach(async () => {
    reset()
    clearHistory()
    sessionStorage.clear()
    await router.push('/report')
    await router.isReady()
  })

  it('shows the profile on a saved row', async () => {
    start('keyboard')
    pass('keyboard')
    const wrapper = await mountLoaded()
    // the save action lives in the report's overflow menu
    await wrapper.find('[data-testid="report-more"]').trigger('click')
    await flushPromises()
    const save = wrapper.findAll('button').find((b) => b.text() === t('report.saveHistory'))!
    await save.trigger('click')
    await flushPromises()
    const row = wrapper.find('.table__row--history')
    expect(row.exists()).toBe(true)
    expect(row.find('.table__profile').text()).toBe(
      t('report.profileLabel', { profile: t('profile.desktop') }),
    )
  })
})
