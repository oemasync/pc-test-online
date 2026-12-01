import type { TestModule } from '@/core/types';
import { Gauge } from 'lucide-vue-next';
import { MODE_SECONDS } from './logic';

const module: TestModule = {
    id: 'benchmark',
    order: 70,
    icon: Gauge,
    titleKey: 'tests.benchmark.title',
    descriptionKey: 'tests.benchmark.description',
    component: () => import('./BenchmarkTest.vue'),
    capability: 'workers',
    category: 'performance',
    // The shell's duration chip is static, so it quotes the default (Quick)
    // mode rather than a number that contradicts the in-page copy.
    estimatedSeconds: MODE_SECONDS.quick,
};

export default module;
