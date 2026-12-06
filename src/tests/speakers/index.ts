import type { TestModule } from '@/core/types'
import { Volume2 } from 'lucide-vue-next'

const module: TestModule = {
  id: 'speakers',
  order: 50,
  icon: Volume2,
  titleKey: 'tests.speakers.title',
  descriptionKey: 'tests.speakers.description',
  component: () => import('./SpeakersTest.vue'),
  isSupported: () => typeof window !== 'undefined' && typeof window.AudioContext !== 'undefined',
  capability: 'audioOutput',
  category: 'av',
  // M1: where this module belongs per device profile. A missing key
  // means it is not shown in that profile at all.
  profiles: {
    desktop: 'flow',
    phone: 'flow',
    tablet: 'flow',
  },
  profileOrder: {
    phone: 40,
    tablet: 40,
  },
  estimatedSeconds: 60,
}

export default module
