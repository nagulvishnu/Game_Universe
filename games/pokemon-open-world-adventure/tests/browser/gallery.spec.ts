import { test, expect } from '@playwright/test';

test('partner gallery previews each model and animation without touching progress', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  const savedBefore = await page.evaluate(() => localStorage.getItem('pw_save_backup'));
  await page.getByRole('button', { name: 'Partner Gallery', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Partner Gallery', exact: true });
  await expect(dialog.locator('canvas')).toBeVisible();
  for (const name of ['Charmander', 'Torchic', 'Treecko', 'Froakie']) {
    const button = dialog.getByRole('button', { name, exact: true });
    await button.click(); await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.getByLabel(`${name} animated 3D model`)).toBeVisible();
  }
  for (const action of ['walk', 'run', 'attack', 'cast', 'sleep', 'idle']) {
    const button = dialog.getByRole('button', { name: action, exact: true });
    await button.click(); await expect(button).toHaveAttribute('aria-pressed', 'true');
  }
  await dialog.getByRole('button', { name: 'Pause animation', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Play animation', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Side', exact: true }).click();
  await dialog.getByRole('button', { name: 'Back', exact: true }).click();
  await page.keyboard.press('Escape'); await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('pw_save_backup'))).toBe(savedBefore);
  expect(errors).toEqual([]);
});
