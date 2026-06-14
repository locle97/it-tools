import { test, expect } from '@playwright/test';

test.describe('Tool - Image converter', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/image-converter');
  });

  test('Has correct title', async ({ page }) => {
    await expect(page).toHaveTitle('Image converter - IT Tools');
  });

  test('', async ({ page }) => {

  });
});