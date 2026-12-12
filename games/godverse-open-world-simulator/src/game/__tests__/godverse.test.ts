import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  POWERS, POWER_MAP, STARTER_POWERS, FORMS, FORM_MAP, TELEPORT_DESTS, MYTHOS_CODEX,
} from '../types';
import { RIVAL_GODS } from '../godwars';
import { readGameSave, writeGameSave, type GameSave } from '../save';
import { baseHeight } from '../terrain';
import { Humanoid } from '../models';
import { hud } from '../store';

describe('Godverse v2.0.0 — 54 Divine Powers, 7 Forms, 5 Rival Gods & Mythos Codex', () => {
  it('validates complete power coverage across starter + 5 rival gods, forms, and codex', () => {
    assert.equal(POWERS.length, 54);
    assert.ok(POWER_MAP.starfall_judgment);
    assert.ok(POWER_MAP.genesis_sanctuary);
    assert.ok(POWER_MAP.celestial_archons);
    assert.equal(FORMS.length, 7);
    assert.ok(FORM_MAP.celestial);
    assert.equal(RIVAL_GODS.length, 5);
    assert.ok(RIVAL_GODS.some((g) => g.id === 'kronos' && g.region === 'Celestial Citadel'));
    assert.equal(TELEPORT_DESTS.length, 13);
    assert.equal(MYTHOS_CODEX.length, 5);

    // Every single power is obtainable via STARTER_POWERS or defeating Rival Gods
    const obtainable = new Set<string>(STARTER_POWERS);
    for (const god of RIVAL_GODS) {
      for (const pid of god.powers) obtainable.add(pid);
    }
    for (const p of POWERS) {
      assert.ok(obtainable.has(p.id), `Power ${p.id} is not obtainable`);
    }
  });
});

describe('Godverse v2.0.0 — Terrain, 3D Humanoid Rig, HUD Store & Save Persistence', () => {
  it('verifies Celestial Citadel island elevation, 3D Humanoid rig, and Omnipotent save roundtrip', () => {
    const store = new Map<string, string>();
    (globalThis as Record<string, unknown>).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, v); },
      },
    };

    // Every rival god spawns on dry ground above sea level
    for (const god of RIVAL_GODS) {
      assert.ok(baseHeight(god.x, god.z) > 0, `Rival god ${god.id} spawned underwater`);
    }

    const rig = new Humanoid({
      skin: 0xfff3d4,
      shirt: 0x192550,
      pants: 0x121b3d,
      hair: 0xffffff,
      shoes: 0xffe27a,
      detail: true,
      scale: 1.18,
    });
    assert.ok(rig.root.children.length > 0);
    assert.ok(rig.head);

    const allPowerIds = POWERS.map((p) => p.id);
    hud.set({ unlockedPowers: allPowerIds, form: 'celestial' });
    assert.equal(hud.get().unlockedPowers.length, 54);

    const sampleSave: GameSave = {
      version: 1,
      savedAt: '2026-12-04T00:00:00.000Z',
      player: {
        position: [-1450, 95, -800],
        yaw: 0,
        pitch: -0.2,
        form: 'celestial',
        flying: true,
        speedLevel: 2,
        hp: 100,
        invulnerable: true,
      },
      powers: allPowerIds,
      selectedPower: 'starfall_judgment',
      ownedRegions: ['Aether Sanctum', 'Celestial Citadel'],
      selectedGod: 'kronos',
      warStatus: 'idle',
      warChoice: 'imprisoned',
      warGodHp: 0,
      warGodMaxHp: 980,
      previousInvulnerable: true,
      hour: 12,
      weather: 'clear',
      seaLevel: 0,
    };

    writeGameSave(sampleSave);
    const loaded = readGameSave();
    assert.ok(loaded);
    assert.equal(loaded.player.form, 'celestial');
    assert.equal(loaded.powers.length, 54);
    assert.equal(loaded.selectedPower, 'starfall_judgment');
  });
});
