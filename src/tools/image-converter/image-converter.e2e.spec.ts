import { expect, test } from '@playwright/test';

test.describe('Tool - Image converter', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/image-converter');
  });

  test('Has correct title', async ({ page }) => {
    await expect(page).toHaveTitle('Image converter - IT Tools');
  });

  test('Shows the upload dropzone and the format selector', async ({ page }) => {
    await expect(page.getByText('Drag and drop an image here, or click to select a file')).toBeVisible();
    await expect(page.getByText('Output format')).toBeVisible();
  });
});
