import type { TestModule } from '@/core/types'
import { Mouse } from 'lucide-vue-next'

const module: TestModule = {
  id: 'mouse',
  order: 20,
  icon: Mouse,
  titleKey: 'tests.mouse.title',
  descriptionKey: 'tests.mouse.description',
  component: () => import('./MouseTest.vue'),
  isSupported: () => typeof MouseEvent !== 'undefined',
  category: 'input',
  estimatedSeconds: 60,
}

export default module
