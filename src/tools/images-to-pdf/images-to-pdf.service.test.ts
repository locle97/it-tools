import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { computePageLayout, createPdfFromImages, defaultPdfOptions, detectImageKind, getJpegOrientation } from './images-to-pdf.service';

function fromBase64(value: string): Uint8Array {
  return Uint8Array.from(atob(value), char => char.charCodeAt(0));
}

// 2x3 red PNG
const PNG_2X3 = fromBase64('iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAAE0lEQVR4nGP8z8DAwMDAxIBMAQAUQAEF3SN5DgAAAABJRU5ErkJggg==');
// 4x2 blue JPEG, no EXIF
const JPEG_4X2 = fromBase64('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAACAAQDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDjaKKK+8OU/9k=');
// 4x2 green JPEG with EXIF orientation 6 (rotate 90° CW)
const JPEG_4X2_ROTATED = fromBase64('/9j/4AAQSkZJRgABAQAAAQABAAD/4QAiRXhpZgAATU0AKgAAAAgAAQESAAMAAAABAAYAAAAAAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAACAAQDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwC3RRRXy58af//Z');

describe('images-to-pdf.service', () => {
  describe('detectImageKind', () => {
    it('recognises PNG and JPEG by their signatures', () => {
      expect(detectImageKind(PNG_2X3)).toBe('png');
      expect(detectImageKind(JPEG_4X2)).toBe('jpeg');
    });

    it('returns other for unknown bytes', () => {
      expect(detectImageKind(new Uint8Array([0x52, 0x49, 0x46, 0x46]))).toBe('other');
      expect(detectImageKind(new Uint8Array())).toBe('other');
    });
  });

  describe('getJpegOrientation', () => {
    it('defaults to 1 without EXIF data', () => {
      expect(getJpegOrientation(JPEG_4X2)).toBe(1);
    });

    it('reads the EXIF orientation tag', () => {
      expect(getJpegOrientation(JPEG_4X2_ROTATED)).toBe(6);
    });

    it('returns 1 for non-JPEG or truncated input', () => {
      expect(getJpegOrientation(PNG_2X3)).toBe(1);
      expect(getJpegOrientation(JPEG_4X2_ROTATED.slice(0, 30))).toBe(1);
    });
  });

  describe('computePageLayout', () => {
    it('sizes the page to the image in fit mode, adding the margin', () => {
      expect(computePageLayout({ imageWidth: 100, imageHeight: 50, options: { pageSize: 'fit', orientation: 'auto', margin: 10 } }))
        .toEqual({ pageWidth: 120, pageHeight: 70, x: 10, y: 10, width: 100, height: 50 });
    });

    it('picks landscape A4 for wide images in auto orientation and scales to fit', () => {
      const layout = computePageLayout({ imageWidth: 2000, imageHeight: 1000, options: { pageSize: 'a4', orientation: 'auto', margin: 0 } });
      expect(layout.pageWidth).toBe(841.89);
      expect(layout.pageHeight).toBe(595.28);
      expect(layout.width).toBeCloseTo(841.89);
      expect(layout.height).toBeCloseTo(420.945);
      expect(layout.x).toBeCloseTo(0);
      expect(layout.y).toBeCloseTo((595.28 - 420.945) / 2);
    });

    it('respects a forced orientation', () => {
      const layout = computePageLayout({ imageWidth: 2000, imageHeight: 1000, options: { pageSize: 'letter', orientation: 'portrait', margin: 36 } });
      expect(layout.pageWidth).toBe(612);
      expect(layout.pageHeight).toBe(792);
      expect(layout.width).toBeCloseTo(540);
      expect(layout.height).toBeCloseTo(270);
    });

    it('does not upscale small images and centers them', () => {
      expect(computePageLayout({ imageWidth: 100, imageHeight: 100, options: { pageSize: 'letter', orientation: 'auto', margin: 0 } }))
        .toEqual({ pageWidth: 612, pageHeight: 792, x: 256, y: 346, width: 100, height: 100 });
    });
  });

  describe('createPdfFromImages', () => {
    it('creates one page per image, in input order', async () => {
      const bytes = await createPdfFromImages([
        { bytes: JPEG_4X2, kind: 'jpeg' },
        { bytes: PNG_2X3, kind: 'png' },
        { bytes: JPEG_4X2, kind: 'jpeg' },
      ], defaultPdfOptions);

      const pdf = await PDFDocument.load(bytes);
      const sizes = pdf.getPages().map(page => [page.getWidth(), page.getHeight()]);
      expect(sizes).toEqual([[4, 2], [2, 3], [4, 2]]);
    });

    it('does not stamp a producer or creator in the metadata', async () => {
      const pdf = await PDFDocument.load(await createPdfFromImages([{ bytes: PNG_2X3, kind: 'png' }]), { updateMetadata: false });
      expect(pdf.getProducer() ?? '').toBe('');
      expect(pdf.getCreator() ?? '').toBe('');
    });

    it('rejects an empty list', async () => {
      await expect(createPdfFromImages([])).rejects.toThrow();
    });
  });
});
