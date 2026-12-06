import type { TestModule } from '@/core/types'
import { Camera } from 'lucide-vue-next'

const module: TestModule = {
  id: 'camera-front',
  order: 30,
  icon: Camera,
  titleKey: 'tests.camera-front.title',
  descriptionKey: 'tests.camera-front.description',
  component: () => import('./CameraFrontTest.vue'),
  isSupported: () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia,
  capability: 'camera',
  category: 'av',
  // M2: the front camera is part of the phone and tablet check; it has no
  // desktop key, so it never appears on a computer.
  profiles: {
    phone: 'flow',
    tablet: 'flow',
  },
  profileOrder: {
    phone: 30,
    tablet: 30,
  },
  estimatedSeconds: 20,
}

export default module
