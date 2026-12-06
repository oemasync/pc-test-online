import type { TestModule } from '@/core/types'
import { Keyboard } from 'lucide-vue-next'

const module: TestModule = {
  id: 'keyboard',
  order: 10,
  icon: Keyboard,
  titleKey: 'tests.keyboard.title',
  descriptionKey: 'tests.keyboard.description',
  component: () => import('./KeyboardTest.vue'),
  category: 'input',
  // M1: where this module belongs per device profile. A missing key
  // means it is not shown in that profile at all.
  profiles: {
    desktop: 'flow',
    tablet: 'extra',
  },
  profileOrder: {
    tablet: 80,
  },
  estimatedSeconds: 45,
}

export default module
