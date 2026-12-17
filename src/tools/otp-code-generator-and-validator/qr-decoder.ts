import jsQR from 'jsqr';

export { decodeQrCodeFromImageData, decodeQrCodeFromBlob, decodeQrCodeFromVideo };

interface RgbaImage {
  data: Uint8ClampedArray
  width: number
  height: number
}

// Large photos are scaled down before decoding: jsQR is slow on huge bitmaps and does not need them
const MAX_DECODE_SIZE = 1024;

function decodeQrCodeFromImageData(image: RgbaImage): string | null {
  const result = jsQR(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' });

  return result?.data ?? null;
}

function drawToImageData(source: CanvasImageSource, sourceWidth: number, sourceHeight: number, canvas = document.createElement('canvas')) {
  const scale = Math.min(1, MAX_DECODE_SIZE / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));

  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    throw new Error('Canvas is not supported in this browser');
  }

  // White background so transparent QR images (black modules on transparent) stay readable
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(source, 0, 0, width, height);

  return context.getImageData(0, 0, width, height);
}

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();

    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('This file could not be read as an image'));
    };
    image.src = url;
  });
}

async function decodeQrCodeFromBlob(blob: Blob): Promise<string | null> {
  const image = await loadImage(blob);
  const imageData = drawToImageData(image, image.naturalWidth, image.naturalHeight);

  return decodeQrCodeFromImageData(imageData);
}

function decodeQrCodeFromVideo(video: HTMLVideoElement, canvas: HTMLCanvasElement): string | null {
  if (video.readyState < video.HAVE_CURRENT_DATA || video.videoWidth === 0) {
    return null;
  }

  const imageData = drawToImageData(video, video.videoWidth, video.videoHeight, canvas);

  return decodeQrCodeFromImageData(imageData);
}
