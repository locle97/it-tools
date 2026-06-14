import { ArrowsShuffle } from '@vicons/tabler';
import { defineTool } from '../tool';

export const tool = defineTool({
  name: 'Image converter',
  path: '/image-converter',
  description: '',
  keywords: ['image', 'converter'],
  component: () => import('./image-converter.vue'),
  icon: ArrowsShuffle,
  createdAt: new Date('2026-06-14'),
});