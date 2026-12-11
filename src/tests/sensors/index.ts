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
  // M2: the phone/tablet flow order. The landed order is display 10,
  // touch 20, microphone 30, speakers 40, webcam 50, vibration 60,
  // location 70, battery 70, nfc 80. Sensors sits at 55: after the webcam
  // (50) and before vibration (60), so it holds a unique slot with no
  // tie-breaker deciding its place. (It previously tied the webcam at 50.)
  profileOrder: {
    phone: 55,
    tablet: 55,
  },
  estimatedSeconds: 30,
}

export default module
