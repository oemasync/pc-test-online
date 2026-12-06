import type { TestModule } from '@/core/types'
import { Gauge } from 'lucide-vue-next'
import { MODE_SECONDS } from './logic'

const module: TestModule = {
  id: 'benchmark',
  order: 90,
  icon: Gauge,
  titleKey: 'tests.benchmark.title',
  descriptionKey: 'tests.benchmark.description',
  component: () => import('./BenchmarkTest.vue'),
  capability: 'workers',
  category: 'performance',
  // M1: where this module belongs per device profile. A missing key
  // means it is not shown in that profile at all.
  profiles: {
    desktop: 'flow',
    phone: 'extra',
    tablet: 'extra',
  },
  // The shell's duration chip is static, so it quotes the default (Quick)
  // mode rather than a number that contradicts the in-page copy.
  profileOrder: {
    phone: 90,
    tablet: 100,
  },
  estimatedSeconds: MODE_SECONDS.quick,
}

export default module
