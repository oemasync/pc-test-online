import type { TestModule } from '@/core/types'
import { Hand } from 'lucide-vue-next'

const module: TestModule = {
  id: 'touch',
  order: 20,
  icon: Hand,
  titleKey: 'tests.touch.title',
  descriptionKey: 'tests.touch.description',
  isSupported: () => navigator.maxTouchPoints > 0,
  capability: 'touch',
  category: 'input',
  estimatedSeconds: 45,
  component: () => import('./TouchTest.vue'),
}

export default module
