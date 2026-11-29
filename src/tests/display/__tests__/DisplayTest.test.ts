import { flushPromises } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { mountWithPlugins } from '@/test-utils/mount'
import { getResult, reset } from '@/core/results'
import DisplayTest from '../DisplayTest.vue'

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
        const tabs = wrapper.findAll('[role="tab"]')

        // Run dead pixels, uniformity and gradients in the fullscreen runner.
        for (const index of [0, 1, 2]) {
            await tabs[index]!.trigger('click')
            await wrapper.find('[data-testid="runner-start"]').trigger('click')
        }
        expect(getResult('display')?.suggestion ?? null).toBeNull()

        await tabs[4]!.trigger('click')

        // Drive the rAF queue by hand so the 5 s window elapses in rAF time.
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

        // The pass suggestion needs a real measurement (frames collected), not
        // just a started-and-stopped probe, so prove the frames landed first.
        const panelState = panel.vm as unknown as { frameSeries: number[] }
        expect(panelState.frameSeries.length).toBeGreaterThan(0)

        // suggest() runs from a non-watched computed, so flush one more tick
        await flushPromises()
        const result = getResult('display')
        expect(result?.suggestion?.verdict).toBe('pass')
        expect(result?.suggestion?.reasonKey).toBe('tests.display.suggestClean')
        wrapper.unmount()
    })
})