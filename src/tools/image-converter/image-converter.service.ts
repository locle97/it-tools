export const outputFormats = [
  { label: 'PNG', value: 'Png' },
  { label: 'JPEG', value: 'Jpeg' },
  { label: 'WebP', value: 'Webp' },
  { label: 'AVIF', value: 'Avif' },
  { label: 'GIF', value: 'Gif' },
  { label: 'BMP', value: 'Bmp' },
  { label: 'TIFF', value: 'Tiff' },
  { label: 'ICO', value: 'Ico' },
];

const mimeTypeByFormat: Record<string, string> = {
  Png: 'image/png',
  Jpeg: 'image/jpeg',
  Webp: 'image/webp',
  Avif: 'image/avif',
  Gif: 'image/gif',
  Bmp: 'image/bmp',
  Tiff: 'image/tiff',
  Ico: 'image/x-icon',
};

export function getMimeTypeForFormat(format: string): string {
  return mimeTypeByFormat[format] ?? 'application/octet-stream';
}
