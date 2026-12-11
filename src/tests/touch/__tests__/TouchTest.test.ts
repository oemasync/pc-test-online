import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountWithPlugins } from '@/test-utils/mount'
import TouchTest from '../TouchTest.vue'
import { GRID_CELLS, GRID_COLUMNS, GRID_ROWS } from '../logic'
import { getResult } from '@/core/results'
import { useDeviceProfile } from '@/ui/shell/useDeviceProfile'

function setMaxTouchPoints(value: number): void {
  Object.defineProperty(navigator, 'maxTouchPoints', {
    value,
    configurable: true,
    writable: true,
  })
}

/** A 1000 x 1000 surface box, so client coordinates map 1:1 to fractions. */
function stubSurfaceBox(width = 1000, height = 1000): void {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () =>
      ({
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        right: width,
        bottom: height,
        width,
        height,
        toJSON: () => ({}),
      }) as DOMRect,
  )
}

function pointerEvent(
  el: Element,
  type: string,
  id: number,
  x: number,
  y: number,
  pointerType = 'touch',
): void {
  el.dispatchEvent(
    new PointerEvent(type, {
      pointerId: id,
      pointerType,
      clientX: x,
      clientY: y,
      bubbles: true,
      cancelable: true,
      pressure: pointerType === 'pen' ? 0.6 : 0.5,
    }),
  )
}

describe('TouchTest component', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows the unsupported empty state on a non-touch device', async () => {
    setMaxTouchPoints(0)
    const wrapper = mountWithPlugins(TouchTest)
    await flushPromises()
    expect(wrapper.text()).toContain('No touch input detected')
    expect(wrapper.text()).toContain('This device reports zero touch points.')
    // No surface is rendered at all when the capability is missing.
    expect(wrapper.find('.ts__surface').exists()).toBe(false)
    wrapper.unmount()
  })

  it('mounts the surface and reports live coverage on a touch device', async () => {
    setMaxTouchPoints(5)
    const wrapper = mountWithPlugins(TouchTest)
    await flushPromises()

    const surface = wrapper.find('.ts__surface')
    expect(surface.exists()).toBe(true)
    expect(surface.attributes('touch-action')).toBeUndefined()
    expect(wrapper.text()).toContain('Touch points')

    pointerEvent(surface.element, 'pointerdown', 1, 10, 10)
    pointerEvent(surface.element, 'pointermove', 1, 120, 200)
    pointerEvent(surface.element, 'pointerup', 1, 120, 200)
    await flushPromises()

    // The metric tile for coverage must show a percentage now.
    expect(wrapper.text()).toMatch(/\d+%/)
    wrapper.unmount()
  })

  it('tracks the maximum number of simultaneous pointers', async () => {
    setMaxTouchPoints(5)
    const wrapper = mountWithPlugins(TouchTest)
    await flushPromises()
    const surface = wrapper.find('.ts__surface')

    pointerEvent(surface.element, 'pointerdown', 1, 10, 10)
    pointerEvent(surface.element, 'pointerdown', 2, 60, 60)
    await flushPromises()

    expect(wrapper.find('.ts__counter-value').text()).toBe('2')
    expect(wrapper.text()).toContain('2')
    wrapper.unmount()
  })

  it('reveals the pen panel only after a pen pointer is seen', async () => {
    setMaxTouchPoints(5)
    const wrapper = mountWithPlugins(TouchTest)
    await flushPromises()
    // The pen readout only exists once a stylus reports in; the metric row
    // always shows the pen-pressure key with a "No" value.
    expect(wrapper.find('.ts__pen').exists()).toBe(false)
    expect(wrapper.text()).toContain('No pen has been detected yet.')

    const surface = wrapper.find('.ts__surface')
    pointerEvent(surface.element, 'pointerdown', 9, 40, 40, 'pen')
    await flushPromises()

    expect(wrapper.find('.ts__pen').exists()).toBe(true)
    expect(wrapper.text()).toContain('Pen pressure')
    wrapper.unmount()
  })

  it('paints a covered cell and leaves its neighbour neutral', async () => {
    setMaxTouchPoints(5)
    const wrapper = mountWithPlugins(TouchTest)
    await flushPromises()
    const surface = wrapper.find('.ts__surface')

    // One pointer crossing the surface marks a handful of cells.
    pointerEvent(surface.element, 'pointerdown', 1, 10, 10)
    pointerEvent(surface.element, 'pointermove', 1, 120, 200)
    pointerEvent(surface.element, 'pointerup', 1, 120, 200)
    await flushPromises()

    const painted = wrapper.findAll('.ts__cell--painted')
    expect(painted.length).toBeGreaterThan(0)
    expect(painted.length).toBeLessThan(GRID_CELLS)
    // The unpainted remainder keeps the plain cell class only.
    expect(wrapper.findAll('.ts__cell').length - painted.length).toBeGreaterThan(0)
    expect(wrapper.find('.ts__cell:not(.ts__cell--painted)').exists()).toBe(true)

    // The neighbour assertion the audit asked for: at least one painted cell
    // sits directly beside an unpainted one, so the two states are adjacent
    // in the grid rather than merely both present somewhere.
    const flags = wrapper
      .findAll('.ts__cell')
      .map((cell) => cell.classes().includes('ts__cell--painted'))
    const hasPaintedNeighbourPair = flags.some((paintedCell, index) => {
      if (!paintedCell) return false
      const next = flags[index + 1]
      return next === false
    })
    expect(hasPaintedNeighbourPair).toBe(true)
    wrapper.unmount()
  })

  it('shows an em dash for dead zones until Done is pressed, then the count', async () => {
    setMaxTouchPoints(5)
    const wrapper = mountWithPlugins(TouchTest)
    await flushPromises()
    const surface = wrapper.find('.ts__surface')

    // A short sweep: some cells painted, most still untouched.
    pointerEvent(surface.element, 'pointerdown', 1, 10, 10)
    pointerEvent(surface.element, 'pointermove', 1, 120, 200)
    pointerEvent(surface.element, 'pointerup', 1, 120, 200)
    await flushPromises()

    const painted = wrapper.findAll('.ts__cell--painted').length
    expect(painted).toBeGreaterThan(0)
    expect(painted).toBeLessThan(GRID_CELLS)

    const deadZonesValue = (): string => {
      const row = wrapper
        .findAll('.tl__reading')
        .find((item) => item.find('.tl__reading-label').text() === 'Dead zones')
      if (!row) throw new Error('no Dead zones reading row')
      return row.find('.tl__reading-value').text()
    }

    // Mid-sweep the unpainted cells are not dead yet.
    expect(deadZonesValue()).toBe('—')

    const done = wrapper.findAll('.ts__bar button').find((button) => button.text() === 'Done')
    if (!done) throw new Error('no Done button')
    await done.trigger('click')
    await flushPromises()

    // After Done the count is the unpainted remainder.
    expect(deadZonesValue()).toBe(String(GRID_CELLS - painted))
    wrapper.unmount()
  })

  // Finding 2: the precision reading used to be a 0..1 fraction labelled "px",
  // so a 20 px misalignment on a 1000 px surface displayed as "0.0 px". The
  // surface reports its measured size and the reading is converted to real px.
  // The conversion itself is unit-tested in logic.test.ts; here the component
  // must scale by the size the surface actually reported.
  it('reports the precision offset in real pixels using the surface size', async () => {
    setMaxTouchPoints(5)
    // The surface measures itself on mount and on resize, so the box is
    // stubbed before mount and a resize is dispatched after it.
    stubSurfaceBox(1000, 500)
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get: () => 1000,
    })
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get: () => 500,
    })
    const wrapper = mountWithPlugins(TouchTest)
    await flushPromises()
    window.dispatchEvent(new Event('resize'))
    await flushPromises()
    // The surface's own tab strip: the third tab is Precision.
    const tabs = wrapper.findAll('.kit-tabs__list button')
    const precisionTab = tabs.find((t) => t.text() === 'Precision')
    if (!precisionTab) throw new Error('no Precision tab')
    await precisionTab.trigger('click')
    await flushPromises()
    const surface = wrapper.find('.ts__surface')

    // One target dead centre (0.5, 0.5) tapped 5% to the right:
    // 50 px on a 1000 px width, 25 px on a 500 px height. Either way the
    // offset must be reported in real pixels, never as the 0.05 fraction.
    pointerEvent(surface.element, 'pointerdown', 1, 550, 250)
    pointerEvent(surface.element, 'pointerup', 1, 550, 250)
    await flushPromises()
    // The tap must have landed on a target, otherwise there is no evidence.
    expect(wrapper.findAll('.ts__target--hit').length).toBeGreaterThan(0)

    const precisionRow = wrapper
      .findAll('.tl__reading')
      .find((item) => item.find('.tl__reading-label').text() === 'Precision')
    if (!precisionRow) throw new Error('no Precision reading row')
    expect(precisionRow.find('.tl__reading-unit').text()).toBe('px')
    // 0.05 of the reported 1000 px width = 50 px, never the raw fraction.
    const shown = Number.parseFloat(precisionRow.find('.tl__reading-value').text())
    expect(shown).toBeCloseTo(50, 1)
    wrapper.unmount()
  })

  // Finding 3: the fail arm was unreachable (deadZones was total - covered, so
  // coverage >= 1 implied deadZones === 0). A finished sweep with cells left
  // uncovered must now offer a fail, and a full sweep must offer a pass.
  it('offers a fail verdict when Done is pressed with cells uncovered', async () => {
    setMaxTouchPoints(5)
    const wrapper = mountWithPlugins(TouchTest)
    await flushPromises()
    const surface = wrapper.find('.ts__surface')

    pointerEvent(surface.element, 'pointerdown', 1, 10, 10)
    pointerEvent(surface.element, 'pointermove', 1, 120, 200)
    pointerEvent(surface.element, 'pointerup', 1, 120, 200)
    await flushPromises()

    const done = wrapper.findAll('.ts__bar button').find((b) => b.text() === 'Done')
    if (!done) throw new Error('no Done button')
    await done.trigger('click')
    await flushPromises()

    const suggestion = getResult('touch')?.suggestion
    expect(suggestion?.verdict).toBe('fail')
    expect(suggestion?.reasonKey).toBe('tests.touch.verdict.deadZones')
    wrapper.unmount()
  })

  it('offers a pass verdict once every cell is covered and Done is pressed', async () => {
    setMaxTouchPoints(5)
    // Stub the box before mount: onMounted measures the surface once.
    stubSurfaceBox()
    const wrapper = mountWithPlugins(TouchTest)
    await flushPromises()
    const surface = wrapper.find('.ts__surface')

    // Cover every cell: one down-up per cell centre, 12 x 8 grid.
    for (let row = 0; row < GRID_ROWS; row += 1) {
      for (let col = 0; col < GRID_COLUMNS; col += 1) {
        const id = row * GRID_COLUMNS + col + 1
        const x = (col + 0.5) * (1000 / GRID_COLUMNS)
        const y = (row + 0.5) * (1000 / GRID_ROWS)
        pointerEvent(surface.element, 'pointerdown', id, x, y)
        pointerEvent(surface.element, 'pointerup', id, x, y)
      }
    }
    // Two fingers held at once proves multi-touch before the verdict.
    pointerEvent(surface.element, 'pointerdown', 900, 60, 60)
    pointerEvent(surface.element, 'pointerdown', 901, 120, 120)
    pointerEvent(surface.element, 'pointerup', 900, 60, 60)
    pointerEvent(surface.element, 'pointerup', 901, 120, 120)
    await flushPromises()

    const done = wrapper.findAll('.ts__bar button').find((b) => b.text() === 'Done')
    if (!done) throw new Error('no Done button')
    await done.trigger('click')
    await flushPromises()

    const painted = wrapper.findAll('.ts__cell--painted').length
    expect(painted, 'every cell painted').toBe(GRID_CELLS)
    const suggestion = getResult('touch')?.suggestion
    expect(suggestion?.verdict).toBe('pass')
    expect(suggestion?.reasonKey).toBe('tests.touch.verdict.pass')
    wrapper.unmount()
  })

  // Audit 4: a finished sweep with one finger offers no verdict (the pass
  // needs two simultaneous touches). The note must say so, not leave Done
  // looking broken.
  it('points at multi-touch when a full sweep used a single finger', async () => {
    setMaxTouchPoints(5)
    stubSurfaceBox()
    const wrapper = mountWithPlugins(TouchTest)
    await flushPromises()
    const surface = wrapper.find('.ts__surface')

    for (let row = 0; row < GRID_ROWS; row += 1) {
      for (let col = 0; col < GRID_COLUMNS; col += 1) {
        const id = row * GRID_COLUMNS + col + 1
        const x = (col + 0.5) * (1000 / GRID_COLUMNS)
        const y = (row + 0.5) * (1000 / GRID_ROWS)
        pointerEvent(surface.element, 'pointerdown', id, x, y)
        pointerEvent(surface.element, 'pointerup', id, x, y)
      }
    }
    const done = wrapper.findAll('.ts__bar button').find((b) => b.text() === 'Done')
    if (!done) throw new Error('no Done button')
    await done.trigger('click')
    await flushPromises()

    expect(getResult('touch')?.suggestion).toBeUndefined()
    expect(wrapper.find('.tt__control-note').text()).toBe(
      'Every cell is covered with a single touch. Try placing two or more fingers at once to check multi-touch.',
    )
    wrapper.unmount()
  })

  it('removes listeners on unmount', async () => {
    setMaxTouchPoints(5)
    const addSpy = vi.spyOn(HTMLElement.prototype, 'addEventListener')
    const removeSpy = vi.spyOn(HTMLElement.prototype, 'removeEventListener')

    const wrapper = mountWithPlugins(TouchTest)
    await flushPromises()
    wrapper.unmount()

    expect(addSpy).toHaveBeenCalled()
    expect(removeSpy).toHaveBeenCalled()

    addSpy.mockRestore()
    removeSpy.mockRestore()
  })

  // D3: the phone/tablet touchscreen check — a big live coverage readout, the
  // never-touched cells called out after Done, and the 98% + two-finger pass
  // rule.
})

describe('TouchTest on a phone', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    useDeviceProfile().setProfile(null)
  })

  function mountPhone() {
    setMaxTouchPoints(5)
    stubSurfaceBox()
    useDeviceProfile().setProfile('phone')
    return mountWithPlugins(TouchTest)
  }

  it('drops a finger from the live count when it lifts', async () => {
    // The counter is live pointers, not a total: a tap must return it to 0.
    const wrapper = mountPhone()
    await flushPromises()
    const surface = wrapper.find('.ts__surface')
    const counter = wrapper.find('[data-testid="touch-counter"] .ts__counter-value')
    pointerEvent(surface.element, 'pointerdown', 7, 40, 40)
    await flushPromises()
    expect(counter.text()).toBe('1')
    pointerEvent(surface.element, 'pointerup', 7, 40, 40)
    await flushPromises()
    expect(counter.text()).toBe('0')
    wrapper.unmount()
  })

  it('shows a big live coverage readout', async () => {
    const wrapper = mountPhone()
    await flushPromises()
    const coverage = wrapper.find('[data-testid="touch-coverage"]')
    expect(coverage.exists()).toBe(true)
    expect(coverage.text()).toContain('%')
    wrapper.unmount()
  })

  it('still offers the precision tab, which is how a phone proves accuracy', async () => {
    const wrapper = mountPhone()
    await flushPromises()
    const tablist = wrapper.find('[role="tablist"]')
    expect(tablist.text()).toContain('Precision')
    expect(tablist.text()).toContain('Coverage')
    wrapper.unmount()
  })

  /** The Done button by its visible label (find() takes one argument here). */
  function doneButton(wrapper: ReturnType<typeof mountPhone>) {
    const button = wrapper.findAll('button').find((b) => b.text() === 'Done')
    if (!button) throw new Error('no Done button')
    return button
  }

  it('highlights never-touched cells after Done', async () => {
    const wrapper = mountPhone()
    await flushPromises()
    const surface = wrapper.find('.ts__surface')
    // paint one cell only
    pointerEvent(surface.element, 'pointerdown', 1, 10, 10)
    pointerEvent(surface.element, 'pointerup', 1, 10, 10)
    await flushPromises()
    await doneButton(wrapper).trigger('click')
    await flushPromises()
    const dead = wrapper.findAll('.ts__cell--dead')
    expect(dead.length).toBeGreaterThan(0)
    // 96 cells, 1 painted
    expect(dead.length).toBe(GRID_CELLS - 1)
    wrapper.unmount()
  })

  /** Two fingers down together, then up: the multi-touch count. */
  function twoFingers(surface: Element) {
    pointerEvent(surface, 'pointerdown', 1, 10, 10)
    pointerEvent(surface, 'pointerdown', 2, 20, 20)
    pointerEvent(surface, 'pointerup', 1, 10, 10)
    pointerEvent(surface, 'pointerup', 2, 20, 20)
  }

  /** Tap every cell centre, in row-major order. */
  function paintCells(surface: Element, count: number) {
    for (let index = 0; index < count; index += 1) {
      const row = Math.floor(index / GRID_COLUMNS)
      const col = index % GRID_COLUMNS
      const x = ((col + 0.5) / GRID_COLUMNS) * 1000
      const y = ((row + 0.5) / GRID_ROWS) * 1000
      pointerEvent(surface, 'pointerdown', 3, x, y)
      pointerEvent(surface, 'pointerup', 3, x, y)
    }
  }

  it('passes at 95/96 with two fingers', async () => {
    const wrapper = mountPhone()
    await flushPromises()
    const surface = wrapper.find('.ts__surface')
    twoFingers(surface.element)
    paintCells(surface.element, 95)
    await flushPromises()
    // The readout floors: 95/96 must not claim 99%.
    expect(wrapper.find('[data-testid="touch-coverage"]').text()).toContain('98%')
    await doneButton(wrapper).trigger('click')
    await flushPromises()
    expect(getResult('touch')?.suggestion?.verdict).toBe('pass')
    expect(getResult('touch')?.suggestion?.reasonKey).toBe('tests.touch.verdict.passPhone')
    wrapper.unmount()
  })

  it('fails at 94/96 with two fingers', async () => {
    const wrapper = mountPhone()
    await flushPromises()
    const surface = wrapper.find('.ts__surface')
    twoFingers(surface.element)
    paintCells(surface.element, 94)
    await flushPromises()
    expect(wrapper.find('[data-testid="touch-coverage"]').text()).toContain('97%')
    await doneButton(wrapper).trigger('click')
    await flushPromises()
    expect(getResult('touch')?.suggestion?.verdict).toBe('fail')
    wrapper.unmount()
  })

  it('colours the coverage success once the phone rule passes', async () => {
    const wrapper = mountPhone()
    await flushPromises()
    const surface = wrapper.find('.ts__surface')
    twoFingers(surface.element)
    paintCells(surface.element, 95)
    await flushPromises()
    const tile = wrapper
      .findAll('.tl__reading')
      .find((r) => r.find('.tl__reading-label').text() === 'Coverage')
    expect(tile?.find('.tl__reading-value').attributes('style')).toContain('--color-success')
    wrapper.unmount()
  })

  it('offers the optional pen step and passes without a pen', async () => {
    const wrapper = mountPhone()
    await flushPromises()
    const tablist = wrapper.find('[role="tablist"]')
    expect(tablist.text()).toContain('Pen (optional)')
    // the prompt invites a stylus but never requires one
    const surface = wrapper.find('.ts__surface')
    twoFingers(surface.element)
    paintCells(surface.element, GRID_CELLS)
    await flushPromises()
    await doneButton(wrapper).trigger('click')
    await flushPromises()
    expect(getResult('touch')?.suggestion?.verdict).toBe('pass')
    wrapper.unmount()
  })

  it('suppresses the context menu and text selection while a finger is held', async () => {
    // Round-1 item 4: a long press during a drag must not open the browser
    // context menu or select text. The surface owns preventDefault on
    // contextmenu (touch AND desktop: the canvas must never show a menu
    // mid-sweep), and CSS opts the painted area out of selection/callout.
    const wrapper = mountPhone()
    await flushPromises()
    const surface = wrapper.find('.ts__surface')
    const menu = new MouseEvent('contextmenu', { cancelable: true, bubbles: true })
    surface.element.dispatchEvent(menu)
    expect(menu.defaultPrevented).toBe(true)
    wrapper.unmount()
  })
})
