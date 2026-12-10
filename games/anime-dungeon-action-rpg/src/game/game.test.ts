import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  FAMILIES,
  REGIONS,
  HAIR_STYLES,
  rollItem,
  bossDrop,
  starterWeapon,
  getFloorSpec,
} from './data';
import { buildWeapon, buildPlayer } from './models';
import { buildEnemy, buildBoss, animateRig } from './creatures';
import { FX } from './fx';
import { buildHub, buildFloor } from './world';
import {
  useStore,
  startNewGame,
  setCustom,
  swapWeapons,
  computeStats,
  addGold,
  addEssence,
  upgradeEquipped,
} from './store';

describe('Tower of Infinity v2.0 — 3D Weapon, Climber, Creature, World & RPG Progression Suite', () => {
  it('builds all 8 sculpted 3D weapon families across common, divine, and awakened tiers', () => {
    assert.equal(FAMILIES.length, 8);
    for (const fam of FAMILIES) {
      const common = buildWeapon(fam, 'common', false);
      assert.ok(common.children.length >= 4, `${fam} common weapon should contain sculpted meshes`);
      assert.ok(common.userData.len > 0.5, `${fam} weapon should expose tip length`);

      const divine = buildWeapon(fam, 'divine', true);
      assert.ok(divine.userData.runeRing, `${fam} divine awakened weapon should include floating rune ring`);
    }
  });

  it('builds 3D climber rigs across all 4 hairstyles, dual-wield, holstered back weapon, and Awakened Seraph form', () => {
    for (let h = 0; h < HAIR_STYLES.length; h++) {
      const w1 = starterWeapon(FAMILIES[h % FAMILIES.length]);
      const w2 = starterWeapon(FAMILIES[(h + 3) % FAMILIES.length]);
      const helm = rollItem(15, { slot: 'helmet', rarity: 'legendary' });
      const armor = rollItem(15, { slot: 'armor', rarity: 'mythic', set: true });
      const rig = buildPlayer({
        weapon: w1,
        weapon2: w2,
        helmet: helm,
        armor,
        awakened: h === 3,
        custom: { hairStyle: h, hairColor: 0xff5a6a, capeColor: 0x7a1a28, eyeColor: 0xffd860 },
      });
      assert.ok(rig.weapon, `hairstyle ${h} rig should hold primary weapon`);
      assert.ok(rig.holster, `hairstyle ${h} rig should mount holstered secondary weapon on back`);
      assert.equal(rig.cape.length, 3);
      if (h === 3) {
        assert.ok(rig.wings && rig.wings.children.length >= 8, 'awakened rig should build seraph wing shards');
        assert.ok(rig.halo, 'awakened rig should build celestial halo');
      }
    }

    // Dual blades populate both hands plus back holster
    const dualRig = buildPlayer({
      weapon: starterWeapon('dual'),
      weapon2: starterWeapon('scythe'),
    });
    assert.ok(dualRig.weapon && dualRig.weapon2 && dualRig.holster);
  });

  it('builds and animates all regional enemy templates and all 10 Guardian Boss 3D rigs', () => {
    assert.equal(REGIONS.length, 10);
    for (let i = 0; i < REGIONS.length; i++) {
      const reg = REGIONS[i];
      for (const enemyDef of reg.enemies) {
        const er = buildEnemy(enemyDef);
        assert.ok(er.flash.length > 0, `enemy ${enemyDef.name} should register hit-flash meshes`);
        animateRig(er, 1.25, { move: 0.8, wind: 0.2, strike: 0.1, stagger: 0, dead: 0, stun: false });
      }
      const br = buildBoss(i, reg.boss);
      assert.ok(br.flash.length > 0, `guardian ${reg.boss.name} should register hit-flash meshes`);
      animateRig(br, 2.5, { move: 0.5, wind: 0.4, strike: 0.3, stagger: 0, dead: 0, stun: false, boss: true });
    }
  });

  it('constructs the 3D Sky Hub and procedural dungeon floors headlessly in Node', () => {
    const hubScene = new THREE.Scene();
    const hubFx = new FX(hubScene);
    const hub = buildHub(hubScene, hubFx, { shadow: 0, mobile: false });
    assert.equal(hub.stations.length, 9, 'hub should create all 9 interactive stations');
    hub.update(0.016, 1.0, 0, 0);
    hub.dispose();

    for (const fl of [1, 10, 45, 100]) {
      const scene = new THREE.Scene();
      const fx = new FX(scene);
      const spec = getFloorSpec(fl);
      const world = buildFloor(spec, scene, fx, { shadow: 0, view: 1, mobile: false });
      const [px, pz] = world.point(Math.random);
      assert.ok(Number.isFinite(px) && Number.isFinite(pz), `floor ${fl} should generate valid spawn coordinates`);
      assert.ok(world.portal && world.entrance && world.exit, `floor ${fl} should expose entrance, exit, and portal`);
      world.dispose();
    }
  });

  it('supports starting weapon class selection, appearance customization, weapon swapping, and blacksmith upgrades', () => {
    startNewGame('scythe', 'staff', { hairStyle: 2, hairColor: 0xb06aff, capeColor: 0x16384e, eyeColor: 0x5dff8a });
    let s = useStore.getState().save;
    assert.equal(s.equip.weapon?.family, 'scythe');
    assert.equal(s.equip.weapon2?.family, 'staff');
    assert.equal(s.custom.hairStyle, 2);

    setCustom({ hairStyle: 1, capeColor: 0x7a1a28 });
    assert.equal(useStore.getState().save.custom.hairStyle, 1);

    swapWeapons();
    s = useStore.getState().save;
    assert.equal(s.equip.weapon?.family, 'staff');
    assert.equal(s.equip.weapon2?.family, 'scythe');

    const before = computeStats(s).atk;
    addGold(5000);
    addEssence(50);
    const upgraded = upgradeEquipped('weapon', s.equip.weapon!.id);
    assert.equal(upgraded, true);
    const after = computeStats(useStore.getState().save).atk;
    assert.ok(after > before, 'upgrading primary weapon should increase derived ATK');

    const drop = bossDrop(9, 100);
    assert.equal(drop.boss, true);
  });
});
