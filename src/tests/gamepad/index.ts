import type { TestModule } from '@/core/types'
import { Gamepad2 } from 'lucide-vue-next'

const module: TestModule = {
  id: 'gamepad',
  order: 100,
  icon: Gamepad2,
  titleKey: 'tests.gamepad.title',
  descriptionKey: 'tests.gamepad.description',
  component: () => import('./GamepadTest.vue'),
  isSupported: () => 'getGamepads' in navigator,
  capability: 'gamepad',
  category: 'input',
  // M1: where this module belongs per device profile. A missing key
  // means it is not shown in that profile at all.
  profiles: {
    desktop: 'extra',
    tablet: 'extra',
  },
  profileOrder: {
    tablet: 90,
  },
  estimatedSeconds: 60,
}

export default module
