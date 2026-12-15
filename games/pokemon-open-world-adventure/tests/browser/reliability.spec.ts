import { test, expect, type Page } from '@playwright/test';
async function boot(page: Page) {
  await page.addInitScript(() => localStorage.setItem('pw_settings', JSON.stringify({ quality: 'low', master: 0 })));
  await page.goto('/');
  await page.getByRole('button', { name: /New Adventure/i }).click();
  await expect(page.getByText(/Click \/ Space to continue/)).toBeVisible();
  await page.evaluate(() => { const t = (window as any).__TEST__; while (t.game.dialogue) t.game.advance(); t.game.setPanel('pause'); });
}

test('out-of-order main campaign reconciles once; siege retries, waves and actual Kade ending recover', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await boot(page);
  const result = await page.evaluate(async () => {
    const t = (window as any).__TEST__;
    const { updateStory } = await import('/src/game/systems/story.ts' as string);
    const { updateCombat, clearTimers } = await import('/src/game/systems/combat.ts' as string);
    const { spawnBoss, clearBosses } = await import('/src/game/systems/boss.ts' as string);
    clearTimers(); clearBosses();
    const states: Record<string, unknown> = {};
    const settle = () => { while (t.game.dialogue) t.game.advance(); };
    // Record regional work before its quests unlock, then finish the first rescue last.
    for (const key of ['c_treecko', 'c_froakie', 'c_sky']) t.game.emit('free', key);
    for (const key of ['sanctuary', 'skylands']) t.game.emit('reach', key);
    for (const key of ['ignis', 'marlin', 'silva', 'vex']) t.game.emit('boss', key);
    t.store.setState({ bossesDone: ['vex', 'ignis', 'marlin', 'silva'], freed: ['c_torchic', 'c_treecko', 'c_froakie', 'c_sky'] });
    t.game.emit('free', 'c_torchic');
    states.early = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9'].every((id) => t.game.quests[id]?.state === 'done');
    const coins = t.game.coins; t.game.emit('free', 'c_torchic'); t.game.emit('boss', 'vex'); states.noDuplicate = t.game.coins === coins;
    for (const [uid, sp] of Object.entries({ o_charmander: 'charizard', o_torchic: 'blaziken', o_treecko: 'sceptile', o_froakie: 'greninja' })) { t.game.mons[uid].sp = sp; t.game.mons[uid].level = 36; }
    t.store.setState({ unlocked: { o_charmander: true, o_torchic: true, o_treecko: true, o_froakie: true }, teamSlots: ['o_charmander', 'o_torchic', 'o_treecko', 'o_froakie', null, null] });
    t.game.emit('final'); states.finals = t.game.quests.m10?.state === 'done';
    t.game.setPanel(null); t.rt.lockInput = false; t.rt.cam.cine = null;
    clearTimers(); updateStory(3.1); updateCombat(1.1); settle();
    states.siegeStarted = !!t.rt.siege;
    if (!t.rt.siege) return { ...states, debug: { flags: t.game.flags, playing: t.rt.playing, cine: t.rt.cam.cine, mons: Object.values(t.game.mons).map((m: any) => m.sp), unlocked: t.game.unlocked, lock: t.rt.lockInput, panel: t.game.panel, dialogue: t.game.dialogue, enemies: t.rt.ents.filter((e: any) => e.kind === 'enemy' && e.ai.aggro && e.alive).map((e: any) => e.name) } };
    updateStory(4.1); // wave one
    const S = t.rt.siege, P = t.rt.player;
    const ally = S.allies[0]; if (ally) { ally.hp = ally.maxHp * 0.1; ally.mon.hp = ally.hp; }
    S.state = 'retry'; S.t = 0; const oldFoes = [...S.foes]; updateStory(0.1);
    states.retryClean = oldFoes.every((e: any) => !t.rt.ents.includes(e)) && S.foes.length === 6;
    states.allyHealed = !ally || ally.hp === ally.maxHp;
    if (ally) { ally.hp = ally.maxHp * 0.5; ally.mon.hp = ally.hp; }
    for (let wave = 1; wave <= 3; wave++) {
      for (const foe of [...S.foes]) t.kill(foe);
      updateStory(0.1); updateCombat(1.3); settle();
      updateStory(4.1);
      if (wave === 1 && ally) { const hp = ally.hp; updateStory(0.01); states.waveHealing = hp > ally.maxHp * 0.5 && ally.hp === hp && ally.mon.hp === hp; }
    }
    settle(); states.siegeWon = t.game.flags.siegeWon && t.game.quests.m11?.state === 'done';
    clearBosses(); const kade = spawnBoss('kade'); states.kadeAvailable = !!kade;
    if (kade) { t.kill(kade); updateCombat(1.3); settle(); updateCombat(1.6); }
    states.ending = t.game.screen === 'ending' && t.game.quests.m12?.state === 'done' && t.game.flags.gameWon;
    await t.game.saveGame(); return states;
  });
  expect(result).toEqual({ early: true, noDuplicate: true, finals: true, siegeStarted: true, retryClean: true, allyHealed: true, waveHealing: true, siegeWon: true, kadeAvailable: true, ending: true });
  expect(errors).toEqual([]);
});

test('real boss windups cancel on despawn/reset and whirlpool center stays finite', async ({ page }) => {
  await boot(page);
  const result = await page.evaluate(async () => {
    const t = (window as any).__TEST__;
    const { spawnBoss, despawnBoss, clearBosses, updateBosses, resetBossEncounter } = await import('/src/game/systems/boss.ts' as string);
    const { clearTimers, updateCombat } = await import('/src/game/systems/combat.ts' as string);
    clearTimers(); clearBosses();
    const lockedKade = spawnBoss('kade') === null;
    const e = spawnBoss('vex'), P = t.rt.player;
    P.pos.copy(e.pos).addScalar(1); e.ai.aggro = true; e.boss.t = 0;
    updateBosses(1 / 60); // netfan schedules its projectile fan
    despawnBoss('vex'); updateCombat(0.8);
    const noGhosts = !t.rt.projs.some((p: any) => p.owner === e);
    clearTimers(); clearBosses();
    const ice = spawnBoss('suicune'); P.pos.set(ice.boss.arena.x, 0, ice.boss.arena.z); P.knock.set(0, 0, 0);
    ice.ai.aggro = true; updateBosses(1 / 60);
    const finite = P.knock.toArray().every(Number.isFinite);
    ice.hp = ice.maxHp * 0.2; updateBosses(1 / 60); const phase = ice.boss.phase;
    resetBossEncounter(ice);
    const reset = ice.hp === ice.maxHp && !ice.ai.aggro && ice.boss.phase === 1 && !ice.boss.enrage && ice.boss.hazards.length === 0 && ice.boss.shieldHp === ice.maxHp * 0.5;
    clearBosses(); return { lockedKade, noGhosts, finite, phase, reset };
  });
  expect(result).toEqual({ lockedKade: true, noGhosts: true, finite: true, phase: 3, reset: true });
});

test('corrupted save generation recovers, cave checkpoint stays on surface and Journal gives directions', async ({ page }) => {
  await boot(page);
  await page.evaluate(async () => {
    const t = (window as any).__TEST__;
    t.store.setState({ coins: 321 }); await t.game.saveGame();
    t.store.setState({ coins: 654 }); await t.game.saveGame();
    const broken = { ...JSON.parse(localStorage.getItem('pw_save_backup')!), body: 'broken newest' };
    localStorage.setItem('pw_save_backup', JSON.stringify(broken));
    await new Promise<void>((resolve, reject) => { const rq = indexedDB.open('pokeworld', 1); rq.onsuccess = () => { const db = rq.result, tx = db.transaction('saves', 'readwrite'); tx.objectStore('saves').put(broken, 'slot1'); tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = reject; }; });
    await t.game.loadGame(); t.game.setPanel('pause');
  });
  expect(await page.evaluate(() => (window as any).__TEST__.game.coins)).toBe(321);
  expect(await page.evaluate(() => (window as any).__TEST__.game.notifs.some((n: any) => /Recovered/.test(n.text)))).toBe(true);
  const position = await page.evaluate(async () => {
    const t = (window as any).__TEST__; t.rt.cave = 'waterfall'; t.rt.player.pos.set(860, -46, 860);
    await t.game.saveGame(); const saved = JSON.parse(JSON.parse(localStorage.getItem('pw_save_backup')!).body); t.rt.cave = null;
    t.game.setPanel('journal'); return saved.pos;
  });
  expect(position).toEqual({ x: 122, y: 0, z: -128 });
  await expect(page.getByText(/Meadow Snare ·/)).toBeVisible();
  await expect(page.getByText(/Exploration: .* landmarks/)).toBeVisible();
});

test('puzzle clues support actual wrong turns, reset cleanly and reward only once', async ({ page }) => {
  await boot(page);
  const result = await page.evaluate(async () => {
    const t = (window as any).__TEST__;
    const { PUZZLE_BY_ID } = await import('/src/game/data/puzzles.ts' as string);
    const { nearbyPuzzleSwitch, activateSwitch, puzzleProgress } = await import('/src/game/systems/puzzles.ts' as string);
    const p = PUZZLE_BY_ID.p_furnace;
    t.teleport(p.switches[2].x, p.switches[2].z); const offered = nearbyPuzzleSwitch()?.index;
    const wrong = activateSwitch(p, 2); const reset = puzzleProgress(p.id) === 0;
    for (let i = 0; i < 3; i++) activateSwitch(p, i);
    const coins = t.game.coins, candy = t.game.inv.rareCandy;
    activateSwitch(p, 2);
    return { offered, wrong, reset, done: t.game.flags.puzzle_p_furnace, singleReward: coins === t.game.coins && candy === t.game.inv.rareCandy };
  });
  expect(result).toEqual({ offered: 2, wrong: false, reset: true, done: true, singleReward: true });
});

test('landmark milestones award once and hidden-tab lifecycle checkpoints and pauses rendering', async ({ page }) => {
  await boot(page);
  const rewards = await page.evaluate(async () => {
    const t = (window as any).__TEST__;
    const { updateStory } = await import('/src/game/systems/story.ts' as string);
    const { HIDDEN } = await import('/src/game/data/world.ts' as string);
    t.store.setState({ discLocs: HIDDEN.slice(0, 10).map((h: any) => h.id) });
    updateStory(0.1); const coins = t.game.coins, potions = t.game.inv.potion, shards = t.game.inv.starShard;
    updateStory(0.1);
    return { flags: [t.game.flags.explorer_4, t.game.flags.explorer_10], once: coins === t.game.coins && potions === t.game.inv.potion && shards === t.game.inv.starShard };
  });
  expect(rewards).toEqual({ flags: [true, true], once: true });
  await page.evaluate(() => {
    const t = (window as any).__TEST__; t.game.setPanel(null); t.store.setState({ coins: 987 });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByText('Paused', { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(JSON.parse(localStorage.getItem('pw_save_backup')!).body).coins)).toBe(987);
  await page.waitForTimeout(200);
  const frame = await page.evaluate(() => (window as any).__TEST__.rt.frame);
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => (window as any).__TEST__.rt.frame)).toBe(frame);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect(page.getByText('Paused', { exact: true })).toBeVisible();
});
