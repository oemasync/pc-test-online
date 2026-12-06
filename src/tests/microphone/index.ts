import type { TestModule } from '@/core/types'
import { Mic } from 'lucide-vue-next'

const module: TestModule = {
  id: 'microphone',
  order: 40,
  icon: Mic,
  titleKey: 'tests.microphone.title',
  descriptionKey: 'tests.microphone.description',
  component: () => import('./MicrophoneTest.vue'),
  isSupported: () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia,
  capability: 'microphone',
  category: 'av',
  // M1: where this module belongs per device profile. A missing key
  // means it is not shown in that profile at all.
  profiles: {
    desktop: 'flow',
    phone: 'flow',
    tablet: 'flow',
  },
  profileOrder: {
    phone: 30,
    tablet: 30,
  },
  estimatedSeconds: 45,
}

export default module
