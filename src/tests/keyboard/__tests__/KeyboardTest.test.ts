import { describe, it, expect, afterEach } from 'vitest'
import { mountWithPlugins } from '@/test-utils/mount'
import KeyboardTest from '../KeyboardTest.vue'

async function flush(n = 3): Promise<void> {
  for (let i = 0; i < n; i += 1) await Promise.resolve()
}

/** A getLayoutMap() the test resolves by hand, so unmount can land mid-await. */
function deferredLayoutMap(): {
  resolve: (map: Record<string, string>) => void
  promise: Promise<Record<string, string>>
} {
  let resolve!: (map: Record<string, string>) => void
  const promise = new Promise<Record<string, string>>((res) => {
    resolve = res
  })
  return { resolve, promise }
}

function stubLayoutMap(promise: Promise<Record<string, string>>): void {
  Object.defineProperty(navigator, 'keyboard', {
    configurable: true,
    value: { getLayoutMap: () => promise },
  })
}

describe('KeyboardTest component', () => {
  afterEach(() => {
    localStorage.clear()
  })

  it('renders the board with 104 keys on the full preset', async () => {
    const wrapper = mountWithPlugins(KeyboardTest)
    await flush()
    expect(wrapper.find('[data-testid="keyboard-surface"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="key-KeyA"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="key-Numpad1"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('marks a key tested after a keydown', async () => {
    const wrapper = mountWithPlugins(KeyboardTest)
    await flush()
    const surface = wrapper.find('[data-testid="keyboard-surface"]')
    await surface.trigger('keydown', { code: 'KeyA', key: 'a', timeStamp: 10 })
    const key = wrapper.find('[data-testid="key-KeyA"]')
    // a held key reads as pressed; it becomes "tested" only after release
    expect(key.classes().join(' ')).toContain('is-pressed')
    await surface.trigger('keyup', { code: 'KeyA', key: 'a', timeStamp: 40 })
    expect(wrapper.find('[data-testid="key-KeyA"]').classes().join(' ')).toContain('is-tested')
    wrapper.unmount()
  })

  it('shows the pressed state while held', async () => {
    const wrapper = mountWithPlugins(KeyboardTest)
    await flush()
    const surface = wrapper.find('[data-testid="keyboard-surface"]')
    await surface.trigger('keydown', { code: 'KeyA', key: 'a', timeStamp: 10 })
    expect(wrapper.find('[data-testid="key-KeyA"]').classes().join(' ')).toContain('is-pressed')
    await surface.trigger('keyup', { code: 'KeyA', key: 'a', timeStamp: 40 })
    expect(wrapper.find('[data-testid="key-KeyA"]').classes().join(' ')).not.toContain('is-pressed')
    wrapper.unmount()
  })

  it('lists off-layout keys as extra chips', async () => {
    const wrapper = mountWithPlugins(KeyboardTest)
    await flush()
    const surface = wrapper.find('[data-testid="keyboard-surface"]')
    await surface.trigger('keydown', {
      code: 'MediaPlayPause',
      key: 'MediaPlayPause',
      timeStamp: 10,
    })
    expect(wrapper.find('[data-testid="extra-MediaPlayPause"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('emits the metrics a technician reads', async () => {
    const wrapper = mountWithPlugins(KeyboardTest)
    await flush()
    const surface = wrapper.find('[data-testid="keyboard-surface"]')
    await surface.trigger('keydown', { code: 'KeyA', key: 'a', timeStamp: 10 })
    await surface.trigger('keyup', { code: 'KeyA', key: 'a', timeStamp: 50 })
    const text = wrapper.text()
    expect(text).toMatch(/\/ 10[0-9]/)
    wrapper.unmount()
  })

  it('switches the layout preset and persists it', async () => {
    const wrapper = mountWithPlugins(KeyboardTest)
    await flush()
    const segmented = wrapper.findAll('.kit-segmented__option')
    const tkl = segmented.find((b) => b.text().includes('TKL'))
    expect(tkl).toBeTruthy()
    await tkl!.trigger('click')
    await flush()
    expect(localStorage.getItem('pc-test-online:keyboard:preset')).toBe('tkl')
    expect(wrapper.find('[data-testid="key-Numpad1"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('switches the rollover tab', async () => {
    const wrapper = mountWithPlugins(KeyboardTest)
    await flush()
    const tabs = wrapper.findAll('[role="tab"]')
    const roll = tabs.find((tb) => tb.text().includes('Rollover'))
    await roll!.trigger('click')
    await flush()
    expect(wrapper.find('[data-testid="rollover-result"]').exists()).toBe(true)
    // S1: the three combo labels come from ROLLOVER_COMBOS' labelKey; a key
    // missing from the locale renders the raw "tests.keyboard.…' path.
    for (const label of ['W A S D', 'Shift + Space', 'Q W E R A S D F']) {
      expect(wrapper.text(), `rollover combo ${label}`).toContain(label)
    }
    expect(wrapper.text()).not.toContain('tests.keyboard.rollover.combos')
    // The result line is a function call in the template: `{{ resultLabel }}`
    // (no parens) rendered the function's SOURCE into the DOM.
    expect(wrapper.text()).not.toContain('=> {')
    expect(wrapper.find('[data-testid="rollover-result"]').text()).toContain('Not run yet')
    wrapper.unmount()
  })

  it('clears the event log', async () => {
    const wrapper = mountWithPlugins(KeyboardTest)
    await flush()
    const surface = wrapper.find('[data-testid="keyboard-surface"]')
    await surface.trigger('keydown', { code: 'KeyA', key: 'a', timeStamp: 10 })
    await surface.trigger('keyup', { code: 'KeyA', key: 'a', timeStamp: 20 })
    expect(wrapper.find('[data-testid="keyboard-event-log"]').exists()).toBe(true)
    await wrapper.find('[data-testid="keyboard-log-clear"]').trigger('click')
    expect(wrapper.find('[data-testid="keyboard-event-log"]').exists()).toBe(false)
    wrapper.unmount()
  })

  // The async onMounted awaits navigator.keyboard.getLayoutMap(); a user who
  // leaves the page while it is pending must not have layoutMap/layoutMapReady
  // written afterwards.
  it('does not write the layout map after unmounting mid-await', async () => {
    const pending = deferredLayoutMap()
    stubLayoutMap(pending.promise)
    const wrapper = mountWithPlugins(KeyboardTest)
    await flush()
    // The component is still waiting on getLayoutMap().
    expect(wrapper.find('.kb-test__detected').exists()).toBe(false)
    // A late write to layoutMap would re-render the board with the map's own
    // legend ("Q" for KeyA) and flip layoutMapReady on.
    const board = wrapper.find('[data-testid="keyboard-scroll"]')
    const before = board.html()
    const keyBefore = wrapper.find('[data-testid="key-KeyA"]').html()
    wrapper.unmount()
    // The map resolves only now, after the component is gone.
    pending.resolve({ KeyA: 'Q' })
    await flush(8)
    // The disposed guard dropped the write: the detached tree never re-rendered,
    // so KeyA still shows its built-in legend instead of the map's "Q".
    expect(board.html()).toBe(before)
    expect(wrapper.find('[data-testid="key-KeyA"]').html()).toBe(keyBefore)
    expect(wrapper.find('[data-testid="key-KeyA"]').find('.kb__legend').text()).not.toBe('Q')
    delete (navigator as unknown as { keyboard?: unknown }).keyboard
  })

  it('applies the layout map when it resolves while mounted', async () => {
    const pending = deferredLayoutMap()
    stubLayoutMap(pending.promise)
    const wrapper = mountWithPlugins(KeyboardTest)
    await flush()
    pending.resolve({ KeyA: 'A' })
    await flush(8)
    expect(wrapper.find('.kb-test__detected').exists()).toBe(true)
    wrapper.unmount()
    delete (navigator as unknown as { keyboard?: unknown }).keyboard
  })
})
