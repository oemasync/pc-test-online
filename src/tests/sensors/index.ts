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
  // M2: the phone/tablet flow order. The target order is display 10,
  // touch 20, camera-front 30, camera-back 35, flashlight 37,
  // microphone 40, speakers 45, sensors 50, vibration 60, location 70,
  // nfc 80, battery 90 — the cameras lane sets the rest, so 50 puts
  // motion right after speakers with no real tie once both land.
  profileOrder: {
    phone: 50,
    tablet: 50,
  },
  estimatedSeconds: 30,
}

export default module
