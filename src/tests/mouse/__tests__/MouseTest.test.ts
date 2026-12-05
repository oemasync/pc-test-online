import { describe, it, expect, vi, afterEach } from 'vitest'
import { mountWithPlugins } from '@/test-utils/mount'
import { getResult } from '@/core/results'
import MouseTest from '../MouseTest.vue'
import MousePad from '../MousePad.vue'

/** happy-dom stamps events from performance.now(); pin it so two clicks are
 *  exactly `gap` ms apart however loaded the host is. */
function pinClock(start = 1000): { advance: (ms: number) => void } {
  let now = start
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  return { advance: (ms: number) => (now += ms) }
}

async function flush(n = 4): Promise<void> {
  for (let i = 0; i < n; i += 1) await Promise.resolve()
}

/** The value of one Readings row, by its visible label. */
function reading(wrapper: ReturnType<typeof mountWithPlugins>, label: string): string {
  const rows = wrapper.findAll('.tl__reading').filter((r) => r.text().includes(label))
  expect(rows.length, `expected one Readings row for ${label}`).toBe(1)
  return rows[0]!.find('.tl__reading-value').text()
}

/**
 * A manual requestAnimationFrame: the test decides when a frame runs, so an
 * "is the loop still alive?" assertion cannot be satisfied by the host's own
 * frame scheduling.
 */
function installManualRaf(): { frame: (now: number) => void; pending: () => number } {
  let next = 1
  let cb: FrameRequestCallback | null = null
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((fn) => {
    cb = fn
    return next++
  })
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
    cb = null
  })
  return {
    frame: (now: number) => {
      const fn = cb
      cb = null
      fn?.(now)
    },
    pending: () => (cb === null ? 0 : 1),
  }
}

const PAD_PROPS = {
  pressed: new Set<number>(),
  tested: new Set<number>(),
  wheelTested: new Set<string>(),
  presentButtons: 3,
  activeWheel: null,
  hint: '',
  canvasLabel: '',
  diagramLabel: '',
  hasInteracted: false,
  // U2: the part names and the scroll legend title.
  labels: {
    left: 'Left',
    middle: 'Middle',
    right: 'Right',
    back: 'Back',
    forward: 'Forward',
    up: 'Up',
    down: 'Down',
  },
  scrollTitle: 'Scroll',
}

/**
 * happy-dom's canvas has no 2D context, so draw() would return before it ever
 * re-arms. A recording stub lets the loop run its real path.
 */
function stubCanvas2d(): { clearRect: ReturnType<typeof vi.fn> } {
  const clearRect = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    setTransform: vi.fn(),
    clearRect,
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'round',
  } as unknown as CanvasRenderingContext2D)
  return { clearRect }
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
    expect(wrapper.find('[data-testid="mouse-scroll-up"]').classes().join(' ')).toContain('is-on')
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
    // U1: the Readings count the two REQUIRED buttons, so left alone is 1 / 2
    expect(reading(wrapper, 'Buttons tested')).toMatch(/1 \/ 2/)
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
    // the Readings still carry the value (U1: 2 required)
    expect(reading(wrapper, 'Buttons tested')).toMatch(/0 \/ 2/)
    wrapper.unmount()
  })

  // M3: the checklist row showed no state -- every bullet looked the same.
  it('M3: each check states its own state', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const items = wrapper.findAll('.mouse-test__check')
    expect(items.length).toBe(5)
    for (const item of items) {
      expect(item.attributes('aria-label')).toMatch(/: (done|pending|optional)$/)
    }
    // nothing is done yet: the required rows say pending, the optional ones
    // (M1: polling, drag) say optional, and no tick is done
    expect(
      items.every((i) => (i.attributes('aria-label') ?? '').match(/: (pending|optional)$/)),
    ).toBe(true)
    expect(wrapper.find('[data-testid="check-polling"]')!.attributes('aria-label')).toMatch(
      /: optional$/,
    )
    expect(wrapper.find('[data-testid="check-drag"]')!.attributes('aria-label')).toMatch(
      /: optional$/,
    )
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
    // And the metric the Readings show is fed by the same set (U1: 2 required).
    expect(reading(wrapper, 'Buttons tested')).toMatch(/1 \/ 2/)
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
    // M1: there is no acknowledge-chatter control, so no toolbar ever appears.
    expect(wrapper.find('[data-testid="ack-chatter"]').exists()).toBe(false)
    wrapper.unmount()
  })

  // M1: chatter is a blocker with nothing to acknowledge. The old
  // acknowledge-chatter control is gone, so the toolbar never renders and the
  // suggestion is Fail while chatter is on the timeline.
  it('M1: chatter blocks Pass and suggests Fail with no acknowledge control', async () => {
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
    // No chatter recorded yet: still nothing to show.
    expect(wrapper.find('.tl__toolbar').exists()).toBe(false)
    expect(wrapper.find('[data-testid="ack-chatter"]').exists()).toBe(false)
    const target = wrapper.find('[data-testid="chatter-target"]')
    await target.trigger('pointerdown', { button: 0, pointerId: 1 })
    await target.trigger('pointerdown', { button: 0, pointerId: 1 })
    await flush()
    // The control does not come back, and chatter now holds the verdict.
    expect(wrapper.find('[data-testid="ack-chatter"]').exists()).toBe(false)
    expect(wrapper.find('.tl__toolbar').exists()).toBe(false)
    expect(getResult('mouse')?.suggestion?.verdict).toBe('fail')
    wrapper.unmount()
  })

  // The chatter target is one button, but the pad behind it is not: alternating
  // left/right on the surface must not be reported as switch bounce.
  it('does not flag a left click and a right click 20 ms apart as chatter', async () => {
    const clock = pinClock()
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const pad = wrapper.find('[data-testid="mouse-surface"]')
    await pad.trigger('pointerdown', { button: 0, pointerId: 1 })
    await pad.trigger('pointerup', { button: 0, pointerId: 1 })
    clock.advance(20)
    await pad.trigger('pointerdown', { button: 2, pointerId: 2 })
    await pad.trigger('pointerup', { button: 2, pointerId: 2 })
    await flush()
    // Both required buttons are tested (U1: 2 / 2), and no chatter interval
    expect(reading(wrapper, 'Buttons tested')).toMatch(/2 \/ 2/)
    expect(getResult('mouse')?.metrics?.find((m) => m.key === 'chatterEvents')?.value).toBe(0)
    wrapper.unmount()
  })

  it('flags two left clicks 20 ms apart as chatter', async () => {
    const clock = pinClock()
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const pad = wrapper.find('[data-testid="mouse-surface"]')
    await pad.trigger('pointerdown', { button: 0, pointerId: 1 })
    await pad.trigger('pointerup', { button: 0, pointerId: 1 })
    clock.advance(20)
    await pad.trigger('pointerdown', { button: 0, pointerId: 1 })
    await pad.trigger('pointerup', { button: 0, pointerId: 1 })
    await flush()
    expect(getResult('mouse')?.metrics?.find((m) => m.key === 'chatterEvents')?.value).toBe(1)
    expect(getResult('mouse')?.suggestion?.verdict).toBe('fail')
    wrapper.unmount()
  })

  // U1: two buttons are enough. Left + right, the wheel in all four
  // directions, a polling sample and the drag complete -> Pass enabled, with
  // middle/back/forward never pressed.
  it('U1: Pass is enabled with only left and right pressed', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const pad = wrapper.find('[data-testid="mouse-surface"]')
    for (const button of [0, 2]) {
      await pad.trigger('pointerdown', { button, pointerId: button + 1 })
      await pad.trigger('pointerup', { button, pointerId: button + 1 })
    }
    for (const deltaY of [-100, 100]) {
      await wrapper.find('[data-testid="wheel-surface"]').trigger('wheel', { deltaY, deltaX: 0 })
    }
    for (const deltaX of [-100, 100]) {
      await wrapper.find('[data-testid="wheel-surface"]').trigger('wheel', { deltaY: 0, deltaX })
    }
    await flush()
    const buttons = wrapper.find('[data-testid="check-buttons"]')
    expect(buttons.attributes('aria-label')).toMatch(/: done$/)
    // the optional row is not rendered when nothing optional was pressed
    expect(
      wrapper
        .findAll('.tl__reading')
        .map((r) => r.text())
        .join(' ')
    ).not.toContain('Optional buttons')
    wrapper.unmount()
  })

  // M1: Pass is buttons + wheel. Left + right and the wheel up + down are
  // enough — no polling sample, no drag, no tilt, no optional buttons.
  it('M1: Pass unlocks with left + right and the wheel up + down only', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const pad = wrapper.find('[data-testid="mouse-surface"]')
    for (const button of [0, 2]) {
      await pad.trigger('pointerdown', { button, pointerId: button + 1 })
      await pad.trigger('pointerup', { button, pointerId: button + 1 })
    }
    const wheel = wrapper.find('[data-testid="wheel-surface"]')
    await wheel.trigger('wheel', { deltaY: -100, deltaX: 0 })
    await wheel.trigger('wheel', { deltaY: 100, deltaX: 0 })
    await flush()

    expect(getResult('mouse')?.suggestion?.verdict).toBe('pass')
    // the wheel reads against the required pair, with no optional row yet
    expect(reading(wrapper, 'Wheel directions')).toMatch(/2 \/ 2required/)
    expect(
      wrapper
        .findAll('.tl__reading')
        .map((r) => r.text())
        .join(' '),
    ).not.toContain('Optional wheel directions')
    // polling and drag are optional, not pending
    expect(wrapper.find('[data-testid="check-polling"]')!.attributes('aria-label')).toMatch(
      /: optional$/,
    )
    expect(wrapper.find('[data-testid="check-drag"]')!.attributes('aria-label')).toMatch(
      /: optional$/,
    )
    expect(wrapper.find('[data-testid="check-wheel"]')!.attributes('aria-label')).toMatch(/: done$/)
    wrapper.unmount()
  })

  // M1, the other side: up alone is not the required pair.
  it('M1: Pass stays locked with only the wheel up', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const pad = wrapper.find('[data-testid="mouse-surface"]')
    for (const button of [0, 2]) {
      await pad.trigger('pointerdown', { button, pointerId: button + 1 })
      await pad.trigger('pointerup', { button, pointerId: button + 1 })
    }
    await wrapper.find('[data-testid="wheel-surface"]').trigger('wheel', { deltaY: -100, deltaX: 0 })
    await flush()
    expect(getResult('mouse')?.suggestion?.verdict).not.toBe('pass')
    expect(wrapper.find('[data-testid="check-wheel"]')!.attributes('aria-label')).toMatch(
      /: pending$/,
    )
    expect(reading(wrapper, 'Wheel directions')).toMatch(/1 \/ 2required/)
    wrapper.unmount()
  })

  // M1: the wheel pair alone is not enough — left and right are still required.
  it('M1: the wheel up + down without left and right does not unlock Pass', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const wheel = wrapper.find('[data-testid="wheel-surface"]')
    await wheel.trigger('wheel', { deltaY: -100, deltaX: 0 })
    await wheel.trigger('wheel', { deltaY: 100, deltaX: 0 })
    await flush()
    expect(getResult('mouse')?.suggestion?.verdict).not.toBe('pass')
    expect(wrapper.find('[data-testid="check-buttons"]')!.attributes('aria-label')).toMatch(
      /: pending$/,
    )
    wrapper.unmount()
  })

  // M1: chatter is still a blocker, whatever else was done.
  it('M1: chatter still blocks Pass with the buttons and wheel done', async () => {
    const clock = pinClock()
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    const pad = wrapper.find('[data-testid="mouse-surface"]')
    for (const button of [0, 2]) {
      await pad.trigger('pointerdown', { button, pointerId: button + 1 })
      await pad.trigger('pointerup', { button, pointerId: button + 1 })
      // a deliberate gap: only the last pair below is inside the threshold
      clock.advance(200)
    }
    const wheel = wrapper.find('[data-testid="wheel-surface"]')
    await wheel.trigger('wheel', { deltaY: -100, deltaX: 0 })
    await wheel.trigger('wheel', { deltaY: 100, deltaX: 0 })
    await flush()
    expect(getResult('mouse')?.suggestion?.verdict).toBe('pass')

    // two left clicks inside the threshold: switch bounce
    await pad.trigger('pointerdown', { button: 0, pointerId: 1 })
    await pad.trigger('pointerup', { button: 0, pointerId: 1 })
    clock.advance(20)
    await pad.trigger('pointerdown', { button: 0, pointerId: 1 })
    await pad.trigger('pointerup', { button: 0, pointerId: 1 })
    await flush()
    expect(getResult('mouse')?.metrics?.find((m) => m.key === 'chatterEvents')?.value).toBe(1)
    expect(getResult('mouse')?.suggestion?.verdict).toBe('fail')
    wrapper.unmount()
  })

  // U2: the diagram names every part in words and carries a scroll legend.
  it('U2: labels the mouse parts and shows the scroll legend', async () => {
    const wrapper = mountWithPlugins(MouseTest)
    await flush()
    expect(wrapper.find('[data-testid="mouse-part-0"]').text()).toBe('Left')
    expect(wrapper.find('[data-testid="mouse-part-1"]').text()).toBe('Middle')
    expect(wrapper.find('[data-testid="mouse-part-2"]').text()).toBe('Right')
    for (const dir of ['up', 'down', 'left', 'right']) {
      expect(wrapper.find(`[data-testid="mouse-scroll-${dir}"]`).exists()).toBe(true)
    }
    // the legend ticks only once that direction has been seen
    expect(wrapper.find('[data-testid="mouse-scroll-up"]').classes().join(' ')).not.toContain(
      'is-on'
    )
    await wrapper.find('[data-testid="wheel-surface"]').trigger('wheel', {
      deltaY: -100,
      deltaX: 0,
      deltaMode: 0,
    })
    await flush()
    expect(wrapper.find('[data-testid="mouse-scroll-up"]').classes().join(' ')).toContain('is-on')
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

  it('clears the wheel-flash timer on unmount', async () => {
    vi.useFakeTimers()
    try {
      const clearSpy = vi.spyOn(window, 'clearTimeout')
      const wrapper = mountWithPlugins(MouseTest)
      await flush()
      await wrapper.find('[data-testid="wheel-surface"]').trigger('wheel', {
        deltaY: -100,
        deltaX: 0,
        deltaMode: 0,
      })
      // The flash is armed: the legend entry is still lit before the 140 ms elapses.
      expect(wrapper.find('[data-testid="mouse-scroll-up"]').classes().join(' ')).toContain(
        'is-on',
      )
      wrapper.unmount()
      // Unmount must hand the pending timer back, not leave it to fire later.
      expect(clearSpy).toHaveBeenCalled()
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('MousePad trail loop', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('stops the rAF loop when the trail is empty and restarts on the first sample', async () => {
    const canvas = stubCanvas2d()
    const raf = installManualRaf()
    const wrapper = mountWithPlugins(MousePad, { props: PAD_PROPS })
    await flush()
    // Mount arms exactly one frame; with no samples the trail is empty.
    expect(vi.mocked(window.requestAnimationFrame).mock.calls.length).toBe(1)
    expect(raf.pending()).toBe(1)
    raf.frame(1000)
    // The loop painted once and returned without re-arming: an idle pad keeps
    // no frame callback alive.
    expect(canvas.clearRect.mock.calls.length).toBe(1)
    expect(raf.pending()).toBe(0)
    raf.frame(1016)
    raf.frame(1032)
    expect(raf.pending()).toBe(0)
    // No further painting happened while idle.
    expect(canvas.clearRect.mock.calls.length).toBe(1)

    // The first sample of a new stroke restarts the loop.
    const pad = wrapper.vm as unknown as {
      addPoints: (p: { x: number; y: number }[], t: number) => void
    }
    pad.addPoints([{ x: 10, y: 10 }], 2000)
    expect(raf.pending()).toBe(1)
    // A live trail keeps the loop armed across frames.
    raf.frame(2016)
    expect(raf.pending()).toBe(1)
    raf.frame(2100)
    expect(raf.pending()).toBe(1)
    // Once the trail fades out (older than TRAIL_MS) the loop stops again.
    raf.frame(2016 + 1000)
    expect(raf.pending()).toBe(0)
    wrapper.unmount()
  })

  it('cancels the frame and the visibility listener on unmount', async () => {
    stubCanvas2d()
    const raf = installManualRaf()
    const removeSpy = vi.spyOn(document, 'removeEventListener')
    const wrapper = mountWithPlugins(MousePad, { props: PAD_PROPS })
    await flush()
    expect(raf.pending()).toBe(1)
    wrapper.unmount()
    expect(raf.pending()).toBe(0)
    expect(removeSpy.mock.calls.some(([type]) => type === 'visibilitychange')).toBe(true)
  })
})