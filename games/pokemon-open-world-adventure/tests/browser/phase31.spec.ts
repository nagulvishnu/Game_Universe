import { test, expect, type Page } from '@playwright/test';

async function boot(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript(() => localStorage.setItem('pw_settings', JSON.stringify({ quality: 'low', master: 0 })));
  await page.goto('/');
  await page.getByRole('button', { name: /New Adventure/i }).click();
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Click \/ Space to continue/)).toBeVisible({ timeout: 30_000 });
  for (let i = 0; i < 5; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(120); }
  await expect(page.getByText(/Click \/ Space to continue/)).toHaveCount(0);
  return errors;
}

const clean = (errors: string[]) => expect(errors.filter((e) => !/WebGL|GPU|SwiftShader|deprecated/i.test(e))).toEqual([]);

test('dive, discover an underwater zone, claim treasure and persist it', async ({ page }) => {
  const errors = await boot(page);
  const before = await page.evaluate(() => (window as any).__TEST__.game.coins);
  await page.keyboard.down('ControlLeft');
  await page.evaluate(() => (window as any).__TEST__.dive(-330, 900, -8));
  await expect.poll(async () => page.evaluate(() => (window as any).__TEST__.rt.underwaterZone)).toBe('u_deepblue');
  await expect(page.getByText(/Underwater/i).first()).toBeVisible({ timeout: 10_000 });
  const reefId = () => page.evaluate(() => {
    let id = ''; (window as any).__TEST__.rt.scene.traverse((o: any) => { if (o.isInstancedMesh && o.count === 36 && o.geometry.parameters?.height === 2.4) id = o.uuid; }); return id;
  });
  await expect.poll(reefId).not.toBe('');
  const reef = await reefId(); await page.waitForTimeout(1500);
  expect(await reefId()).toBe(reef); // HUD ticks must not recreate reef GPU resources.

  await page.evaluate(() => (window as any).__TEST__.dive(-315, 895, -8));
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyQ');
  await expect.poll(async () => page.evaluate(() => (window as any).__TEST__.flag('ut_u_deepblue'))).toBe(true);
  const after = await page.evaluate(() => (window as any).__TEST__.game.coins);
  expect(after).toBeGreaterThan(before);
  await page.keyboard.up('ControlLeft');

  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Save Game/i }).click();
  await page.waitForTimeout(400);
  await page.reload();
  await page.getByRole('button', { name: /Continue/i }).click();
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => page.evaluate(() => (window as any).__TEST__.flag('ut_u_deepblue'))).toBe(true);
  clean(errors);
});

test('ancient puzzle sequence grants a persistent reward', async ({ page }) => {
  const errors = await boot(page);
  const before = await page.evaluate(() => (window as any).__TEST__.game.inv.starShard ?? 0);
  await page.evaluate(async () => {
    const T = (window as any).__TEST__;
    await T.activatePuzzle('p_grove', 0);
    await T.activatePuzzle('p_grove', 1);
    await T.activatePuzzle('p_grove', 2);
  });
  await expect.poll(async () => page.evaluate(() => (window as any).__TEST__.flag('puzzle_p_grove'))).toBe(true);
  const after = await page.evaluate(() => (window as any).__TEST__.game.inv.starShard ?? 0);
  expect(after).toBeGreaterThanOrEqual(before + 4);
  clean(errors);
});

test('legendary encounter requires its condition and spawns a guardian', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => (window as any).__TEST__.encounter('l_verdantor'));
  await expect.poll(async () => page.evaluate(() => (window as any).__TEST__.flag('legend_seen_l_verdantor'))).toBeFalsy();
  await page.evaluate(() => {
    const T = (window as any).__TEST__;
    T.store.setState({ flags: { ...T.game.flags, puzzle_p_grove: true } });
  });
  await page.evaluate(() => (window as any).__TEST__.encounter('l_verdantor'));
  await expect.poll(async () => page.evaluate(() => (window as any).__TEST__.rt.ents.some((e: any) => e.bossId === 'verdantor'))).toBe(true);
  await expect.poll(async () => page.evaluate(() => (window as any).__TEST__.flag('legend_seen_l_verdantor'))).toBe(true);
  clean(errors);
});

test('battle challenge spawns an opponent and rewards victory once', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => (window as any).__TEST__.startChallenge('ch_brook'));
  await expect.poll(async () => page.evaluate(() => (window as any).__TEST__.rt.ents.some((e: any) => e.rid === 'challenge:ch_brook'))).toBe(true);
  await expect(page.getByText(/Challenge in progress/i).first()).toBeVisible({ timeout: 10_000 });
  const before = await page.evaluate(() => (window as any).__TEST__.game.coins);
  await page.evaluate(() => {
    const T = (window as any).__TEST__;
    const e = T.rt.ents.find((x: any) => x.rid === 'challenge:ch_brook');
    if (e) T.kill(e);
  });
  await expect.poll(async () => page.evaluate(() => (window as any).__TEST__.flag('challenge_ch_brook'))).toBe(true);
  const after = await page.evaluate(() => (window as any).__TEST__.game.coins);
  expect(after).toBeGreaterThan(before);
  clean(errors);
});
