import type { TestModule } from '@/core/types'
import { Keyboard } from 'lucide-vue-next'

const module: TestModule = {
  id: 'keyboard',
  order: 10,
  icon: Keyboard,
  titleKey: 'tests.keyboard.title',
  descriptionKey: 'tests.keyboard.description',
  component: () => import('./KeyboardTest.vue'),
  category: 'input',
  estimatedSeconds: 45,
}

export default module
