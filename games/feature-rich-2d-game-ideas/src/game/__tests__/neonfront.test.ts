import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARS, CHAR_ORDER, WEAPONS, WEAPON_ORDER, VEHICLES, LEVELS, UPGRADES, CODEX_ENTRIES, defaultSave,
} from '../data';
import { Game } from '../engine';

function installHeadlessDom() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const makeCtx = () =>
    new Proxy(
      {
        createRadialGradient: () => grad,
        createLinearGradient: () => grad,
        measureText: () => ({ width: 20 }),
      },
      {
        get(target, prop) {
          if (prop in target) return (target as Record<string | symbol, unknown>)[prop];
          return noop;
        },
        set() {
          return true;
        },
      },
    );
  const makeCanvas = () => ({
    width: 1280,
    height: 720,
    style: { width: '', height: '' },
    getContext: () => makeCtx(),
    addEventListener: noop,
    removeEventListener: noop,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
  });
  (globalThis as Record<string, unknown>).window = {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    addEventListener: noop,
    removeEventListener: noop,
  };
  (globalThis as Record<string, unknown>).document = {
    createElement: () => makeCanvas(),
  };
  (globalThis as Record<string, unknown>).cancelAnimationFrame = noop;
  return makeCanvas() as unknown as HTMLCanvasElement;
}

describe('Neon Front v2.0.0 — Roster, Arsenal, Vehicles, Campaigns & Codex', () => {
  it('validates 7 operatives, 10 weapons, 5 vehicles/mechs, 9 missions, and 5 codex files', () => {
    assert.equal(CHAR_ORDER.length, 7);
    assert.ok(CHARS.valkyrie);
    assert.equal(WEAPON_ORDER.length, 10);
    assert.ok(WEAPONS.vortex);
    assert.equal(Object.keys(VEHICLES).length, 5);
    assert.ok(VEHICLES.mech);
    assert.equal(LEVELS.length, 9);
    assert.equal(LEVELS[8].name, 'ASTRAL CITADEL');
    assert.equal(LEVELS[8].boss.name, 'ARCHITECT ZERO');
    assert.equal(UPGRADES.length, 6);
    assert.equal(CODEX_ENTRIES.length, 5);
  });
});

describe('Neon Front v2.0.0 — Headless Combat, Wingmen, Valkyrie Abilities & Aegis Mech', () => {
  it('simulates Astral Citadel combat with Valkyrie, Vanguard wingmen, Singularity Cannon, and Aegis Mech', () => {
    const canvas = installHeadlessDom();
    const save = { ...defaultSave(), char: 'valkyrie' as const, chars: [...CHAR_ORDER], weapons: [...WEAPON_ORDER], unlocked: 8 };
    const game = new Game(canvas, 'valkyrie', 8, save, { onEnd: () => {}, onPause: () => {} });

    assert.equal(game.wingmen.length, 1);
    assert.equal(game.wingmen[0].elite, true);

    game.callWingman();
    assert.equal(game.wingmen.length, 2);
    assert.ok(game.wingmanCd > 0);

    // Select Singularity Cannon (10th slot -> index 9), finish equip delay, and fire
    game.selectWeapon(9);
    assert.equal(game.p.weapons[game.p.cur].id, 'vortex');
    game.update(0.2);
    game.firePlayerWeapon();
    assert.ok(game.bullets.length >= 1);

    // Spawn a hostile and test Valkyrie Nano-Rally + Valkyrie Lance ultimate
    const foe = game.spawnEnemy('brute', game.p.x + 120, game.p.y);
    const startHp = foe.hp;
    game.useSkill();
    assert.ok(game.p.buffs.shield > 0);
    assert.ok(foe.hp < startHp);

    game.p.ult = 100;
    game.mouseW = { x: foe.x, y: foe.y };
    game.useUlt();
    assert.equal(game.wingmen.length, 3);
    assert.ok(game.beams.length >= 3);

    // Pilot Aegis Assault Mech and fire twin autocannons + plasma mortar
    const mech = game.vehicles.find(v => v.def.id === 'mech');
    assert.ok(mech);
    game.enterVehicle(mech);
    for (let i = 0; i < 9; i++) game.fireVehicle(mech);
    game.exitVehicle();

    // Advance simulation & 2D render pass cleanly
    for (let step = 0; step < 10; step++) game.update(0.05);
    game.render();
    game.destroy();
  });
});
