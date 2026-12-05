import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { createRouter, createMemoryHistory } from 'vue-router';
import { i18n } from '@/i18n';
import NotFoundPage from './NotFoundPage.vue';

function mountPage(): ReturnType<typeof mount> {
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/', component: { template: '<div />' } },
            { path: '/nope', component: NotFoundPage },
        ],
    });
    return mount(NotFoundPage, { global: { plugins: [i18n, router] } });
}

describe('NotFoundPage', () => {
    it('shows a small 404 cue, a solid card and both actions (N1, 404)', () => {
        const w = mountPage();
        expect(w.find('.notfound__eyebrow').text()).toBe('404');
        // solid, not the dashed "drop zone" border
        expect(w.find('.notfound__card').classes()).toContain('surface');
        const links = w.findAll('a');
        expect(links).toHaveLength(2);
        expect(links[0]?.attributes('href')).toBe('/');
        expect(w.text()).toContain('Back to report');
    });

    it('R13: the two calls to action go to different routes', () => {
        const w = mountPage();
        const hrefs = w.findAll('a').map(a => a.attributes('href'));
        expect(hrefs).toEqual(['/', '/report']);
    });

    it('A2: the page has exactly one h1, and it is the empty-state title', () => {
        const w = mountPage();
        const h1s = w.findAll('h1');
        expect(h1s).toHaveLength(1);
        expect(h1s[0]!.text()).toBe("This page doesn't exist");
        // the h3 the kit used to render unconditionally must be gone
        expect(w.findAll('.kit-empty__title').map(t => t.element.tagName)).toEqual(['H1']);
    });

    it('uses the shared page container, not its own 1320px card (404)', () => {
        const w = mountPage();
        // The card used to be the 1320px box, so its edge sat at x=60 while every
        // other page's content starts at x=84. The page root is the container now:
        // assert the structure the kit and test pages use (a single card child, no
        // inline width cap on the root) instead of re-asserting that `.notfound`
        // has the class `notfound`, which was true for any markup at all.
        const page = w.find('.notfound');
        expect(page.exists()).toBe(true);
        expect(page.attributes('style') ?? '').not.toContain('max-width');
        // the card fills the container instead of being the 1320px box itself
        expect(w.findAll('.notfound > *')).toHaveLength(1);
        expect(w.find('.notfound > .notfound__card').exists()).toBe(true);
    });
});
