import type { TestModule } from '@/core/types';
import { Gauge } from 'lucide-vue-next';

const module: TestModule = {
    id: 'benchmark',
    order: 70,
    icon: Gauge,
    titleKey: 'tests.benchmark.title',
    descriptionKey: 'tests.benchmark.description',
    component: () => import('./BenchmarkTest.vue'),
    capability: 'workers',
    category: 'performance',
    estimatedSeconds: 60,
};

export default module;
