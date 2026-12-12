import { PDFDocument } from 'pdf-lib';

export type PageSize = 'fit' | 'a4' | 'letter';
export type PageOrientation = 'auto' | 'portrait' | 'landscape';
export type EmbeddableImageKind = 'jpeg' | 'png';

export interface EmbeddableImage {
  bytes: Uint8Array
  kind: EmbeddableImageKind
}

export interface PdfOptions {
  pageSize: PageSize
  orientation: PageOrientation
  /** Margin around the image, in PDF points (1/72 inch). */
  margin: number
}

export interface PageLayout {
  pageWidth: number
  pageHeight: number
  x: number
  y: number
  width: number
  height: number
}

// Page dimensions in PDF points, portrait.
const PAGE_DIMENSIONS: Record<Exclude<PageSize, 'fit'>, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

export const defaultPdfOptions: PdfOptions = {
  pageSize: 'fit',
  orientation: 'auto',
  margin: 0,
};

export function detectImageKind(bytes: Uint8Array): EmbeddableImageKind | 'other' {
  if (bytes.length >= 3 && bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) {
    return 'jpeg';
  }
  if (
    bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47
    && bytes[4] === 0x0D && bytes[5] === 0x0A && bytes[6] === 0x1A && bytes[7] === 0x0A
  ) {
    return 'png';
  }
  return 'other';
}

/**
 * Reads the EXIF orientation tag (1-8) of a JPEG. Returns 1 (normal) when the
 * file has no EXIF data or the tag is missing.
 *
 * pdf-lib embeds JPEG bytes as-is and PDF viewers ignore EXIF, so a rotated
 * phone photo would show up sideways unless it is redrawn upright first.
 */
export function getJpegOrientation(bytes: Uint8Array): number {
  if (detectImageKind(bytes) !== 'jpeg') {
    return 1;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;

  while (offset + 4 <= view.byteLength) {
    if (view.getUint8(offset) !== 0xFF) {
      return 1;
    }
    const marker = view.getUint8(offset + 1);
    const segmentLength = view.getUint16(offset + 2);

    // Start of scan: no more metadata segments after this.
    if (marker === 0xDA) {
      return 1;
    }

    // APP1 segment carrying "Exif\0\0".
    if (marker === 0xE1 && offset + 10 <= view.byteLength && view.getUint32(offset + 4) === 0x45786966) {
      const tiffStart = offset + 10;
      if (tiffStart + 8 > view.byteLength) {
        return 1;
      }
      const littleEndian = view.getUint16(tiffStart) === 0x4949;
      const ifdOffset = tiffStart + view.getUint32(tiffStart + 4, littleEndian);
      if (ifdOffset + 2 > view.byteLength) {
        return 1;
      }
      const entryCount = view.getUint16(ifdOffset, littleEndian);

      for (let i = 0; i < entryCount; i++) {
        const entry = ifdOffset + 2 + i * 12;
        if (entry + 12 > view.byteLength) {
          return 1;
        }
        if (view.getUint16(entry, littleEndian) === 0x0112) {
          const value = view.getUint16(entry + 8, littleEndian);
          return value >= 1 && value <= 8 ? value : 1;
        }
      }
      return 1;
    }

    offset += 2 + segmentLength;
  }

  return 1;
}

export function computePageLayout({
  imageWidth,
  imageHeight,
  options,
}: {
  imageWidth: number
  imageHeight: number
  options: PdfOptions
}): PageLayout {
  const margin = Math.max(0, options.margin);

  if (options.pageSize === 'fit') {
    return {
      pageWidth: imageWidth + margin * 2,
      pageHeight: imageHeight + margin * 2,
      x: margin,
      y: margin,
      width: imageWidth,
      height: imageHeight,
    };
  }

  const [shortSide, longSide] = PAGE_DIMENSIONS[options.pageSize];
  const isLandscape = options.orientation === 'landscape'
    || (options.orientation === 'auto' && imageWidth > imageHeight);
  const pageWidth = isLandscape ? longSide : shortSide;
  const pageHeight = isLandscape ? shortSide : longSide;

  const availableWidth = Math.max(1, pageWidth - margin * 2);
  const availableHeight = Math.max(1, pageHeight - margin * 2);
  // Scale down to fit the printable area, never scale up small images.
  const scale = Math.min(availableWidth / imageWidth, availableHeight / imageHeight, 1);
  const width = imageWidth * scale;
  const height = imageHeight * scale;

  return {
    pageWidth,
    pageHeight,
    x: (pageWidth - width) / 2,
    y: (pageHeight - height) / 2,
    width,
    height,
  };
}

/**
 * Builds a PDF with one page per image, in the order given. Nothing but the
 * images is drawn on the pages: no watermark, header or footer.
 */
export async function createPdfFromImages(images: EmbeddableImage[], options: PdfOptions = defaultPdfOptions): Promise<Uint8Array> {
  if (images.length === 0) {
    throw new Error('At least one image is required');
  }

  const pdf = await PDFDocument.create();
  // pdf-lib stamps its own name in the metadata by default; keep it neutral.
  pdf.setProducer('');
  pdf.setCreator('');

  for (const image of images) {
    const embedded = image.kind === 'jpeg' ? await pdf.embedJpg(image.bytes) : await pdf.embedPng(image.bytes);
    const layout = computePageLayout({ imageWidth: embedded.width, imageHeight: embedded.height, options });
    const page = pdf.addPage([layout.pageWidth, layout.pageHeight]);
    page.drawImage(embedded, { x: layout.x, y: layout.y, width: layout.width, height: layout.height });
  }

  return pdf.save();
}

/**
 * Turns any browser-decodable image (PNG, JPEG, WebP, GIF, BMP, AVIF, SVG…)
 * into bytes pdf-lib can embed. PNG and upright JPEG files are passed through
 * untouched to keep their original quality; everything else is redrawn on a
 * canvas, which also applies the EXIF rotation.
 */
export async function toEmbeddableImage(file: Blob): Promise<EmbeddableImage> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = detectImageKind(bytes);

  if (kind === 'png' || (kind === 'jpeg' && getJpegOrientation(bytes) === 1)) {
    return { bytes, kind };
  }

  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Canvas is not supported in this browser');
    }
    context.drawImage(bitmap, 0, 0);

    // Keep photos as JPEG to avoid bloating the PDF; use PNG to keep transparency otherwise.
    const outputKind: EmbeddableImageKind = kind === 'jpeg' ? 'jpeg' : 'png';
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, `image/${outputKind}`, 0.95));
    if (!blob) {
      throw new Error('Could not encode image');
    }
    return { bytes: new Uint8Array(await blob.arrayBuffer()), kind: outputKind };
  }
  finally {
    bitmap.close();
  }
}
