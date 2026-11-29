import type { TestModule } from '@/core/types';

const module: TestModule = {
    id: 'benchmark',
    order: 70,
    icon: '📊',
    titleKey: 'tests.benchmark.title',
    descriptionKey: 'tests.benchmark.description',
    component: () => import('./BenchmarkTest.vue'),
    capability: 'workers',
    category: 'performance',
    estimatedSeconds: 60,
};

export default module;
