import type { TestModule } from '@/core/types';
import { Monitor } from 'lucide-vue-next';

const module: TestModule = {
    id: 'display',
    order: 20,
    icon: Monitor,
    titleKey: 'tests.display.title',
    descriptionKey: 'tests.display.description',
    component: () => import('./DisplayTest.vue'),
    isSupported: () => typeof window !== 'undefined' && typeof requestAnimationFrame === 'function',
    capability: 'fullscreen',
    category: 'display',
    estimatedSeconds: 90,
};

export default module;
