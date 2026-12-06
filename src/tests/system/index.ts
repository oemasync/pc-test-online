import type { TestModule } from '@/core/types'
import { Cpu } from 'lucide-vue-next'

const module: TestModule = {
  id: 'system',
  order: 110,
  icon: Cpu,
  titleKey: 'tests.system.title',
  descriptionKey: 'tests.system.description',
  component: () => import('./SystemTest.vue'),
  category: 'system',
  // M1: where this module belongs per device profile. A missing key
  // means it is not shown in that profile at all.
  profiles: {
    desktop: 'extra',
    phone: 'extra',
    tablet: 'extra',
  },
  profileOrder: {
    phone: 80,
    tablet: 95,
  },
  estimatedSeconds: 15,
}

export default module
