import { FileExport } from '@vicons/tabler';
import { defineTool } from '../tool';
import { translate } from '@/plugins/i18n.plugin';

export const tool = defineTool({
  name: translate('tools.images-to-pdf.title'),
  path: '/images-to-pdf',
  description: translate('tools.images-to-pdf.description'),
  keywords: ['image', 'images', 'pdf', 'merge', 'combine', 'concat', 'convert', 'jpg', 'jpeg', 'png', 'webp', 'photo', 'scan'],
  component: () => import('./images-to-pdf.vue'),
  icon: FileExport,
  createdAt: new Date('2026-12-12'),
});
