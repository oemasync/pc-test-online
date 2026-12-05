import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'

// This file mounts the real component and drives a fake worker through a whole
// run. On a 1-core CI box a single test can exceed the 5s default, so give the
// file room; the assertions are unchanged.
vi.setConfig({ testTimeout: 30_000 })
import { mountWithPlugins } from '@/test-utils/mount'
import { getResult, reset } from '@/core/results'
import BenchmarkTest from '../BenchmarkTest.vue'
import type { BenchmarkResultData } from '../worker'
import { pushHistory, HISTORY_KEY, type BenchHistoryEntry } from '../logic'

class FakeWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null
  onerror: ((ev: ErrorEvent) => void) | null = null
  postMessage = vi.fn()
  terminate = vi.fn()
  constructor() {
    instances.push(this)
  }
}

const instances: FakeWorker[] = []

function resultFixture(over: Partial<BenchmarkResultData> = {}): BenchmarkResultData {
  return {
    runs: 2,
    singleThreadMedianMs: 120,
    singleThreadScore: 412_000,
    multiThreadThroughput: 18_200_000,
    scalingEfficiency: 0.82,
    workers: 8,
    memoryBandwidthMiBps: 18_636,
    memoryChecksum: 16_777_222,
    memoryVerified: true,
    gpuFillRateMPixelsPerSec: 3_100,
    allChecksumsVerified: true,
    singleChecksums: { intHash: 610629728, primeSieve: 454396537, matrix: 66903.63766940826 },
    phaseSpread: { cpuSingle: 1.2, cpuMulti: 2.4, memory: 1.8, gpu: 3.1 },
    phaseMs: { cpuSingle: 400, cpuMulti: 500, memory: 300, gpu: 200 },
    ...over,
  }
}

beforeEach(() => {
  instances.length = 0
  reset()
  localStorage.clear()
  // @ts-expect-error test override
  globalThis.Worker = FakeWorker
})

afterEach(() => {
  // @ts-expect-error cleanup
  delete globalThis.Worker
})

async function runToCompletion(
  wrapper: ReturnType<typeof mountWithPlugins>,
  data: BenchmarkResultData = resultFixture(),
) {
  await wrapper.find('[data-testid="run-button"]').trigger('click')
  await wrapper.vm.$nextTick()
  const w = instances[0]!
  w.onmessage?.({ data: { type: 'result', data } } as MessageEvent)
  w.onmessage?.({ data: { type: 'done' } } as MessageEvent)
  await wrapper.vm.$nextTick()
  // The gauge cluster is async (F1), so its chunk resolves in a microtask.
  await flushPromises()
  await wrapper.vm.$nextTick()
}

describe('BenchmarkTest', () => {
  it('terminates worker on unmount', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await wrapper.find('[data-testid="run-button"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(instances.length).toBe(1)
    wrapper.unmount()
    expect(instances[0]!.terminate).toHaveBeenCalled()
  })

  it('terminates worker on abort', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await wrapper.find('[data-testid="run-button"]').trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.find('[data-testid="abort-button"]').trigger('click')
    expect(instances[0]!.terminate).toHaveBeenCalled()
  })

  it('posts the quick config with the documented run count', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await wrapper.find('[data-testid="run-button"]').trigger('click')
    const posted = instances[0]!.postMessage.mock.calls[0]![0] as {
      type: string
      config: { mode: string; runs: number; targetMs: number }
    }
    expect(posted.type).toBe('run')
    expect(posted.config.mode).toBe('quick')
    expect(posted.config.runs).toBeGreaterThan(0)
    expect(posted.config.targetMs).toBeGreaterThan(0)
  })

  it('shows the mode segmented control with three modes before a run', () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    // one segmented control (rendered once; the toolbar re-uses the same state)
    const groups = wrapper.findAll('[role="radiogroup"]')
    expect(groups.length).toBeGreaterThanOrEqual(1)
    expect(groups[0]!.findAll('[role="radio"]')).toHaveLength(3)
  })

  it('renders four gauges and a phase list while running', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await wrapper.find('[data-testid="run-button"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="bench-gauges"]').findAll('.bench__gauge')).toHaveLength(4)
    expect(wrapper.findAll('.bench__phase')).toHaveLength(4)
    expect(wrapper.find('[data-testid="abort-button"]').exists()).toBe(true)
  })

  it('reports metrics and a suggestion after a completed run', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(wrapper)
    const r = getResult('benchmark')
    const keys = (r?.metrics ?? []).map((m) => m.key)
    expect(keys).toEqual([
      'overallScore',
      'tier',
      'cpuSingle',
      'cpuMulti',
      'memoryBandwidth',
      'gpuFill',
      'variation',
      'mode',
    ])
    const overall = r!.metrics!.find((m) => m.key === 'overallScore')!
    expect(typeof overall.value === 'number' ? overall.value : 0).toBeGreaterThan(0)
    expect(r!.suggestion?.verdict).toBe('pass')
  })

  it('never sends a unit with a null metric value', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(wrapper, resultFixture({ gpuFillRateMPixelsPerSec: null }))
    const metrics = getResult('benchmark')!.metrics!
    for (const m of metrics) {
      if (m.value === null) expect(m.unit).toBeUndefined()
    }
    const gpu = metrics.find((m) => m.key === 'gpuFill')!
    expect(gpu.value).toBeNull()
    expect(gpu.unit).toBeUndefined()
  })

  it('labels the overall score with a tier', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(wrapper)
    const text = wrapper.text()
    expect(/Entry|Mainstream|Performance|Enthusiast/.test(text)).toBe(true)
  })

  it('suggests pass with "Benchmark completed" for a stable run', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(wrapper)
    const s = getResult('benchmark')?.suggestion
    expect(s?.reasonKey).toBe('tests.benchmark.suggestionPass')
  })

  it('offers no verdict when the run is unstable', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(
      wrapper,
      resultFixture({ phaseSpread: { cpuSingle: 22, cpuMulti: 3, memory: 2, gpu: 1 } }),
    )
    // An unstable run is not evidence either way, so the dock offers no Accept
    // button; the variance is still reported as a metric.
    expect(getResult('benchmark')?.suggestion).toBeUndefined()
    const stability = getResult('benchmark')!.metrics!.find((m) => m.key === 'variation')
    expect(stability?.value).toContain('%')
  })

  it('suggests a fail when a checksum mismatches', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(wrapper, resultFixture({ allChecksumsVerified: false }))
    const s = getResult('benchmark')?.suggestion
    expect(s?.verdict).toBe('fail')
    expect(wrapper.text()).toMatch(/checksum/i)
  })

  it('shows "Not available" for the GPU when WebGL2 is missing and scores the rest', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(wrapper, resultFixture({ gpuFillRateMPixelsPerSec: null }))
    const text = wrapper.text()
    expect(text).toMatch(/Not available/i)
    const r = getResult('benchmark')
    const gpu = r!.metrics!.find((m) => m.key === 'gpuFill')!
    expect(gpu.value).toBeNull()
    const overall = r!.metrics!.find((m) => m.key === 'overallScore')!
    expect(typeof overall.value === 'number' ? overall.value : 0).toBeGreaterThan(0)
    expect(text).toMatch(/CPU and memory only/i)
  })

  it('stores the run in history and renders the table', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(wrapper)
    const raw = localStorage.getItem('pc-test-online:bench-history')
    expect(raw).toBeTruthy()
    expect(JSON.parse(raw!)).toHaveLength(1)
    expect(wrapper.findAll('.bench__table tbody tr')).toHaveLength(1)
  })

  it('caps history at five entries', async () => {
    // The cap lives in pushHistory; the component test proves it is applied to
    // the stored list and to the rendered table.
    const entry = (at: number): BenchHistoryEntry => ({
      at,
      mode: 'quick',
      overall: 40,
      cpuSingle: 40,
      cpuMulti: 40,
      memory: 40,
      gpu: 40,
      stability: 2,
    })
    let stored: BenchHistoryEntry[] = []
    for (let i = 0; i < 7; i += 1) {
      stored = pushHistory(stored, entry(1_000 + i))
    }
    expect(stored).toHaveLength(5)
    // The newest run is kept and the oldest dropped.
    expect(stored[0]!.at).toBe(1_006)
    expect(stored[4]!.at).toBe(1_002)

    // Seed five, run once more: the table still shows five rows, newest first.
    localStorage.setItem(HISTORY_KEY, JSON.stringify(stored))
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(wrapper, resultFixture({ singleThreadScore: 400_000 }))
    const rows = wrapper.findAll('.bench__table tbody tr')
    expect(rows).toHaveLength(5)
    const raw = localStorage.getItem(HISTORY_KEY)
    expect(JSON.parse(raw!)).toHaveLength(5)
  })

  // Two complete runs through the fake worker.
  it('shows a per-sub-score delta against the previous run', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(wrapper)
    await runToCompletion(wrapper, resultFixture({ singleThreadScore: 500_000 }))
    await wrapper.vm.$nextTick()
    // Nothing is compared until a previous run is picked: comparing the newest
    // run with itself would render a panel of zeros.
    expect(wrapper.find('.bench__compare').exists()).toBe(false)
    const buttons = wrapper.findAll('.bench__table tbody tr .kit-button')
    expect(buttons.length).toBeGreaterThan(0)
    await buttons[0]!.trigger('click')
    await wrapper.vm.$nextTick()
    const compare = wrapper.findAll('.bench__compare-item')
    expect(compare.length).toBeGreaterThanOrEqual(4)
    expect(wrapper.find('.bench__compare').exists()).toBe(true)
  }, 60_000)

  it('never suggests anything for an aborted run', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await wrapper.find('[data-testid="run-button"]').trigger('click')
    await wrapper.vm.$nextTick()
    await wrapper.find('[data-testid="abort-button"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(getResult('benchmark')?.suggestion).toBeUndefined()
  })

  it('surfaces a worker error without nonsense values', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await wrapper.find('[data-testid="run-button"]').trigger('click')
    await wrapper.vm.$nextTick()
    instances[0]!.onerror?.({ message: 'boom' } as ErrorEvent)
    await wrapper.vm.$nextTick()
    const text = wrapper.text()
    expect(text).toMatch(/could not run/i)
    expect(text).not.toMatch(/NaN|undefined|-Infinity/)
  })
})
describe('BenchmarkTest round 2 (single value per phase, tones)', () => {
  // B1: the ring foot, the phase list, the Readings panel and the result card
  // must all print the SAME string for a phase.
  it('shows one identical value per phase across ring, list, readings and card', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(wrapper)
    const text = wrapper.text()

    // Readings panel (metrics prop) and result card both render "value unit".
    for (const expected of ['412,000 MOps/s', '18.2 GB/s', '3.1 Gpx/s']) {
      expect(text).toContain(expected)
    }
    // The phase list must not use the old k-suffix formatting.
    expect(text).not.toContain('0.4k')
    expect(text).not.toContain('17.8k')

    // Each phase's foot, list row and metric agree character for character.
    const foot = wrapper.findAll('.bench__gauge-value').map((n) => n.text().trim())
    const list = wrapper
      .findAll('.bench__phase--done .bench__phase-score')
      .map((n) => n.text().trim())
    expect(foot).toEqual(list)
  })

  it('never shows a unit with no number, or a number with no unit', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(wrapper)
    for (const n of wrapper.findAll('.bench__gauge-value')) {
      const t = n.text().trim()
      expect(t).toMatch(/^\d[\d,.]* (MOps\/s|GB\/s|Gpx\/s)$/)
    }
  })

  // B2: a phase that has finished shows its score in the ring immediately.
  it('fills a ring as soon as its phase reports done, before the run ends', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await wrapper.find('[data-testid="run-button"]').trigger('click')
    await wrapper.vm.$nextTick()
    const w = instances[0]!
    w.onmessage?.({ data: { type: 'phase', phase: 'cpuSingle', index: 0 } } as MessageEvent)
    w.onmessage?.({
      data: { type: 'phase-done', phase: 'cpuSingle', value: 412_000 },
    } as MessageEvent)
    // The worker then starts the next phase, which is what flips cpuSingle to done.
    w.onmessage?.({ data: { type: 'phase', phase: 'cpuMulti', index: 1 } } as MessageEvent)
    await wrapper.vm.$nextTick()

    const rings = wrapper.findAll('.bench__gauge-ring-text').map((n) => n.text().trim())
    expect(rings[0]).not.toBe('—')
    // Still waiting: a dash, not a 0.
    expect(rings[1]).toBe('—')
    // The running badge sits in the foot, clear of the arc.
    expect(wrapper.find('.bench__gauge-ring .bench__gauge-live').exists()).toBe(false)
    expect(wrapper.find('.bench__gauge-foot .bench__gauge-live').exists()).toBe(true)
  })

  // B3: colour follows the tier thresholds, so a good score is never red.
  it('colours a good score success/accent, never danger', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(wrapper)
    const tones = wrapper.findAll('.bench__gauge-kit').map((n) => n.classes())
    for (const cls of tones) {
      expect(cls).not.toContain('bench__gauge-kit--danger')
    }
    // The overall ring is not danger either at this fixture's score.
    const overall = wrapper.find('.bench__overall .kit-gauge')
    expect(overall.classes().join(' ')).not.toMatch(/danger/)
  })
})

describe('BenchmarkTest round 2 (copy, spacing, trend)', () => {
  // B5: every duration string follows the selected mode, and the header
  // subtitle is mode-neutral.
  it('derives every duration string from the selected mode', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    const hint = () => wrapper.find('.bench__control-hint').text()
    expect(hint()).toContain('15 s')
    expect(hint()).toContain('2 passes')

    await wrapper.findAll('[role="radio"]')[1]!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(hint()).toContain('45 s')
    expect(hint()).toContain('3 passes')

    // Instructions use the same number, not a hard-coded "15 seconds".
    expect(wrapper.text()).toContain('about 45 seconds')
    // The header subtitle is mode-neutral: no "about a minute".
    expect(wrapper.text()).not.toMatch(/about a minute/i)
  })

  // B6: number and unit are separated, and the legend distinguishes the two
  // reference markers by shape as well as tone.
  it('separates number from unit and gives the markers distinct shapes', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(wrapper)
    const card = wrapper.findAll('.bench__sub-value').map((n) => n.text().trim())
    for (const t of card) expect(t).toMatch(/^\d[\d,.]* (MOps\/s|GB\/s|Gpx\/s)$/)

    const laptop = wrapper.findAll('.bench__ref-marker--laptop')
    const desktop = wrapper.findAll('.bench__ref-marker--desktop')
    expect(laptop.length).toBeGreaterThan(0)
    expect(desktop.length).toBeGreaterThan(0)
    // The legend swatches carry the same two modifier classes as the markers.
    expect(wrapper.findAll('.bench__ref-swatch--laptop').length).toBeGreaterThan(0)
    expect(wrapper.findAll('.bench__ref-swatch--desktop').length).toBeGreaterThan(0)
  })

  // B7: one run has nothing to compare against, so the trend cell says so.
  it('shows a dash in the change column until there are two runs', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(wrapper)
    expect(wrapper.findAll('.bench__table tbody tr').length).toBe(1)
    expect(wrapper.find('.bench__change').text().trim()).toBe('—')
    // One run is still a trend of one point, drawn once above the table.
    expect(wrapper.findAll('.bench__trend .kit-sparkline').length).toBe(1)
  })
})

describe('BenchmarkTest overall card (B4)', () => {
  // The GPU-unavailable note used to be drawn inside the ring and clipped by
  // the arc. It must be a sibling of the ring, never a child of the gauge.
  it('keeps the GPU note outside the overall ring', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(wrapper)

    const note = wrapper.find('.bench__overall-caption')
    expect(note.exists()).toBe(true)
    // Not inside the gauge/ring subtree.
    expect(note!.find('.bench__gauge-ring').exists()).toBe(false)
    expect(note!.find('svg').exists()).toBe(false)
    // It is a direct child of the overall card, after the ring.
    const card = wrapper.find('.bench__overall')
    expect(card.element.contains(note!.element)).toBe(true)
    const kids = [...card.element.children]
    const noteIdx = kids.indexOf(note!.element)
    const ringIdx = kids.findIndex((k) => k.querySelector('.bench__gauge-ring, svg'))
    expect(noteIdx).toBeGreaterThan(ringIdx)
  })
})

describe('BenchmarkTest round 3 (trend, change, variation, tones)', () => {
  // C1: one sparkline above the table, a labelled Change column, and a
  // compare button whose aria-label names its run.
  it('draws the trend once and labels the change column', async () => {
    const now = Date.now()
    const mk = (at: number, overall: number) => ({
      at,
      mode: 'quick' as const,
      overall,
      cpuSingle: overall - 4,
      cpuMulti: overall + 3,
      memory: overall - 2,
      gpu: overall + 1,
      stability: 2.4,
    })
    localStorage.setItem(
      'pc-test-online:bench-history',
      JSON.stringify([mk(now - 7_200_000, 27), mk(now - 3_600_000, 34)]),
    )
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(wrapper)
    expect(wrapper.findAll('.bench__table tbody tr').length).toBeGreaterThan(1)

    // Exactly one sparkline, and it is outside the table.
    const sparks = wrapper.findAll('.kit-sparkline')
    expect(sparks.length).toBe(1)
    expect(wrapper.find('.bench__trend').exists()).toBe(true)
    expect(wrapper.find('.bench__trend .kit-sparkline').exists()).toBe(true)
    expect(wrapper.find('.bench__table .kit-sparkline').exists()).toBe(false)
    expect(wrapper.find('.bench__trend-title').text()).toMatch(/last \d+ runs/i)

    // A Change header, and one delta cell per row.
    const headers = wrapper.findAll('.bench__table thead th').map((h) => h.text().trim())
    expect(headers).toContain('Change')
    expect(headers).not.toContain('Trend')
    expect(wrapper.findAll('.bench__table tbody .bench__change')).toHaveLength(
      wrapper.findAll('.bench__table tbody tr').length,
    )

    // The oldest row has no previous run: dash, not a number.
    const rows = wrapper.findAll('.bench__table tbody tr')
    expect(rows[rows.length - 1]!.find('.bench__change').text().trim()).toBe('—')

    // Compare is a real button in its own labelled column, naming its run,
    // and the oldest row shows a dash instead.
    const headers2 = wrapper.findAll('.bench__table thead th').map((h) => h.text().trim())
    expect(headers2).toContain('Compare')
    const rows2 = wrapper.findAll('.bench__table tbody tr')
    const btn = rows2[1]!.find('button')
    expect(btn.exists()).toBe(true)
    expect(btn.attributes('aria-label')).toMatch(/compare the .* run with the previous run/i)
    expect(rows2[rows2.length - 1]!.find('button').exists()).toBe(false)
    expect(rows2[rows2.length - 1]!.find('.bench__compare-cell').text().trim()).toBe('—')
  })

  // L1: an out-of-order stored history renders newest first, and each delta
  // is against the chronologically previous run.
  it('orders rows newest first and deltas against the previous run', async () => {
    const at = (min: number) => 1_700_000_000_000 - min * 60_000
    const mk = (min: number, overall: number) => ({
      at: at(min),
      mode: 'quick' as const,
      overall,
      cpuSingle: overall - 4,
      cpuMulti: overall + 3,
      memory: overall - 2,
      gpu: overall + 1,
      stability: 2.4,
    })
    // Deliberately shuffled: 40, 10, 30, 20 minutes ago.
    localStorage.setItem(
      'pc-test-online:bench-history',
      JSON.stringify([mk(40, 40), mk(10, 10), mk(30, 30), mk(20, 20)]),
    )
    // Mount only: the table renders from stored history, so no run is needed
    // and the assertions are about the stored order alone.
    const wrapper = mountWithPlugins(BenchmarkTest)
    await wrapper.vm.$nextTick()
    // The trend sparkline is async (F1).
    await flushPromises()

    const rows = wrapper.findAll('.bench__table tbody tr')
    expect(rows).toHaveLength(4)
    const scores = rows.map((r) => r.find('.bench__score').text().trim())
    // Newest (10 min ago, score 10) first, oldest (40 min ago) last.
    expect(scores[0]).toBe('10')
    expect(scores[3]).toBe('40')

    const changes = rows.map((r) => r.find('.bench__change').text().trim())
    // 10 vs 20, 20 vs 30, 30 vs 40 -> −10.0 each; oldest has no predecessor.
    expect(changes[0]).toBe('−10.0')
    expect(changes[1]).toBe('−10.0')
    expect(changes[2]).toBe('−10.0')
    expect(changes[3]).toBe('—')

    // One trend chart, above the table.
    expect(wrapper.findAll('.bench__trend .kit-sparkline')).toHaveLength(1)
  })

  // C2: the reading is renamed, and the callout appears only above 25%.
  it('renames the variation reading and warns above 25%', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(wrapper)
    const labels = wrapper.findAll('.tl__reading').map((r) => r.text())
    expect(labels.some((t) => /run-to-run variation/i.test(t))).toBe(true)
    expect(labels.some((t) => /stability/i.test(t))).toBe(false)
    // The stubbed run is stable, so no callout.
    expect(wrapper.findAll('.kit-callout').length).toBe(0)
  })

  it('shows the variation callout when passes disagree by more than 25%', async () => {
    // 40% spread on the single-thread phase is well above the 25% threshold.
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(
      wrapper,
      resultFixture({ phaseSpread: { cpuSingle: 40, cpuMulti: 4, memory: 3, gpu: 2 } }),
    )
    const callouts = wrapper.findAll('.kit-callout')
    expect(callouts.some((c) => /varied a lot/i.test(c.text()))).toBe(true)
  })

  it('keeps the callout away at or below 25%', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(
      wrapper,
      resultFixture({ phaseSpread: { cpuSingle: 25, cpuMulti: 4, memory: 3, gpu: 2 } }),
    )
    expect(wrapper.findAll('.bench__callout').length).toBe(0)
  })

  // C3: Mode is normal text; Tier matches the badge tone.
  it('leaves Mode untold and gives Tier the badge tone', async () => {
    const wrapper = mountWithPlugins(BenchmarkTest)
    await runToCompletion(wrapper)

    const reading = (re: RegExp) =>
      wrapper.findAll('.tl__reading').find((r) => re.test(r.find('.tl__reading-label').text()))!

    // Mode: no tone at all -> the default text colour.
    const modeVal = reading(/mode/i).find('.tl__reading-value')
    expect(modeVal.attributes('style') ?? '').toContain('var(--color-text)')

    // Tier: the same tone the badge uses.
    const badge = wrapper.find('.bench__overall .kit-badge')
    const badgeTone = badge
      .classes()
      .map((c) => c.replace('kit-badge--', ''))
      .find((c) => ['success', 'warning', 'danger'].includes(c))
    const tierVal = reading(/tier/i).find('.tl__reading-value')
    if (badgeTone) {
      expect(tierVal.attributes('style') ?? '').toContain(`var(--color-${badgeTone})`)
    } else {
      expect(tierVal.attributes('style') ?? '').toContain('var(--color-text)')
    }
  })
})

describe('BenchmarkTest worker failures (item 3)', () => {
  // A throwing Worker constructor (CSP, no module workers) must not leave the
  // page stuck in the running state with no worker and no clock.
  it('recovers when the Worker constructor throws', async () => {
    // @ts-expect-error test override
    globalThis.Worker = class {
      constructor() {
        throw new Error('Worker blocked by CSP')
      }
    }
    const wrapper = mountWithPlugins(BenchmarkTest)
    await wrapper.find('[data-testid="run-button"]').trigger('click')
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('Worker blocked by CSP')
    // Not stuck: the run control is available again.
    expect(wrapper.find('[data-testid="run-button"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="run-button"]').attributes('disabled')).toBeUndefined()
  })
})
