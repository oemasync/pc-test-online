import type { TestModule } from '@/core/types'
import { Mouse } from 'lucide-vue-next'

const module: TestModule = {
  id: 'mouse',
  order: 20,
  icon: Mouse,
  titleKey: 'tests.mouse.title',
  descriptionKey: 'tests.mouse.description',
  component: () => import('./MouseTest.vue'),
  isSupported: () => typeof MouseEvent !== 'undefined',
  category: 'input',
  // M1: where this module belongs per device profile. A missing key
  // means it is not shown in that profile at all.
  profiles: {
    desktop: 'flow',
    tablet: 'extra',
  },
  profileOrder: {
    tablet: 85,
  },
  estimatedSeconds: 60,
}

export default module
