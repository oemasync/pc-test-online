import { describe, it, expect, vi, afterEach } from 'vitest'
import { mountWithPlugins } from '@/test-utils/mount'
import { getResult } from '@/core/results'
import MouseTest from '../MouseTest.vue'

async function flush(n = 4): Promise<void> {
  for (let i = 0; i < n; i += 1) await Promise.resolve()
}

/** The value of one Readings row, by its visible label. */
function reading(wrapper: ReturnType<typeof mountWithPlugins>, label: string): string {
  const rows = wrapper.findAll('.tl__reading').filter((r) => r.text().includes(label))
  expect(rows.length, `expected one Readings row for ${label}`).toBe(1)
  return rows[0]!.find('.tl__reading-value').text()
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
    expect(reading(wrapper, 'Buttons tested')).toMatch(/1 \/ 3/)
    wrapper.unmount()
  })

  // M1: the hint lived both under the pad (MousePad's `hint`) and again under
  // the checklist row (MouseButtons' `.mb__hint`), so the sentence rendered
  // twice on the Buttons & wheel tab.
  it('M1: renders the buttons hint exactly once', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const hint = 'Press every button and scroll in all four directions.'
    expect(wrapper.text().split(hint).length - 1).toBe(1)
    expect(wrapper.find('.mb__hint').exists()).toBe(false)
    wrapper.unmount()
  })

  // M2: the aside's Wheel card repeated the Readings' "Buttons tested" count.
  it('M2: the Wheel card has no Buttons tested row', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const legend = wrapper.find('.mouse-test__legend')
    expect(legend.text()).not.toContain('Buttons tested')
    expect(legend.find('[data-testid="buttons-tested"]').exists()).toBe(false)
    // the Readings still carry the value
    expect(reading(wrapper, 'Buttons tested')).toMatch(/0 \/ 3/)
    wrapper.unmount()
  })

  // M3: the checklist row showed no state -- every bullet looked the same.
  it('M3: each check states its own state', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const items = wrapper.findAll('.mouse-test__check')
    expect(items.length).toBe(5)
    for (const item of items) {
      expect(item.attributes('aria-label')).toMatch(/: (done|pending)$/)
    }
    // nothing is done yet: every label says pending and no tick is done
    expect(items.every((i) => (i.attributes('aria-label') ?? '').endsWith(': pending'))).toBe(true)
    expect(wrapper.findAll('.mouse-test__tick.is-done').length).toBe(0)
    // once all three buttons are tested, that item alone flips to done
    const pad = wrapper.find('[data-testid="mouse-surface"]')
    for (const button of [0, 1, 2]) {
      await pad.trigger('pointerdown', { button, pointerId: button + 1 })
      await pad.trigger('pointerup', { button, pointerId: button + 1 })
    }
    await flush()
    const buttons = wrapper.find('[data-testid="check-buttons"]')
    expect(buttons.attributes('aria-label')).toMatch(/: done$/)
    // the tick itself carries no class; the done state is on the item, and the
    // tick is styled from it (.is-done .mouse-test__tick)
    expect(buttons.classes().join(' ')).toContain('is-done')
    expect(buttons.find('.mouse-test__tick').exists()).toBe(true)
    expect(wrapper.find('[data-testid="check-wheel"]')!.attributes('aria-label')).toMatch(/: pending$/)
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

  it('marks the left button tested on the SVG after mousedown/up', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const pad = wrapper.find('[data-testid="mouse-surface"]')
    // The diagram must start untested, otherwise the assertion proves nothing.
    expect(wrapper.find('.mpad__btn').classes().join(' ')).not.toContain('is-tested')
    await pad.trigger('pointerdown', { button: 0, pointerId: 1 })
    await pad.trigger('pointerup', { button: 0, pointerId: 1 })
    await flush()
    // The left button is the first .mpad__btn in the diagram.
    expect(wrapper.findAll('.mpad__btn')[0]!.classes().join(' ')).toContain('is-tested')
    // And the metric the Readings show is fed by the same set.
    expect(reading(wrapper, 'Buttons tested')).toMatch(/1 \/ 3/)
    wrapper.unmount()
  })

  it('marks the wheel tested on the SVG once a wheel direction fires', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    expect(wrapper.find('.mpad__wheel').classes().join(' ')).not.toContain('is-tested')
    await wrapper.find('[data-testid="wheel-surface"]').trigger('wheel', {
      deltaY: -100,
      deltaX: 0,
      deltaMode: 0,
    })
    await flush()
    expect(wrapper.find('.mpad__wheel').classes().join(' ')).toContain('is-tested')
    wrapper.unmount()
  })

  it('renders no controls container when there is nothing to show', async () => {
    const wrapper = mountWithPlugins(MouseTest, { attachTo: document.body })
    await flush()
    // TestLayout draws a bordered toolbar for ANY provided controls slot, so an
    // always-present wrapper renders as an empty card under the stage.
    expect(wrapper.find('.tl__toolbar').exists()).toBe(false)
    expect(wrapper.find('.mouse-test__actions').exists()).toBe(false)
    expect(wrapper.find('[data-testid="ack-chatter"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('renders the controls toolbar only once chatter needs acknowledging', async () => {
    // Two clicks at the same timestamp are chatter by definition; pin
    // performance.now (happy-dom stamps events from it) so a loaded host cannot
    // space the two clicks past the 30 ms threshold and make this flake.
    vi.spyOn(performance, 'now').mockReturnValue(1000)
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const tabs = wrapper.findAll('[role="tab"]')
    const chatterTab = tabs.find((tb) => tb.text().includes('Double-click'))
    await chatterTab!.trigger('click')
    await flush()
    // On the chatter tab with no chatter recorded there is still nothing to show.
    expect(wrapper.find('.tl__toolbar').exists()).toBe(false)
    const target = wrapper.find('[data-testid="chatter-target"]')
    await target.trigger('pointerdown', { button: 0, pointerId: 1 })
    await target.trigger('pointerdown', { button: 0, pointerId: 1 })
    await flush()
    const ack = wrapper.find('[data-testid="ack-chatter"]')
    expect(ack.exists()).toBe(true)
    expect(wrapper.find('.tl__toolbar').exists()).toBe(true)
    // The ack button stays, showing the acknowledged state.
    await ack.trigger('click')
    await flush()
    expect(wrapper.find('[data-testid="ack-chatter"]').text()).toMatch(/acknowledged/i)
    expect(wrapper.find('.tl__toolbar').exists()).toBe(true)
    wrapper.unmount()
  })

  it('puts the skip control in the Buttons tab beside Back/forward', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const skip = wrapper.find('[data-testid="skip-back-forward"]')
    expect(skip.exists()).toBe(true)
    // It is a KitButton, not bare text: it renders a real button element.
    expect(skip.element.tagName).toBe('BUTTON')
    // And it sits in the Back/forward row, not in a bar under the stage.
    const row = wrapper.find('.mb__backforward')
    expect(row.exists()).toBe(true)
    expect(row.find('[data-testid="skip-back-forward"]').exists()).toBe(true)
    wrapper.unmount()
  })
})