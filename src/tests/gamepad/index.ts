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
    category: 'input',
    estimatedSeconds: 60,
};

export default module;
