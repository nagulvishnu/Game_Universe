import { test, expect, type Page } from '@playwright/test';

async function boot(page: Page) {
  await page.addInitScript(() => localStorage.setItem('pw_settings', JSON.stringify({ quality: 'low', master: 0 })));
  await page.goto('/');
  await page.getByRole('button', { name: /New Adventure/i }).click();
  await expect.poll(() => page.evaluate(() => !!(window as any).__TEST__?.rt.player)).toBe(true);
  await expect(page.getByText(/Click \/ Space to continue/)).toBeVisible();
  await page.evaluate(() => { const t = (window as any).__TEST__; while (t.game.dialogue) t.game.advance(); });
}

test('gallery renders evolved, Mega, Bond, Gigantamax and distinct wild rigs', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Partner Gallery', exact: true }).click();
  const choices = page.getByLabel('Choose any Pokémon');
  for (const id of ['charmeleon', 'combusken', 'grovyle', 'frogadier', 'charizard', 'blaziken', 'sceptile', 'greninja', 'charizard-mega-x', 'charizard-mega-y', 'blaziken-mega', 'sceptile-mega', 'greninja-bond', 'gmax-charizard', 'gmax-blaziken', 'gmax-sceptile', 'gmax-greninja', 'gmax-snorlax', 'gmax-lapras', 'pikachu', 'eevee', 'bulbasaur', 'vulpix']) {
    await choices.selectOption(id); await expect(choices).toHaveValue(id);
    await page.waitForTimeout(100);
  }
  await page.getByRole('button', { name: 'swim', exact: true }).click();
  await page.getByRole('button', { name: 'fly', exact: true }).click();
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('pw_save_backup'))).toBeNull();
});

test('exploration soak, combat visuals, focus cleanup and progression roundtrip', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await boot(page);
  const regions = [[0, 36], [500, -80], [0, 520], [-600, 470], [-20, -560], [-660, -300]];
  // Two circuits: repeat chunk creation/disposal, long-view and watery locations.
  for (let lap = 0; lap < 2; lap++) for (const [x, z] of regions) {
    await page.evaluate(([x, z]) => { const t = (window as any).__TEST__; t.teleport(x, z); t.rt.player.hp = t.rt.player.maxHp; }, [x, z]);
    await page.waitForTimeout(3000);
    const state = await page.evaluate(() => {
      const t = (window as any).__TEST__, c = t.rt.camera;
      return { finite: [...c.position.toArray(), ...c.quaternion.toArray(), ...t.rt.player.pos.toArray()].every(Number.isFinite), entities: t.rt.ents.length, active: t.rt.playing };
    });
    expect(state.finite).toBe(true); expect(state.entities).toBeLessThan(350); expect(state.active).toBe(true);
  }
  // Run every elemental cue through the real combat path, at a safe clear site.
  await page.evaluate(async () => {
    const t = (window as any).__TEST__; t.teleport(0, 36);
    const { execMove } = await import('/src/game/systems/combat.ts' as string);
    const { MOVES } = await import('/src/game/data/moves.ts' as string);
    for (const type of ['normal', 'fire', 'water', 'grass']) {
      const move: any = Object.values(MOVES).find((m: any) => m.type === type && !m.ult && m.kind !== 'status');
      execMove(t.rt.player, move, null);
    }
  });
  await page.keyboard.down('KeyW'); await page.keyboard.down('Tab');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  expect(await page.evaluate(() => { const i = (window as any).__TEST__.rt.input; return { keys: i.keys.size, pressed: i.pressed.size, tab: i.tabHeld }; })).toEqual({ keys: 0, pressed: 0, tab: false });
  await page.keyboard.up('KeyW'); await page.keyboard.up('Tab');
  const snapshot = await page.evaluate(async () => {
    const t = (window as any).__TEST__; t.game.setPanel('pause');
    t.store.setState({ coins: 731, flags: { ...t.game.flags, upgrade_roundtrip: true } });
    await t.game.saveGame(true);
    return { activeUid: t.game.activeUid, teamSlots: t.game.teamSlots, mons: Object.keys(t.game.mons), coins: t.game.coins };
  });
  await page.reload(); await page.getByRole('button', { name: /Continue/i }).click();
  await expect.poll(() => page.evaluate(() => !!(window as any).__TEST__.rt.player)).toBe(true);
  const restored = await page.evaluate(() => { const t = (window as any).__TEST__; return { activeUid: t.game.activeUid, teamSlots: t.game.teamSlots, mons: Object.keys(t.game.mons), coins: t.game.coins }; });
  expect(restored).toEqual(snapshot);
  expect(await page.evaluate(() => (window as any).__TEST__.flag('upgrade_roundtrip'))).toBe(true);
  expect(errors).toEqual([]);
});

test('phone controls support simultaneous movement/look, cancellation, menus and landscape', async ({ browser }) => {
  test.setTimeout(150_000);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage(), errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  try {
    await boot(page);
    await expect(page.getByText('Click to take control', { exact: true })).toHaveCount(0);
    const joystick = page.getByRole('group', { name: 'Movement joystick' }); await expect(joystick).toBeVisible();
    const sprintBox = (await page.getByRole('button', { name: 'Sprint / Dodge', exact: true }).boundingBox())!;
    const diveBox = (await page.getByRole('button', { name: 'Dive / Descend', exact: true }).boundingBox())!;
    const attackBox = (await page.getByRole('button', { name: 'Move 1', exact: true }).boundingBox())!;
    expect(Math.max(sprintBox.x + sprintBox.width, diveBox.x + diveBox.width)).toBeLessThan(attackBox.x);

    // Real simultaneous touch streams via Chromium's input dispatcher.
    const box = (await joystick.boundingBox())!, session = await context.newCDPSession(page);
    const left = { x: box.x + 56, y: box.y + 8, id: 11 }, right = { x: 230, y: 310, id: 12 };
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [left] });
    expect(await page.evaluate(() => (window as any).__TEST__.rt.input.keys.has('KeyW'))).toBe(true);
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [left, right] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [left, { ...right, x: 260, y: 320 }] });
    expect(await page.evaluate(() => (window as any).__TEST__.rt.input.keys.has('KeyW'))).toBe(true);
    await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    expect(await page.evaluate(() => (window as any).__TEST__.rt.input.keys.size)).toBe(0);
    // Real browser taps, not just synthetic pointer streams.
    await page.getByRole('button', { name: 'Jump / Fly', exact: true }).tap({ timeout: 10000 });
    await page.getByRole('button', { name: 'Pause game', exact: true }).tap({ timeout: 10000 });
    await expect(page.getByText('Paused', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Resume', exact: true }).tap();
    await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(false);
    await page.getByRole('button', { name: 'Map', exact: true }).tap({ timeout: 10000 });
    await expect(page.getByText('World Map', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 844, height: 390 });
    for (const label of ['Jump / Fly', 'Move 1', 'Interact', 'Pause game']) {
      const b = (await page.getByRole('button', { name: label, exact: true }).boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(845); expect(b.y + b.height).toBeLessThanOrEqual(391);
    }
    await page.getByRole('button', { name: 'Map', exact: true }).tap({ timeout: 10000 });
    await expect(page.getByText('World Map', { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  } finally { await context.close().catch(() => {}); }
});
