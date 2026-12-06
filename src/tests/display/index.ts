import type { TestModule } from '@/core/types'
import { Monitor } from 'lucide-vue-next'

const module: TestModule = {
  id: 'display',
  order: 70,
  icon: Monitor,
  titleKey: 'tests.display.title',
  descriptionKey: 'tests.display.description',
  component: () => import('./DisplayTest.vue'),
  isSupported: () => typeof window !== 'undefined' && typeof requestAnimationFrame === 'function',
  capability: 'fullscreen',
  category: 'display',
  // M1: where this module belongs per device profile. A missing key
  // means it is not shown in that profile at all.
  profiles: {
    desktop: 'flow',
    phone: 'flow',
    tablet: 'flow',
  },
  profileOrder: {
    phone: 10,
    tablet: 10,
  },
  estimatedSeconds: 90,
}

export default module
