import { test, expect } from '@playwright/test';

test("mimis-garden: loads and shows queue controls", async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle("Mimi's Garden");
  await expect(page.getByText("Mimi's Garden")).toBeVisible();

  await page.getByRole('link', { name: 'Queue' }).click();
  await expect(page.getByRole('button', { name: 'Start worker' })).toBeVisible();
});
