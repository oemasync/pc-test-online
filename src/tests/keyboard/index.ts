import type { TestModule } from '@/core/types'
import { Keyboard } from 'lucide-vue-next'
// Eager: buffers keys pressed before the lazy component chunk is live.
import './early-keys'
// Warm the component chunk at boot: the route is lazy (the module contract
// wants a loader), but a key typed the moment the page appears must not find a
// cold chunk. The import stays lazy; this only starts the fetch early.
void import('./KeyboardTest.vue')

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
