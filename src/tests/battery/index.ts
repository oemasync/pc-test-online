import type { TestModule } from '@/core/types';
import { BatteryMedium } from 'lucide-vue-next';

const module: TestModule = {
    id: 'battery',
    order: 20,
    icon: BatteryMedium,
    titleKey: 'tests.battery.title',
    descriptionKey: 'tests.battery.description',
    component: () => import('./BatteryTest.vue'),
    isSupported: () => 'getBattery' in navigator,
    capability: 'battery',
    category: 'system',
    estimatedSeconds: 15,
};

export default module;
