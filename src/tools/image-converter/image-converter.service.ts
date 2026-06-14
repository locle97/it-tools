import { ImageMagick, MagickFormat, MagickGeometry, initializeImageMagick } from '@imagemagick/magick-wasm';

export interface ConvertImageOptions {
  file: File
  format: string
  // Compression quality 1-100; mainly affects lossy formats (JPEG/WebP/AVIF).
  quality?: number
  // Optional target dimensions in pixels. Resizing preserves the aspect ratio.
  width?: number
  height?: number
}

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

// Builds an ImageMagick geometry string from optional width/height. Returns
// undefined when neither is a positive number (so no resize happens). Omitting
// one dimension (e.g. "800x" or "x600") lets ImageMagick preserve the aspect
// ratio; providing both (e.g. "800x600") fits the image within that box while
// still preserving the aspect ratio.
export function buildResizeGeometry({ width, height }: { width?: number; height?: number }): string | undefined {
  const hasWidth = typeof width === 'number' && width > 0;
  const hasHeight = typeof height === 'number' && height > 0;

  if (!hasWidth && !hasHeight) {
    return undefined;
  }

  return `${hasWidth ? width : ''}x${hasHeight ? height : ''}`;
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

export async function convertImage({ file, format, quality, width, height }: ConvertImageOptions): Promise<{ bytes: Uint8Array; blob: Blob }> {
  const magickFormat = MagickFormat[format as keyof typeof MagickFormat];

  if (!magickFormat) {
    throw new Error(`Unsupported format: ${format}`);
  }

  await ensureInitialized();

  const inputBytes = new Uint8Array(await file.arrayBuffer());
  const resizeGeometry = buildResizeGeometry({ width, height });

  const bytes = await new Promise<Uint8Array>((resolve, reject) => {
    try {
      ImageMagick.read(inputBytes, (image) => {
        if (typeof quality === 'number') {
          image.quality = quality;
        }

        if (resizeGeometry) {
          image.resize(new MagickGeometry(resizeGeometry));
        }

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
