import QRCode from 'qrcode';
import { describe, expect, it } from 'vitest';
import { decodeQrCodeFromImageData } from './qr-decoder';

function renderQrCode(text: string, { scale = 4, margin = 4, inverted = false } = {}) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const size = (modules.size + margin * 2) * scale;
  const data = new Uint8ClampedArray(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const moduleX = Math.floor(x / scale) - margin;
      const moduleY = Math.floor(y / scale) - margin;
      const isInside = moduleX >= 0 && moduleY >= 0 && moduleX < modules.size && moduleY < modules.size;
      const isDark = isInside && Boolean(modules.get(moduleY, moduleX));
      const value = isDark !== inverted ? 0 : 255;
      const offset = (y * size + x) * 4;

      data.set([value, value, value, 255], offset);
    }
  }

  return { data, width: size, height: size };
}

describe('qr-decoder', () => {
  const uri = 'otpauth://totp/ACME:alice?secret=JBSWY3DPEHPK3PXP&issuer=ACME&digits=8';

  it('decodes the text of a QR code', () => {
    expect(decodeQrCodeFromImageData(renderQrCode(uri))).to.eql(uri);
  });

  it('decodes inverted (light on dark) QR codes', () => {
    expect(decodeQrCodeFromImageData(renderQrCode(uri, { inverted: true }))).to.eql(uri);
  });

  it('returns null when there is no QR code', () => {
    const size = 64;
    const data = new Uint8ClampedArray(size * size * 4).fill(255);

    expect(decodeQrCodeFromImageData({ data, width: size, height: size })).to.eql(null);
  });
});
