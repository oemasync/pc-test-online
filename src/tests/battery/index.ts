import type { TestModule } from '@/core/types'
import { BatteryMedium } from 'lucide-vue-next'

const module: TestModule = {
  id: 'battery',
  order: 80,
  icon: BatteryMedium,
  titleKey: 'tests.battery.title',
  descriptionKey: 'tests.battery.description',
  component: () => import('./BatteryTest.vue'),
  isSupported: () => 'getBattery' in navigator,
  capability: 'battery',
  category: 'system',
  // M1: where this module belongs per device profile. A missing key
  // means it is not shown in that profile at all.
  profiles: {
    desktop: 'flow',
    phone: 'flow',
    tablet: 'flow',
  },
  profileOrder: {
    phone: 70,
    tablet: 70,
  },
  estimatedSeconds: 15,
}

export default module
