import { test, expect } from '@playwright/test';

test('home page renders and a new game boots into the world', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.addInitScript(() => localStorage.setItem('pw_settings', JSON.stringify({ quality: 'low', master: 0 })));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /POK/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /New Adventure/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Continue/i })).toBeDisabled();

  await page.getByRole('button', { name: /New Adventure/i }).click();

  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Charmander/i).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/HP/i).first()).toBeVisible();
  await expect(page.getByText(/Switch/i).first()).toBeVisible();

  await page.keyboard.press('KeyC');
  await expect(page.getByText('Team & Sanctuary')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(/Permanent slot 2/).first()).toBeVisible();
  await expect(page.getByText(/Not yet found/).first()).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.getByText('Team & Sanctuary')).toHaveCount(0, { timeout: 10_000 });

  console.log('BROWSER_ERRORS=' + JSON.stringify(errors));
  expect(errors.filter((e) => !/WebGL|GPU|SwiftShader|deprecated/i.test(e))).toEqual([]);
});
