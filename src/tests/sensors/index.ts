import type { TestModule } from '@/core/types'
import { Compass } from 'lucide-vue-next'

const module: TestModule = {
  id: 'sensors',
  order: 120,
  icon: Compass,
  titleKey: 'tests.sensors.title',
  descriptionKey: 'tests.sensors.description',
  component: () => import('./SensorsTest.vue'),
  isSupported: () =>
    'DeviceOrientationEvent' in window ||
    'DeviceMotionEvent' in window ||
    'Accelerometer' in window,
  capability: 'motionSensors',
  category: 'system',
  // M1: where this module belongs per device profile. A missing key
  // means it is not shown in that profile at all.
  profiles: {
    desktop: 'extra',
    phone: 'flow',
    tablet: 'flow',
  },
  // M2: the phone/tablet flow order. 50 puts motion right after the
  // microphone (40) and speakers (45), before vibration (60).
  profileOrder: {
    phone: 50,
    tablet: 50,
  },
  estimatedSeconds: 30,
}

export default module
