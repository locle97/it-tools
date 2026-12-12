import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

// Minimal valid PNG files of different sizes, so each PDF page can be told apart by its dimensions.
const PNG_2X3 = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAAE0lEQVR4nGP8z8DAwMDAxIBMAQAUQAEF3SN5DgAAAABJRU5ErkJggg==';
const PNG_1X1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';

test.describe('Tool - Images to PDF', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/images-to-pdf');
  });

  test('Has correct title', async ({ page }) => {
    await expect(page).toHaveTitle('Images to PDF - IT Tools');
  });

  test('Creates a PDF whose pages follow the chosen image order', async ({ page }) => {
    await page.locator('input[type=file]').setInputFiles([
      { name: 'first.png', mimeType: 'image/png', buffer: Buffer.from(PNG_2X3, 'base64') },
      { name: 'second.png', mimeType: 'image/png', buffer: Buffer.from(PNG_1X1, 'base64') },
    ]);

    const rows = page.getByTestId('image-row');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('first.png');

    await rows.nth(1).getByLabel('Move up').click();
    await expect(rows.nth(0)).toContainText('second.png');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Create PDF' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('images.pdf');

    const path = await download.path();
    const pdf = await PDFDocument.load(await readFile(path!));
    expect(pdf.getPages().map(p => [p.getWidth(), p.getHeight()])).toEqual([[1, 1], [2, 3]]);
  });
});
