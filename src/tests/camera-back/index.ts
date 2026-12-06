import type { TestModule } from '@/core/types'
import { Camera } from 'lucide-vue-next'

const module: TestModule = {
  id: 'camera-back',
  order: 35,
  icon: Camera,
  titleKey: 'tests.camera-back.title',
  descriptionKey: 'tests.camera-back.description',
  component: () => import('./CameraBackTest.vue'),
  isSupported: () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia,
  capability: 'camera',
  category: 'av',
  // M2: the back camera is part of the phone and tablet check; no desktop key,
  // so it never appears on a computer.
  profiles: {
    phone: 'flow',
    tablet: 'flow',
  },
  profileOrder: {
    phone: 35,
    tablet: 35,
  },
  estimatedSeconds: 20,
}

export default module
