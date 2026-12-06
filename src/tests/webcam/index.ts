import type { TestModule } from '@/core/types'
import { Camera } from 'lucide-vue-next'

const module: TestModule = {
  id: 'webcam',
  order: 60,
  icon: Camera,
  titleKey: 'tests.webcam.title',
  descriptionKey: 'tests.webcam.description',
  component: () => import('./WebcamTest.vue'),
  isSupported: () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia,
  capability: 'camera',
  category: 'av',
  // M1/M2: where this module belongs per device profile. A missing key means
  // it is not shown in that profile. On phones and tablets the front/back
  // camera modules (camera-front, camera-back) replace the desktop webcam.
  profiles: {
    desktop: 'flow',
  },
  estimatedSeconds: 45,
}

export default module
