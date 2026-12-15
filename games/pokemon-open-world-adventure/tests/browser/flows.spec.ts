import { test, expect } from '@playwright/test';

test('switching feedback, six-slot wheel, panels and save/reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.addInitScript(() => localStorage.setItem('pw_settings', JSON.stringify({ quality: 'low', master: 0 })));
  await page.goto('/');
  await page.getByRole('button', { name: /New Adventure/i }).click();
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Charmander/i).first()).toBeVisible({ timeout: 30_000 });

  // Dismiss the new-game intro dialogue, then check TAB feedback.
  await expect(page.getByText(/Click \/ Space to continue/)).toBeVisible({ timeout: 30_000 });
  for (let i = 0; i < 5; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(180); }
  await expect(page.getByText(/Click \/ Space to continue/)).toHaveCount(0, { timeout: 8_000 });

  // Hold TAB: six slots are rendered, locked originals are labelled.
  await page.keyboard.down('Tab');
  await expect(page.getByText(/Move mouse/i).first()).toBeVisible({ timeout: 8_000 });
  await expect(page.getByText(/Not yet found/).first()).toBeVisible({ timeout: 8_000 });
  await expect(page.getByText(/Empty Slot/).first()).toBeVisible({ timeout: 8_000 });
  await page.keyboard.up('Tab');

  // Powers and map panels open from the keyboard.
  await page.keyboard.press('KeyL');
  await expect(page.getByText('Powers & Discoveries')).toBeVisible({ timeout: 8_000 });
  await expect(page.getByText(/UNDERGROUND/).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Powers & Discoveries')).toHaveCount(0);
  await page.keyboard.press('KeyM');
  await expect(page.getByText('World Map')).toBeVisible({ timeout: 8_000 });
  await page.keyboard.press('Escape');

  // Save, reload, continue: progression survives.
  await page.keyboard.press('Escape');
  await expect(page.getByText('Paused')).toBeVisible({ timeout: 8_000 });
  await page.getByRole('button', { name: /Save Game/i }).click();
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.getByRole('button', { name: /Continue/i })).toBeEnabled({ timeout: 15_000 });
  await page.getByRole('button', { name: /Continue/i }).click();
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Charmander/i).first()).toBeVisible({ timeout: 30_000 });

  console.log('FLOW_BROWSER_ERRORS=' + JSON.stringify(errors));
  expect(errors.filter((e) => !/WebGL|GPU|SwiftShader|deprecated/i.test(e))).toEqual([]);
});
