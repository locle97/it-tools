import { describe, expect, it, vi } from 'vitest';

import { convertImage, getMimeTypeForFormat, outputFormats } from './image-converter.service';

// The real module loads a large WASM binary that cannot run in the Node/jsdom
// test environment, so we replace it with a deterministic mock.
vi.mock('@imagemagick/magick-wasm', () => ({
  initializeImageMagick: vi.fn().mockResolvedValue(undefined),
  ImageMagick: {
    read: (_bytes: Uint8Array, callback: (image: { write: (format: string, cb: (data: Uint8Array) => void) => void }) => void) =>
      callback({
        write: (_format: string, writeCallback: (data: Uint8Array) => void) => writeCallback(new Uint8Array([1, 2, 3])),
      }),
  },
  MagickFormat: { Png: 'Png', Jpeg: 'Jpeg', Webp: 'Webp', Avif: 'Avif', Gif: 'Gif', Bmp: 'Bmp', Tiff: 'Tiff', Ico: 'Ico' },
}));

describe('image-converter.service', () => {
  describe('outputFormats', () => {
    it('exposes label/value options for the format selector', () => {
      expect(outputFormats).toContainEqual({ label: 'PNG', value: 'Png' });
      expect(outputFormats).toContainEqual({ label: 'WebP', value: 'Webp' });
      expect(outputFormats.length).toBeGreaterThanOrEqual(8);
    });
  });

  describe('getMimeTypeForFormat', () => {
    it('maps known ImageMagick formats to MIME types', () => {
      expect(getMimeTypeForFormat('Png')).toBe('image/png');
      expect(getMimeTypeForFormat('Jpeg')).toBe('image/jpeg');
      expect(getMimeTypeForFormat('Webp')).toBe('image/webp');
      expect(getMimeTypeForFormat('Ico')).toBe('image/x-icon');
    });

    it('falls back to a generic binary type for unknown formats', () => {
      expect(getMimeTypeForFormat('Nope')).toBe('application/octet-stream');
    });
  });

  describe('convertImage', () => {
    function makeFile() {
      const bytes = new Uint8Array([0xFF, 0xD8, 0xFF]);
      const file = new File([bytes], 'photo.jpg', { type: 'image/jpeg' });
      // jsdom's File does not implement arrayBuffer(); the production code uses
      // the standard browser API, so provide it here for the test environment.
      Object.assign(file, { arrayBuffer: async () => bytes.buffer });
      return file;
    }

    it('returns converted bytes and a typed Blob for a supported format', async () => {
      const { bytes, blob } = await convertImage({ file: makeFile(), format: 'Png' });

      expect(Array.from(bytes)).toEqual([1, 2, 3]);
      expect(blob).toBeInstanceOf(Blob);
      expect(blob.type).toBe('image/png');
    });

    it('throws for an unsupported format', async () => {
      await expect(convertImage({ file: makeFile(), format: 'NOPE' })).rejects.toThrow('Unsupported format: NOPE');
    });
  });
});
