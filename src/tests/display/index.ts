import type { TestModule } from '@/core/types';

const module: TestModule = {
    id: 'display',
    order: 20,
    icon: '🖥️',
    titleKey: 'tests.display.title',
    descriptionKey: 'tests.display.description',
    component: () => import('./DisplayTest.vue'),
    isSupported: () => typeof window !== 'undefined' && typeof requestAnimationFrame === 'function',
    capability: 'fullscreen',
    category: 'display',
    estimatedSeconds: 90,
};

export default module;
