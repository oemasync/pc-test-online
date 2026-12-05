import type { TestModule } from '@/core/types'
import { Compass } from 'lucide-vue-next'

const module: TestModule = {
  id: 'sensors',
  order: 40,
  icon: Compass,
  titleKey: 'tests.sensors.title',
  descriptionKey: 'tests.sensors.description',
  component: () => import('./SensorsTest.vue'),
  isSupported: () =>
    'DeviceOrientationEvent' in window ||
    'DeviceMotionEvent' in window ||
    'Accelerometer' in window,
  capability: 'motionSensors',
  // U4: an optional extra: not in the main flow, Start full check, progress or
  // health score. It is still shown, measured and reported.
  category: 'extras',
  estimatedSeconds: 30,
}

export default module
