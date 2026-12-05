import type { TestModule } from '@/core/types';
import { Gamepad2 } from 'lucide-vue-next';

const module: TestModule = {
    id: 'gamepad',
    order: 20,
    icon: Gamepad2,
    titleKey: 'tests.gamepad.title',
    descriptionKey: 'tests.gamepad.description',
    component: () => import('./GamepadTest.vue'),
    isSupported: () => 'getGamepads' in navigator,
    capability: 'gamepad',
    // U4: an optional extra. It is not part of the main flow: not in Start full
    // check / guided order, not in prev/next or "Test N of N", and not counted in
    // the progress, the health score or the report totals.
    category: 'extras',
    estimatedSeconds: 60,
};

export default module;
