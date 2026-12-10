import type { TestModule } from '@/core/types'
import { Nfc } from 'lucide-vue-next'

const module: TestModule = {
  id: 'nfc',
  order: 80,
  icon: Nfc,
  titleKey: 'tests.nfc.title',
  descriptionKey: 'tests.nfc.description',
  component: () => import('./NfcTest.vue'),
  isSupported: () => 'NDEFReader' in window,
  capability: 'nfc',
  category: 'system',
  // M2: phones and tablets only. A missing desktop key hides it there.
  profiles: {
    phone: 'flow',
    tablet: 'flow',
  },
  profileOrder: {
    phone: 80,
    tablet: 80,
  },
  estimatedSeconds: 30,
}

export default module
