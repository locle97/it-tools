import { ImageMagick, MagickFormat, initializeImageMagick } from '@imagemagick/magick-wasm';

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

let initPromise: Promise<void> | undefined;

// Initializes ImageMagick exactly once, fetching the wasm binary copied into
// public/ (served under Vite's BASE_URL). The promise is cached so repeated
// conversions reuse the same initialized runtime.
async function ensureInitialized(): Promise<void> {
  if (!initPromise) {
    const wasmLocation = new URL(`${import.meta.env.BASE_URL}magick.wasm`, window.location.origin);
    initPromise = initializeImageMagick(wasmLocation);
  }

  return initPromise;
}

export async function convertImage({ file, format }: { file: File; format: string }): Promise<{ bytes: Uint8Array; blob: Blob }> {
  const magickFormat = MagickFormat[format as keyof typeof MagickFormat];

  if (!magickFormat) {
    throw new Error(`Unsupported format: ${format}`);
  }

  await ensureInitialized();

  const inputBytes = new Uint8Array(await file.arrayBuffer());

  const bytes = await new Promise<Uint8Array>((resolve, reject) => {
    try {
      ImageMagick.read(inputBytes, (image) => {
        image.write(magickFormat, data => resolve(data));
      });
    }
    catch (error) {
      reject(error);
    }
  });

  const blob = new Blob([bytes], { type: getMimeTypeForFormat(format) });

  return { bytes, blob };
}
