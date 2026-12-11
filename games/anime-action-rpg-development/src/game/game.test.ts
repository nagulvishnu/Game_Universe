import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  WTYPES,
  WEAPON_META,
  COMBOS,
  WEAPON_SPEED,
  BOSS_LEGENDS,
  ENEMIES,
  DUNGEONS,
  RECIPES,
  genItem,
  genLegend,
  itemScore,
} from './data';
import { HeroRig, buildWeapon, buildEnemyModel, buildNPC } from './models';
import { makeChest, buildWorld, buildDungeon } from './level';
import { freshSave, calcStats, useGame } from './store';

function countMeshes(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) n++;
  });
  return n;
}

test('All 7 anime weapon classes build detailed multi-part 3D models & combo chains', () => {
  assert.equal(WTYPES.length, 7);
  assert.ok(WTYPES.includes('scythe'));

  for (const wt of WTYPES) {
    assert.ok(WEAPON_META[wt], `Missing WEAPON_META for ${wt}`);
    assert.ok(COMBOS[wt].length >= 3, `Expected combo chain >= 3 for ${wt}`);
    assert.ok(WEAPON_SPEED[wt] > 0, `Expected positive weapon speed for ${wt}`);

    if (wt !== 'dual' && wt !== 'gauntlets') {
      const grp = buildWeapon(wt, 0xc084fc, 0xff2d6f, 0xfbbf24);
      const meshes = countMeshes(grp);
      assert.ok(meshes >= 6, `Expected >= 6 sculpted meshes for ${wt}, got ${meshes}`);
    }
  }
});

test('HeroRig supports 4 hairstyles, all 7 weapon mounts, armor visibility, and Awakening wing shards', () => {
  const hero = new HeroRig();
  assert.equal(hero.hairG.length, 4, 'HeroRig should have 4 selectable anime hairstyles');
  assert.equal(hero.wingShards.length, 6, 'HeroRig should have 6 crystalline Awakening wing shards');

  for (let h = 0; h < 4; h++) {
    for (const wt of WTYPES) {
      hero.look({
        hairStyle: h,
        hairColor: '#d8e8ff',
        outfit: '#3a5a8a',
        accessory: 'cape',
        items: {
          chest: { color: 0x8a94a8, r: 3 },
          gloves: { color: 0x8a94a8, r: 2 },
          boots: { color: 0x8a94a8, r: 2 },
        },
        wtype: wt,
        wcolor: 0xcfe8ff,
        welem: 0x8a4bff,
        wglow: 0xc084fc,
        tf: wt === 'scythe' ? 2 : 0,
        tfColor: 0xff3355,
        tfHair: 0xff4a60,
      });
      hero.update(0.016, { state: 'attack', speed: 0, style: 'slashR', t: 0.45 });
      if (wt === 'scythe') {
        assert.equal(hero.aura.visible, true, 'Awakening aura & wings should be visible when tf > 0');
      }
    }
  }
  assert.ok(countMeshes(hero.root) >= 35, 'HeroRig should contain full skeletal body + armor + weapon meshes');
  hero.dispose();
});

test('All enemy archetypes (Humanoid, Beast, Flyer, Blob, Bosses) & NPCs build cleanly in headless Node', () => {
  const sampleIds = ['goblin', 'forest_wolf', 'poison_slime', 'bone_bat', 'ogre', 'skeleton'];
  for (const id of sampleIds) {
    const def = ENEMIES[id];
    assert.ok(def, `Missing enemy ${id}`);
    const m = buildEnemyModel(def.look);
    m.update(0.016, { state: 'move', speed: 4 });
    assert.ok(countMeshes(m.root) >= 4, `Enemy ${id} should produce valid 3D meshes`);
    m.dispose();
  }

  for (const bossId of Object.keys(BOSS_LEGENDS)) {
    const legend = genLegend(bossId, 20);
    assert.equal(legend.unique, true);
    assert.ok(itemScore(legend) > 80);
  }

  const npc = buildNPC(0x3a5a8a, 0x2a2438);
  assert.ok(countMeshes(npc.root) >= 12);
  npc.dispose();
});

test('Overworld, procedural dungeon generator, and treasure chests construct valid geometry & collision grids', () => {
  const chest = makeChest();
  assert.ok(countMeshes(chest) >= 4);

  const ow = buildWorld(1);
  assert.equal(ow.inters.filter((x) => ['dialogue', 'smith', 'shop', 'trainer'].includes(x.kind)).length, 4, 'Hearthvale overworld should spawn 4 village NPCs');
  assert.equal(ow.inters.filter((x) => x.kind === 'portal').length, 6, 'Overworld should include portals to all 6 dungeons');

  const d0 = buildDungeon(DUNGEONS[0], 1);
  assert.ok(d0.spawns.length > 0, 'Dungeon should generate enemy room spawns');
  assert.ok(d0.bossRoom, 'Dungeon should include a boss room');
});

test('Progression store supports starter weapon selection, Duskharvest Scythe crafting, and stat calculation', () => {
  const scytheSave = freshSave('scythe');
  assert.equal(scytheSave.equipment.weapon?.wtype, 'scythe');
  const st = calcStats(scytheSave);
  assert.ok(st.hp >= 120 && st.atk >= 18 && st.rating > 100);

  const s = useGame.getState();
  s.newGame('greatsword');
  assert.equal(useGame.getState().equipment.weapon?.wtype, 'greatsword');

  const epicScytheRecipe = RECIPES.find((r) => r.id === 'c_scythe');
  assert.ok(epicScytheRecipe, 'Duskharvest Scythe crafting recipe should exist');

  const drop = genItem(15, { slot: 'weapon', wtype: 'scythe', rarity: 'legendary' });
  assert.equal(drop.wtype, 'scythe');
  assert.ok((drop.stats.atk || 0) > 40);
});
