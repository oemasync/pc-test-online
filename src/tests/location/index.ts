import type { TestModule } from '@/core/types'
import { MapPin } from 'lucide-vue-next'

const module: TestModule = {
  id: 'location',
  order: 70,
  icon: MapPin,
  titleKey: 'tests.location.title',
  descriptionKey: 'tests.location.description',
  component: () => import('./LocationTest.vue'),
  isSupported: () => 'geolocation' in navigator,
  capability: 'location',
  category: 'system',
  // M2: phones and tablets only. A missing desktop key hides it there.
  profiles: {
    phone: 'flow',
    tablet: 'flow',
  },
  profileOrder: {
    phone: 70,
    tablet: 70,
  },
  estimatedSeconds: 60,
}

export default module
