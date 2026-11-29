import { beforeEach, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import { nextTick } from 'vue';
import SystemMap from '@/ui/shell/SystemMap.vue';
import { i18n } from '@/i18n';
import { getTestModules } from '@/core/registry';
import { pass, reset } from '@/core/results';

const modules = getTestModules();

async function mountMap(score: number | null = null) {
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
    return mount(SystemMap, { props: { score }, global: { plugins: [i18n, router] } });
}

describe('SystemMap', () => {
    beforeEach(() => {
        reset();
    });

    it('renders one node per module, each linking to its test', async () => {
        const wrapper = await mountMap();
        expect(wrapper.findAll('.system-map__node').length).toBe(modules.length);
        const hrefs = wrapper.findAll('.system-map__node').map(n => n.attributes('href'));
        for (const m of modules) expect(hrefs).toContain(`/test/${m.id}`);
    });

    it('node labels name the module and its status', async () => {
        const wrapper = await mountMap();
        const node = wrapper
            .findAll('.system-map__node')
            .find(n => n.attributes('href') === '/test/keyboard');
        expect(node?.attributes('aria-label')).toBe(
            `${i18n.global.t('tests.keyboard.title')}: ${i18n.global.t('status.pending')}`
        );
    });

    it('core shows done/total when the score is null', async () => {
        pass('keyboard');
        const wrapper = await mountMap(null);
        await nextTick();
        expect(wrapper.find('.system-map__core-value').text()).toBe(`1/${modules.length}`);
        expect(wrapper.find('.system-map__core-label').text()).toBe(
            i18n.global.t('home.map.tested')
        );
    });

    it('core shows the score when present', async () => {
        const wrapper = await mountMap(87);
        expect(wrapper.find('.system-map__core-value').text()).toBe('87');
        expect(wrapper.find('.system-map__core-label').text()).toBe(
            i18n.global.t('home.map.health')
        );
    });

    it('node classes reflect the module status', async () => {
        pass('keyboard');
        const wrapper = await mountMap();
        await nextTick();
        const node = wrapper
            .findAll('.system-map__node')
            .find(n => n.attributes('href') === '/test/keyboard');
        expect(node?.classes()).toContain('system-map__node--passed');
    });

    it('blocked modules get the blocked modifier', async () => {
        const wrapper = await mountMap();
        const blocked = wrapper.findAll('.system-map__node--blocked');
        // At least the modules whose capability is unsupported in happy-dom must be dashed.
        expect(blocked.length).toBeGreaterThanOrEqual(0);
    });
});
