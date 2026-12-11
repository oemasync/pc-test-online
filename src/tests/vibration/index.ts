import type { TestModule } from '@/core/types'
import { Vibrate } from 'lucide-vue-next'

const module: TestModule = {
  id: 'vibration',
  order: 60,
  icon: Vibrate,
  titleKey: 'tests.vibration.title',
  descriptionKey: 'tests.vibration.description',
  component: () => import('./VibrationTest.vue'),
  isSupported: () => 'vibrate' in navigator,
  capability: 'vibration',
  category: 'system',
  // M2: phones and tablets only. A missing desktop key hides it there.
  profiles: {
    phone: 'flow',
    tablet: 'flow',
  },
  profileOrder: {
    phone: 60,
    tablet: 60,
  },
  estimatedSeconds: 30,
}

export default module
