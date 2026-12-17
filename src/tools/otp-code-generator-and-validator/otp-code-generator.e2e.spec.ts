import { Buffer } from 'node:buffer';
import { type Page, expect, test } from '@playwright/test';
import QRCode from 'qrcode';

test.describe('Tool - OTP code generator', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      Date.now = () => 1609477200000; // Jan 1, 2021
    });
    await page.goto('/otp-generator');
  });

  test('Has title', async ({ page }) => {
    await expect(page).toHaveTitle('OTP code generator - IT Tools');
  });

  test('Secret hexa value is computed from provided secret', async ({ page }) => {
    await page.getByPlaceholder('Paste your TOTP secret...').fill('ITTOOLS');

    const secretInHex = await page.getByPlaceholder('Secret in hex will be displayed here').inputValue();

    expect(secretInHex).toEqual('44e6e72e02');
  });

  test('OTP a generated from the provided secret', async ({ page }) => {
    await page.getByPlaceholder('Paste your TOTP secret...').fill('ITTOOLS');

    const previousOtp = await page.getByTestId('previous-otp').innerText();
    const currentOtp = await page.getByTestId('current-otp').innerText();
    const nextOtp = await page.getByTestId('next-otp').innerText();

    expect(previousOtp.trim()).toEqual('028034');
    expect(currentOtp.trim()).toEqual('162195');
    expect(nextOtp.trim()).toEqual('452815');
  });

  test('You can generate a new random secret', async ({ page }) => {
    const initialSecret = await page.getByPlaceholder('Paste your TOTP secret...').inputValue();
    await page
      .locator('div')
      .filter({ hasText: /^Secret$/ })
      .getByRole('button')
      .click();

    const newSecret = await page.getByPlaceholder('Paste your TOTP secret...').inputValue();

    expect(newSecret).not.toEqual(initialSecret);
  });

  const keyUri = 'otpauth://totp/ACME:alice?secret=JBSWY3DPEHPK3PXP&issuer=ACME&algorithm=SHA256&digits=8&period=60';

  async function expectImportedKeyUri(page: Page) {
    await expect(page.getByTestId('qr-import-status')).toHaveText('Imported ACME / alice.');
    await expect(page.getByPlaceholder('Paste your TOTP secret...')).toHaveValue('JBSWY3DPEHPK3PXP');
    await expect(page.getByPlaceholder('Issuer...')).toHaveValue('ACME');
    await expect(page.getByPlaceholder('Account...')).toHaveValue('alice');

    expect((await page.getByTestId('previous-otp').innerText()).trim()).toEqual('43979736');
    expect((await page.getByTestId('current-otp').innerText()).trim()).toEqual('93268669');
    expect((await page.getByTestId('next-otp').innerText()).trim()).toEqual('25988736');
  }

  test('An otpauth:// URI pasted in the secret field is imported', async ({ page }) => {
    await page.getByPlaceholder('Paste your TOTP secret...').fill(keyUri);

    await expectImportedKeyUri(page);
  });

  test('A QR code image can be uploaded to import the secret', async ({ page }) => {
    const buffer = await QRCode.toBuffer(keyUri, { width: 300 });

    await page.locator('input[type=file]').setInputFiles({ name: 'qr.png', mimeType: 'image/png', buffer });

    await expectImportedKeyUri(page);
  });

  test('An image without a QR code shows an error', async ({ page }) => {
    // A 1x1 PNG
    const blankPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');

    await page.locator('input[type=file]').setInputFiles({ name: 'blank.png', mimeType: 'image/png', buffer: blankPng });

    await expect(page.getByTestId('qr-import-status')).toHaveText('No QR code was found in this image.');
  });
});
