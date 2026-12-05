import type { TestModule } from '@/core/types'
import { Cpu } from 'lucide-vue-next'

const module: TestModule = {
  id: 'system',
  order: 30,
  icon: Cpu,
  titleKey: 'tests.system.title',
  descriptionKey: 'tests.system.description',
  component: () => import('./SystemTest.vue'),
  // U4: an optional extra: not in the main flow, Start full check, progress or
  // health score. It is still shown, measured and reported.
  category: 'extras',
  estimatedSeconds: 15,
}

export default module
