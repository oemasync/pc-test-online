import type { TestModule } from '@/core/types'
import { Flashlight } from 'lucide-vue-next'

const module: TestModule = {
  id: 'flashlight',
  order: 37,
  icon: Flashlight,
  titleKey: 'tests.flashlight.title',
  descriptionKey: 'tests.flashlight.description',
  component: () => import('./FlashlightTest.vue'),
  // A torch needs a video track, so the browser must expose getUserMedia. The
  // runtime torch capability is a separate, per-track question handled inside
  // the component (Unavailable, never an error).
  isSupported: () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia,
  capability: 'camera',
  category: 'av',
  // M2: the flashlight is part of the phone and tablet check; no desktop key.
  profiles: {
    phone: 'flow',
    tablet: 'flow',
  },
  profileOrder: {
    phone: 37,
    tablet: 37,
  },
  estimatedSeconds: 15,
}

export default module
