import type { TestModule } from '@/core/types';
import { Mic } from 'lucide-vue-next';

const module: TestModule = {
    id: 'microphone',
    order: 20,
    icon: Mic,
    titleKey: 'tests.microphone.title',
    descriptionKey: 'tests.microphone.description',
    component: () => import('./MicrophoneTest.vue'),
    isSupported: () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia,
    capability: 'microphone',
    category: 'av',
    estimatedSeconds: 45,
};

export default module;
