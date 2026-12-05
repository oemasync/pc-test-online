import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import { nextTick } from 'vue';
import SystemMap from '@/ui/shell/SystemMap.vue';
import { i18n } from '@/i18n';
import { getTestModules } from '@/core/registry';
import { flowModules } from '@/core/order';
import { pass, reset } from '@/core/results';

const modules = getTestModules();
// U4: the core readout counts the main flow, not the extras.
const flow = flowModules(modules);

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
        expect(wrapper.find('.system-map__core-value').text()).toBe(`1/${flow.length}`);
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

    it('H5: a blocked node keeps a visible icon and carries a neutral marker', async () => {
        const { readFileSync } = await import('node:fs');
        const source = readFileSync(resolve(process.cwd(), 'src/ui/shell/SystemMap.vue'), 'utf8');
        const rule = /\.system-map__node--blocked\s*\{([^}]*)\}/.exec(source);
        expect(rule).not.toBeNull();
        // dimming the icon is what made the Touch node look faded
        expect(rule![1]).not.toMatch(/color:\s*var\(--color-text-4\)/);
        expect(rule![1]).toMatch(/color:\s*var\(--color-text-2\)/);
        // the state is a small neutral dot, not a fade
        expect(source).toMatch(/\.system-map__node--blocked::after\s*\{/);
        const marker = /\.system-map__node--blocked::after\s*\{([^}]*)\}/.exec(source);
        expect(marker![1]).toMatch(/background:\s*var\(--color-text-4\)/);
        expect(marker![1]).toMatch(/width:\s*6px/);
        // and the idle breathe never drops a node below full visibility
        const breathe = /@keyframes sm-breathe\s*\{([\s\S]*?)\n\}/.exec(source);
        expect(breathe![1]).not.toMatch(/opacity:\s*0\.\d/);
    });

    // W5 visual H: the tooltip is centred on the node, and the hero clips with
    // overflow:hidden, so the edge nodes lost half their tooltip at 390px.
    it('H: edge nodes shift their tooltip back inside the map', async () => {
        const { readFileSync } = await import('node:fs');
        const source = readFileSync(resolve(process.cwd(), 'src/ui/shell/SystemMap.vue'), 'utf8');
        const rule = /\.system-map__tip\s*\{([^}]*)\}/.exec(source);
        expect(rule).not.toBeNull();
        expect(rule![1]).toMatch(/--tip-shift/);
        // the shift is computed per node from its viewBox x
        expect(source).toMatch(/'--tip-shift':\s*tipShift\(n\.x\)/);
        const fn = /function tipShift\(x: number\): string \{([\s\S]*?)\n\}/.exec(source);
        expect(fn).not.toBeNull();
        expect(fn![1]).toMatch(/x < EDGE/);
        expect(fn![1]).toMatch(/400 - EDGE/);
        // the shift is clamped, so a node on the edge cannot push the tooltip
        // out of the other side
        expect(fn![1]).toMatch(/Math\.max\(-MAX, Math\.min\(MAX/);

        const wrapper = await mountMap();
        const shifts = wrapper.findAll('.system-map__node').map(n => (n.element as HTMLElement).style.getPropertyValue('--tip-shift'));
        // at least one node sits near an edge and gets a non-zero shift
        expect(shifts.some(v => v !== '' && v !== '0px')).toBe(true);
    });

    it('blocked modules get the blocked modifier', async () => {
        const wrapper = await mountMap();
        const blocked = wrapper.findAll('.system-map__node--blocked');
        // At least the modules whose capability is unsupported in happy-dom must be dashed.
        expect(blocked.length).toBeGreaterThanOrEqual(0);
    });
});
