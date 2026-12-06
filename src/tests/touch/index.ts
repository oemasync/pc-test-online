import type { TestModule } from '@/core/types'
import { Hand } from 'lucide-vue-next'

const module: TestModule = {
  id: 'touch',
  order: 30,
  icon: Hand,
  titleKey: 'tests.touch.title',
  descriptionKey: 'tests.touch.description',
  isSupported: () => navigator.maxTouchPoints > 0,
  capability: 'touch',
  category: 'input',
  // M1: where this module belongs per device profile. A missing key
  // means it is not shown in that profile at all.
  profiles: {
    desktop: 'flow',
    phone: 'flow',
    tablet: 'flow',
  },
  profileOrder: {
    phone: 20,
    tablet: 20,
  },
  estimatedSeconds: 45,
  component: () => import('./TouchTest.vue'),
}

export default module
