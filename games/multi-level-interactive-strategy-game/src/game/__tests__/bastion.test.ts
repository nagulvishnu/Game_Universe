import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  TOWERS, TOWER_ORDER, THEMES, LEVELS, DIFFICULTIES, BASTION_CODEX, generateWaves, COLS, ROWS,
} from '../data';
import { Game } from '../engine';
import { recordWin, isUnlocked, totalStars } from '../storage';

describe('Bastion Defense v2.0.0 — 7 Towers, 15 Maps, 7 Biomes & War Codex', () => {
  it('validates all 7 towers, 15 deterministic wave sets, celestial biome, and codex', () => {
    assert.equal(TOWER_ORDER.length, 7);
    assert.ok(TOWERS.barracks);
    assert.ok(TOWERS.prism);
    assert.ok(THEMES.celestial);
    assert.equal(LEVELS.length, 15);
    assert.equal(LEVELS[14].name, 'Sovereign Citadel');
    assert.equal(DIFFICULTIES.length, 4);
    assert.equal(BASTION_CODEX.length, 4);

    for (const lv of LEVELS) {
      const w1 = generateWaves(lv);
      const w2 = generateWaves(lv);
      assert.equal(w1.length, lv.waves);
      assert.deepEqual(w1, w2, `Wave generation for level ${lv.id} must be deterministic`);
    }
  });
});

describe('Bastion Defense v2.0.0 — Headless Siege Simulation, Solar Prism & Vanguard Knights', () => {
  it('simulates building Paladin Garrison & Solar Prism, rallying Vanguard Knights, and defeating enemies', () => {
    const lv = LEVELS[14];
    const game = new Game(lv, 1);
    game.gold = 2500;

    // Find two free buildable tiles adjacent to paths
    const free: [number, number][] = [];
    for (let r = 0; r < ROWS && free.length < 4; r++) {
      for (let c = 0; c < COLS && free.length < 4; c++) {
        if (game.isBuildable(c, r)) free.push([c, r]);
      }
    }
    assert.equal(free.length, 4);

    assert.equal(game.placeTower(free[0][0], free[0][1], 'prism'), true);
    assert.equal(game.placeTower(free[1][0], free[1][1], 'barracks'), true);
    assert.equal(game.placeTower(free[2][0], free[2][1], 'sniper'), true);

    const prismTower = game.towers[0];
    assert.equal(game.upgradeTower(prismTower.id), true);
    assert.equal(prismTower.tier, 1);
    game.cycleMode(prismTower.id);
    assert.equal(prismTower.mode, 1);

    game.sendWave();
    assert.equal(game.waveActive, true);
    assert.equal(game.castKnights(), true);
    assert.ok(game.knights.length >= 4);
    assert.equal(game.castFreeze(), true);
    assert.equal(game.castMeteor(240, 200), true);

    for (let step = 0; step < 80; step++) {
      game.update(0.1);
    }

    assert.ok(game.kills >= 1 || game.enemies.some((e) => e.hp < e.maxHp));

    let prog = { stars: {}, crown: {} };
    prog = recordWin(prog, 1, 3, 2);
    assert.equal(isUnlocked(prog, 2), true);
    assert.equal(totalStars(prog), 3);
  });
});
