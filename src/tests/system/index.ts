import type { TestModule } from '@/core/types';
import { Cpu } from 'lucide-vue-next';

const module: TestModule = {
    id: 'system',
    order: 30,
    icon: Cpu,
    titleKey: 'tests.system.title',
    descriptionKey: 'tests.system.description',
    component: () => import('./SystemTest.vue'),
    category: 'system',
    estimatedSeconds: 15,
};

export default module;
