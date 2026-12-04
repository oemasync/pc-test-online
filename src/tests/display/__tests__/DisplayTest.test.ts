import { flushPromises } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { mountWithPlugins } from '@/test-utils/mount'
import { getResult, reset } from '@/core/results'
import DisplayTest from '../DisplayTest.vue'

// These specs drive real timers and rAF; on a loaded host the default 5 s wall
// clock expires first (TestTimeoutError, not a bad assertion). No assertion is
// relaxed by this.
vi.setConfig({ testTimeout: 30_000 })

describe('DisplayTest', () => {
    it('reports capability metrics and keeps the pass button gated on evidence', async () => {
        reset()
        const wrapper = mountWithPlugins(DisplayTest)
        await flushPromises()

        const metrics = getResult('display')?.metrics ?? []
        expect(metrics.map((m) => m.key)).toEqual(
            expect.arrayContaining(['refreshHz', 'nearestRefresh', 'deadPixelDefects', 'gamut', 'resolution']),
        )
        expect(metrics.every((m) => m.labelKey.startsWith('tests.display.metrics.'))).toBe(true)

        const passButton = wrapper.find('[data-testid="pass-button"]')
        expect(passButton.attributes('disabled')).toBeDefined()
        wrapper.unmount()
    })

    // D1: a green "No defects" chip before any fullscreen pass is a verdict
    // with no measurement behind it.
    it('shows a neutral not-tested chip and dash readings before any run', async () => {
        reset()
        const wrapper = mountWithPlugins(DisplayTest)
        await flushPromises()

        const chip = wrapper.find('.stage__readout .stage__chip--muted')
        expect(chip.exists()).toBe(true)
        expect(wrapper.text()).toContain('Not tested')
        expect(wrapper.text()).not.toContain('No defects')

        const metrics = getResult('display')?.metrics ?? []
        for (const key of ['deadPixelDefects', 'uniformityDefects', 'bandingVisible']) {
            const metric = metrics.find((m) => m.key === key)
            expect(metric?.value, key).toBeNull()
            expect(metric?.tone, key).toBe('neutral')
        }
        wrapper.unmount()
    })

    it('reports real defect readings once a visual sub-test has run', async () => {
        reset()
        const wrapper = mountWithPlugins(DisplayTest)
        await flushPromises()
        await wrapper.findAll('[role="tab"]')[0]!.trigger('click')
        await wrapper.find('[data-testid="runner-start"]').trigger('click')

        // The pass has run, so a clean count is now a real (neutral) result.
        const metrics = getResult('display')?.metrics ?? []
        const dead = metrics.find((m) => m.key === 'deadPixelDefects')
        expect(dead?.value).toBe(0)
        expect(dead?.tone).toBe('neutral')
        wrapper.unmount()
    })

    it('shows the photosensitivity gate before the first fullscreen run', async () => {
        reset()
        const wrapper = mountWithPlugins(DisplayTest)
        await flushPromises()
        expect(wrapper.find('[data-testid="photosensitivity-warning"]').exists()).toBe(true)

        await wrapper.find('[data-testid="ack-warning"]').trigger('click')
        expect(wrapper.find('[data-testid="photosensitivity-warning"]').exists()).toBe(false)
        wrapper.unmount()
    })

    it('switches sub-test tabs and shows the matching panel', async () => {
        reset()
        const wrapper = mountWithPlugins(DisplayTest)
        await flushPromises()

        const tabs = wrapper.findAll('[role="tab"]')
        expect(tabs).toHaveLength(6)
        await tabs[4]!.trigger('click')
        expect(wrapper.find('[data-testid="refresh-start"]').exists()).toBe(true)
        wrapper.unmount()
    })

    // A7: `canPass` gates the Pass button, and 0 defects by default is not
    // evidence: the button must stay locked until the dead-pixel, uniformity and
    // gradient passes have actually run in the fullscreen runner.
    it('keeps Pass locked until the dead-pixel, uniformity and gradient runs', async () => {
        reset()
        const wrapper = mountWithPlugins(DisplayTest)
        await flushPromises()

        const locked = (): boolean =>
            (wrapper.find('[data-testid="pass-button"]').element as HTMLButtonElement).disabled
        expect(locked(), 'locked-at-start').toBe(true)

        // Opening the tabs is not running them.
        for (const index of [0, 1, 2]) {
            await wrapper.findAll('[role="tab"]')[index]!.trigger('click')
        }
        expect(locked(), 'locked-after-tabs').toBe(true)

        for (const index of [0, 1, 2]) {
            await wrapper.findAll('[role="tab"]')[index]!.trigger('click')
            await wrapper.find('[data-testid="runner-start"]').trigger('click')
        }
        expect(locked(), 'locked-after-runs').toBe(true)

        // The refresh measurement is the other half of the gate; drive the rAF
        // queue by hand because happy-dom never advances the 5 s window.
        await wrapper.findAll('[role="tab"]')[4]!.trigger('click')
        let pending: FrameRequestCallback | null = null
        vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
            pending = cb
            return 1
        })
        vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined)
        const panel = wrapper.findComponent({ name: 'RefreshRatePanel' })
        ;(panel.vm as unknown as { start: () => void }).start()
        let t = 0
        for (let i = 0; i < 400 && pending; i += 1) {
            const cb = pending as unknown as FrameRequestCallback
            pending = null
            t += 16.7
            cb(t)
            await Promise.resolve()
        }
        await flushPromises()

        expect(locked(), 'pass-unlocked').toBe(false)
        wrapper.unmount()
    })

    // A8: the clean-display suggestion is gated on the runs, not on the tabs
    // having been opened.
    it('withholds the clean-display suggestion until the runs, not the tabs', async () => {
        reset()
        const wrapper = mountWithPlugins(DisplayTest)
        await flushPromises()

        // Open every visual tab in turn: still no evidence.
        for (const index of [0, 1, 2]) {
            await wrapper.findAll('[role="tab"]')[index]!.trigger('click')
        }
        expect(getResult('display')?.suggestion ?? null).toBeNull()

        // Run the three passes.
        for (const index of [0, 1, 2]) {
            await wrapper.findAll('[role="tab"]')[index]!.trigger('click')
            await wrapper.find('[data-testid="runner-start"]').trigger('click')
        }
        expect(getResult('display')?.suggestion ?? null).toBeNull()

        // Complete the refresh measurement: the suggestion can now fire.
        await wrapper.findAll('[role="tab"]')[4]!.trigger('click')
        let pending: FrameRequestCallback | null = null
        vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
            pending = cb
            return 1
        })
        vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined)
        const panel = wrapper.findComponent({ name: 'RefreshRatePanel' })
        const exposed = panel.vm as unknown as { start: () => void }
        exposed.start()
        let t = 0
        for (let i = 0; i < 400 && pending; i += 1) {
            const cb = pending as unknown as FrameRequestCallback
            pending = null
            t += 16.7
            cb(t)
            await Promise.resolve()
        }
        await flushPromises()

        expect(getResult('display')?.suggestion?.verdict).toBe('pass')
        wrapper.unmount()
    })

    // 0 defects by default is not evidence: without running the three visual
    // sub-tests in the fullscreen runner the suggestion must stay null.
    it('withholds the pass suggestion until the visual sub-tests have run', async () => {
        reset()
        const wrapper = mountWithPlugins(DisplayTest)
        await flushPromises()
        expect(getResult('display')?.suggestion ?? null).toBeNull()
        wrapper.unmount()
    })

    it('offers a pass suggestion once refresh and capabilities are known', async () => {
        reset()
        const wrapper = mountWithPlugins(DisplayTest)
        await flushPromises()

        // Run dead pixels, uniformity and gradients in the fullscreen runner.
        for (const index of [0, 1, 2]) {
            await wrapper.findAll('[role="tab"]')[index]!.trigger('click')
            await wrapper.find('[data-testid="runner-start"]').trigger('click')
        }
        expect(getResult('display')?.suggestion ?? null).toBeNull()

        // A completed refresh measurement is the last missing ingredient. Drive
        // the rAF queue by hand so the 5 s window elapses in rAF time (happy-dom
        // never advances it on its own).
        await wrapper.findAll('[role="tab"]')[4]!.trigger('click')
        let pending: FrameRequestCallback | null = null
        vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
            pending = cb
            return 1
        })
        vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined)

        const panel = wrapper.findComponent({ name: 'RefreshRatePanel' })
        const exposed = panel.vm as unknown as { start: () => void }
        expect(typeof exposed.start).toBe('function')
        exposed.start()
        let t = 0
        for (let i = 0; i < 400 && pending; i += 1) {
            const cb = pending as unknown as FrameRequestCallback
            pending = null
            t += 16.7
            cb(t)
            await Promise.resolve()
        }
        await flushPromises()

        const result = getResult('display')
        expect(result?.suggestion?.verdict).toBe('pass')
        expect(result?.suggestion?.reasonKey).toBe('tests.display.suggestClean')
        wrapper.unmount()
    })
})