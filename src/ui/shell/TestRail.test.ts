import { beforeEach, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter, RouterLink } from 'vue-router';
import { nextTick } from 'vue';
import TestRail from '@/ui/shell/TestRail.vue';
import { i18n } from '@/i18n';
import { getTestModules } from '@/core/registry';
import { flowModules } from '@/core/order';
import { pass, reset } from '@/core/results';

const modules = getTestModules();
// U4: the rail's progress copy counts the main flow, not the extras.
const flow = flowModules(modules);

async function mountRail(activeId = 'keyboard') {
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/', component: { template: '<div />' } },
            { path: '/test/:id', component: { template: '<div />' } },
            { path: '/report', component: { template: '<div />' } },
        ],
    });
    await router.push('/');
    await router.isReady();
    return mount(TestRail, {
        props: { activeId },
        global: { plugins: [i18n, router], stubs: { RouterLink } },
    });
}

describe('TestRail', () => {
    beforeEach(() => {
        reset();
    });

    it('renders a group per category with a status light per module', async () => {
        const wrapper = await mountRail();
        const groups = wrapper.findAll('.test-rail__group');
        expect(groups.length).toBeGreaterThan(0);
        for (const m of modules) {
            const light = wrapper.find(`[data-testid="status-light-${m.id}"]`);
            expect(light.exists()).toBe(true);
            expect(light.attributes('data-status')).toBe('pending');
        }
    });

    it('links every module row to its test route', async () => {
        const wrapper = await mountRail();
        const rows = wrapper.findAll('.test-rail__row');
        expect(rows.length).toBe(modules.length);
        for (const m of modules) {
            const row = wrapper
                .findAll('.test-rail__row')
                .find(r => r.text().includes(i18n.global.t(m.titleKey)));
            expect(row?.attributes('href')).toBe(`/test/${m.id}`);
        }
    });

    it('marks the active row with aria-current', async () => {
        const wrapper = await mountRail('webcam');
        const active = wrapper.find('.test-rail__row--active');
        expect(active.exists()).toBe(true);
        expect(active.attributes('aria-current')).toBe('page');
        expect(active.attributes('href')).toBe('/test/webcam');
        const others = wrapper
            .findAll('.test-rail__row')
            .filter(r => !r.classes().includes('test-rail__row--active'));
        for (const r of others) expect(r.attributes('aria-current')).toBeUndefined();
    });

    it('shows a passed status light after a module passes', async () => {
        pass('keyboard');
        const wrapper = await mountRail();
        await nextTick();
        expect(
            wrapper.find('[data-testid="status-light-keyboard"]').attributes('data-status')
        ).toBe('passed');
    });

    it('shows progress copy from the shared counts', async () => {
        pass('keyboard');
        const wrapper = await mountRail();
        await nextTick();
        expect(wrapper.find('.test-rail__progress-text').text()).toContain(
            i18n.global.t('shell.doneOf', { done: 1, total: flow.length })
        );
    });
});
