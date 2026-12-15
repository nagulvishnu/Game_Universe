import { test, expect, type Page } from '@playwright/test';

async function boot(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript(() => localStorage.setItem('pw_settings', JSON.stringify({ quality: 'low', master: 0 })));
  await page.goto('/');
  await page.getByRole('button', { name: /New Adventure/i }).click();
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30_000 });
  // Intro is scheduled after scene startup; do not race it by checking count once.
  await expect(page.getByText(/Click \/ Space to continue/)).toBeVisible({ timeout: 15000 });
  await page.evaluate(() => { const t = (window as any).__TEST__; while (t.game.dialogue) t.game.advance(); });
  return errors;
}

async function nearNpc(page: Page, id: string, x: number, z: number) {
  await page.evaluate(([px, pz]) => (window as any).__TEST__.teleport(px, pz), [x, z]);
  await expect.poll(async () => page.evaluate((npcId) => {
    const T = (window as any).__TEST__;
    const e = T.rt.ents.find((x: any) => x.npcId === npcId);
    if (e) T.teleport(e.pos.x, e.pos.z + 2);
    return !!e;
  }, id), { timeout: 30000 }).toBe(true);
  await page.waitForTimeout(250);
}

test('shop purchase changes coins and inventory once', async ({ page }) => {
  const errors = await boot(page);
  await nearNpc(page, 'clerk:brookside', -60, 235);
  await page.keyboard.press('KeyQ');
  await expect(page.getByText('Poké Mart')).toBeVisible({ timeout: 10_000 });
  const before = await page.evaluate(() => ({ coins: (window as any).__TEST__.game.coins, potion: (window as any).__TEST__.game.inv.potion ?? 0 }));
  await page.getByRole('button', { name: '30 coins' }).click();
  const after = await page.evaluate(() => ({ coins: (window as any).__TEST__.game.coins, potion: (window as any).__TEST__.game.inv.potion ?? 0 }));
  expect(after.coins).toBe(before.coins - 30);
  expect(after.potion).toBe(before.potion + 1);
  await page.keyboard.press('Escape');
  expect(errors.filter((e) => !/WebGL|GPU|SwiftShader|deprecated/i.test(e))).toEqual([]);
});

test('Pokémon Center heals the active team', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => {
    const T = (window as any).__TEST__;
    T.setHp(T.game.activeUid, 5);
  });
  const low = await page.evaluate(() => (window as any).__TEST__.game.mons[(window as any).__TEST__.game.activeUid].hp);
  expect(low).toBeGreaterThanOrEqual(5);
  expect(low).toBeLessThan(6); // Passive regeneration can tick between browser evaluations.
  await nearNpc(page, 'nurse:brookside_0', -60, 235);
  await page.keyboard.press('KeyQ');
  await expect(page.getByText(/fully healed/i).first()).toBeVisible({ timeout: 10_000 });
  const healed = await page.evaluate(() => {
    const T = (window as any).__TEST__;
    return T.game.mons[T.game.activeUid].hp > 5;
  });
  expect(healed).toBe(true);
  expect(errors.filter((e) => !/WebGL|GPU|SwiftShader|deprecated/i.test(e))).toEqual([]);
});

test('enterable interior loads and exits safely', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => (window as any).__TEST__.teleport(-60, 235));
  await expect.poll(() => page.evaluate(() => (window as any).__TEST__.game.prompt)).toContain('Enter Brookside Pokémon Center');
  await page.keyboard.press('KeyQ');
  await expect.poll(async () => page.evaluate(() => !!(window as any).__TEST__.game.interior)).toBe(true);
  await expect(page.getByText('Brookside Pokémon Center').first()).toBeVisible({ timeout: 10_000 });
  await page.evaluate(() => {
    const T = (window as any).__TEST__;
    const i = 400; T.teleport(i - 16, 900, -38.8);
  });
  await page.waitForTimeout(400);
  await page.keyboard.press('KeyQ');
  await expect.poll(async () => page.evaluate(() => (window as any).__TEST__.game.interior)).toBe(null);
  expect(errors.filter((e) => !/WebGL|GPU|SwiftShader|deprecated/i.test(e))).toEqual([]);
});

test('fishing produces a real catch and persists after reload', async ({ page }) => {
  const errors = await boot(page);
  const before = await page.evaluate(() => ({ coins: (window as any).__TEST__.game.coins, residents: (window as any).__TEST__.game.residents.length, dex: Object.keys((window as any).__TEST__.game.dex).length }));
  await page.evaluate(() => (window as any).__TEST__.teleport(170, 70));
  await page.waitForTimeout(500);
  await page.keyboard.press('KeyQ');
  await expect(page.getByText(/Fishing\.\.\./i).first()).toBeVisible({ timeout: 10_000 });
  await page.evaluate(() => { const f = (window as any).__TEST__.rt.fishing; if (f) f.biteAt = 0.05; });
  await expect(page.getByText(/BITE! Press Q/i).first()).toBeVisible({ timeout: 25_000 });
  await page.keyboard.press('KeyQ');
  await expect(page.getByText(/Caught|Rare catch/i).first()).toBeVisible({ timeout: 10_000 });
  const after = await page.evaluate(() => ({ coins: (window as any).__TEST__.game.coins, residents: (window as any).__TEST__.game.residents.length, dex: Object.keys((window as any).__TEST__.game.dex).length }));
  expect(after.coins).toBeGreaterThan(before.coins);
  expect(after.residents).toBeGreaterThan(before.residents);
  expect(after.dex).toBeGreaterThanOrEqual(before.dex);

  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Save Game/i }).click();
  await page.waitForTimeout(500);
  await page.reload();
  await page.getByRole('button', { name: /Continue/i }).click();
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30_000 });
  const reloaded = await page.evaluate(() => (window as any).__TEST__.game.residents.length);
  expect(reloaded).toBe(after.residents);
  expect(errors.filter((e) => !/WebGL|GPU|SwiftShader|deprecated/i.test(e))).toEqual([]);
});
