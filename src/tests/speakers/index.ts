import type { TestModule } from '@/core/types';
import { Volume2 } from 'lucide-vue-next';

const module: TestModule = {
    id: 'speakers',
    order: 20,
    icon: Volume2,
    titleKey: 'tests.speakers.title',
    descriptionKey: 'tests.speakers.description',
    component: () => import('./SpeakersTest.vue'),
    isSupported: () => typeof window !== 'undefined' && typeof window.AudioContext !== 'undefined',
    capability: 'audioOutput',
    category: 'av',
    estimatedSeconds: 60,
};

export default module;
