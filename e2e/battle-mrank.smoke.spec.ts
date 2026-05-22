import { test, expect } from '@playwright/test';

test('battle-mrank: loads and navigates', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle('Battle m-Rank Arena');
  await expect(page.getByText('Battle m-Rank Arena')).toBeVisible();

  await page.getByRole('link', { name: 'Manual import' }).click();
  await expect(page).toHaveURL(/#\/import/);
  await expect(page.locator('input[type="file"][accept=".zip"]')).toBeVisible();
});
