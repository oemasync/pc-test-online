import { describe, it, expect, vi, afterEach } from 'vitest'
import { mountWithPlugins } from '@/test-utils/mount'
import { getResult } from '@/core/results'
import MouseTest from '../MouseTest.vue'

async function flush(n = 4): Promise<void> {
  for (let i = 0; i < n; i += 1) await Promise.resolve()
}

describe('MouseTest component', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('mounts and unmounts without errors', async () => {
    const wrapper = mountWithPlugins(MouseTest, { attachTo: document.body })
    await flush()
    expect(wrapper.exists()).toBe(true)
    wrapper.unmount()
  })

  it('renders the five button tiles', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    for (let i = 0; i < 5; i += 1) {
      expect(wrapper.find(`[data-testid="mouse-button-${i}"]`).exists()).toBe(true)
    }
    wrapper.unmount()
  })

  it('marks a button tested after pointerdown', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const pad = wrapper.find('[data-testid="mouse-surface"]')
    await pad.trigger('pointerdown', { button: 0, pointerId: 1 })
    await pad.trigger('pointerup', { button: 0, pointerId: 1 })
    await flush()
    expect(wrapper.find('[data-testid="mouse-button-0"]').classes().join(' ')).toContain(
      'is-tested',
    )
    wrapper.unmount()
  })

  it('shows the pressed state while a button is held', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const pad = wrapper.find('[data-testid="mouse-surface"]')
    await pad.trigger('pointerdown', { button: 2, pointerId: 1 })
    expect(wrapper.find('[data-testid="mouse-button-2"]').classes().join(' ')).toContain(
      'is-pressed',
    )
    wrapper.unmount()
  })

  it('wheel events mark directions tested', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const wheel = wrapper.find('[data-testid="wheel-surface"]')
    await wheel.trigger('wheel', { deltaY: -100, deltaX: 0, deltaMode: 0 })
    await flush()
    expect(wrapper.find('[data-testid="wheel-up"]').classes().join(' ')).toContain('is-tested')
    wrapper.unmount()
  })

  it('emits the metrics a technician reads', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const pad = wrapper.find('[data-testid="mouse-surface"]')
    await pad.trigger('pointerdown', { button: 0, pointerId: 1 })
    await pad.trigger('pointerup', { button: 0, pointerId: 1 })
    await flush()
    // a mouse reports three buttons until a side button actually fires
    expect(wrapper.find('[data-testid="buttons-tested"]').text()).toMatch(/1 \/ 3/)
    wrapper.unmount()
  })

  it('switches to the polling tab', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const tabs = wrapper.findAll('[role="tab"]')
    const poll = tabs.find((tb) => tb.text().includes('Polling'))
    await poll!.trigger('click')
    await flush()
    expect(wrapper.find('[data-testid="polling-samples"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('switches to the drag tab and shows the track', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const tabs = wrapper.findAll('[role="tab"]')
    const dragTab = tabs.find((tb) => tb.text().includes('Drag'))
    await dragTab!.trigger('click')
    await flush()
    expect(wrapper.find('[data-testid="drag-track"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="drag-box"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('switches to the chatter tab and counts clicks', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const tabs = wrapper.findAll('[role="tab"]')
    const chatterTab = tabs.find((tb) => tb.text().includes('Double-click'))
    await chatterTab!.trigger('click')
    await flush()
    const target = wrapper.find('[data-testid="chatter-target"]')
    await target.trigger('pointerdown', { button: 0, pointerId: 1 })
    await target.trigger('pointerdown', { button: 0, pointerId: 1 })
    await flush()
    // the big count readout is the number of recorded intervals (2 clicks => 1)
    expect(wrapper.find('[data-testid="chatter-count"]').text()).toMatch(/1/)
    wrapper.unmount()
  })

  it('offers no suggestion while the test is incomplete', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    // Nothing tested yet: a progress message must never be offered as a verdict.
    expect(getResult('mouse')?.suggestion).toBeUndefined()
    const pad = wrapper.find('[data-testid="mouse-surface"]')
    await pad.trigger('pointerdown', { button: 0, pointerId: 1 })
    await pad.trigger('pointerup', { button: 0, pointerId: 1 })
    await flush()
    // One button down, four checks still open: still no verdict to accept.
    expect(getResult('mouse')?.suggestion).toBeUndefined()
    wrapper.unmount()
  })

  it('shows progress as an in-stage checklist', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const progress = wrapper.find('[data-testid="mouse-progress"]')
    expect(progress.exists()).toBe(true)
    expect(progress.findAll('[data-testid^="check-"]').length).toBeGreaterThanOrEqual(5)
    wrapper.unmount()
  })
})