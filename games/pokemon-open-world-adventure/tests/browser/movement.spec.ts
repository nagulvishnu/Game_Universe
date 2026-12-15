import { test, expect } from '@playwright/test';

test('real movement simulation handles takeoff, boosted flight, landing, diving and slopes', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('pw_settings', JSON.stringify({ quality: 'low', master: 0 })));
  await page.goto('/'); await page.getByRole('button', { name: /New Adventure/i }).click();
  await expect(page.getByText(/Click \/ Space to continue/)).toBeVisible();
  const result = await page.evaluate(async () => {
    const t = (window as any).__TEST__; while (t.game.dialogue) t.game.advance();
    const { updatePlayer, updateCamera, switchTo } = await import('/src/game/systems/player.ts' as string);
    const { pl } = await import('/src/game/systems/state.ts' as string);
    const { heightAt } = await import('/src/game/world/terrain.ts' as string);
    const uid = t.spawn('charizard', 30); t.game.assignTeamSlot(4, uid); switchTo(uid);
    const p = t.rt.player;
    // Freeze the render-loop simulation while stepping its actual movement code.
    t.rt.playing = false;
    const tick = (n: number) => { for (let i = 0; i < n; i++) { t.rt.time2 += 1 / 60; updatePlayer(1 / 60, 1 / 60); updateCamera(1 / 60); t.rt.input.pressed.clear(); } };
    t.teleport(0, 36); p.grounded = true; tick(60); pl.lastSpace = -99;
    t.rt.input.keys.add('Space'); t.rt.input.pressed.add('Space'); tick(6);
    t.rt.input.pressed.add('Space'); tick(1);
    const takeoff = pl.mode;
    const start = p.pos.clone(); t.rt.input.keys.add('KeyW'); t.rt.input.keys.add('ShiftLeft'); tick(60);
    const flight = { mode: pl.mode, heightGain: p.pos.y - start.y, travel: p.pos.distanceTo(start), boosted: pl.boost };
    t.rt.input.keys.clear(); t.rt.input.keys.add('ControlLeft'); tick(300);
    const landed = { mode: pl.mode, grounded: p.grounded };
    t.teleport(-330, 900, -6); t.rt.input.keys.clear(); t.rt.input.keys.add('ControlLeft'); tick(30);
    const diving = { mode: pl.mode, swimming: p.swimming, finite: p.pos.toArray().every(Number.isFinite) };
    t.rt.input.keys.clear();
    t.teleport(-220, -205, heightAt(-220, -205) + 0.2); t.rt.input.keys.add('KeyW'); tick(120);
    const slopes = { finite: [...p.pos.toArray(), ...t.rt.camera.position.toArray()].every(Number.isFinite), aboveFloor: p.pos.y >= heightAt(p.pos.x, p.pos.z) - 0.2 };
    t.rt.input.keys.clear(); t.rt.playing = true;
    return { species: p.sp, takeoff, flight, landed, diving, slopes };
  });
  expect(result.species).toBe('charizard'); expect(result.takeoff).toBe('fly');
  expect(result.flight.mode).toBe('fly'); expect(result.flight.boosted).toBe(true);
  expect(result.flight.heightGain).toBeGreaterThan(3); expect(result.flight.travel).toBeGreaterThan(8);
  expect(result.landed).toEqual({ mode: 'ground', grounded: true });
  expect(result.diving).toEqual({ mode: 'swim', swimming: true, finite: true });
  expect(result.slopes).toEqual({ finite: true, aboveFloor: true });
  expect(errors).toEqual([]);
});
