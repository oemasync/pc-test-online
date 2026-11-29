import type { TestModule } from '@/core/types';
import { Camera } from 'lucide-vue-next';

const module: TestModule = {
    id: 'webcam',
    order: 20,
    icon: Camera,
    titleKey: 'tests.webcam.title',
    descriptionKey: 'tests.webcam.description',
    component: () => import('./WebcamTest.vue'),
    isSupported: () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia,
    capability: 'camera',
    category: 'av',
    estimatedSeconds: 45,
};

export default module;
