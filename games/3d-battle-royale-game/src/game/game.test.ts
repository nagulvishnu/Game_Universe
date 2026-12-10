import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  BIOME_MAP_PALETTE,
  MAPS,
  MODES,
  OPERATORS,
  VEHICLES,
  WEAPONS,
  getOperator,
  type AmmoType,
  type VehicleType,
  type WeaponId,
} from './data';
import {
  makeHuman,
  makeLootBox,
  makePlane,
  makeSupplyItem,
  makeVehicle,
  setHumanWeapon,
  weaponModel,
} from './models';
import { rayCyl } from './world';

function countMeshes(obj: THREE.Object3D): number {
  let n = 0;
  obj.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) n++;
  });
  return n;
}

describe('Dropzone 50 — 3D Weapons, Tactical Operators, Vehicles & Biomes', () => {
  it('builds detailed multi-part 3D assemblies for all 10 weapons', () => {
    const ids = Object.keys(WEAPONS) as WeaponId[];
    assert.equal(ids.length, 10);
    for (const id of ids) {
      const w = weaponModel(id);
      const meshes = countMeshes(w);
      assert.ok(meshes >= 7, `Expected ${id} to have >= 7 3D sub-parts, got ${meshes}`);
    }
  });

  it('builds all 6 player Operator Skins and 5 bot headgear variants with full rig hierarchy', () => {
    assert.equal(OPERATORS.length, 6);
    for (const op of OPERATORS) {
      assert.equal(getOperator(op.id).name, op.name);
      const h = makeHuman(op.shirt, -1, op.id);
      assert.ok(countMeshes(h.body) >= 35, `Expected detailed operator body for ${op.id}`);
      assert.ok(countMeshes(h.canopy) >= 10, `Expected multi-cell ram-air parachute for ${op.id}`);
      setHumanWeapon(h, 'sniper');
      assert.equal(h.weaponId, 'sniper');
      assert.ok(h.weapon && countMeshes(h.weapon) >= 10);
    }
    for (let v = 0; v < 5; v++) {
      const bot = makeHuman(0x2563eb, v);
      assert.ok(countMeshes(bot.head) >= 10);
    }
  });

  it('builds the C-130 twin-turboprop dropship with dual counter-rotating rotors', () => {
    const plane = makePlane();
    assert.ok(plane.userData.prop instanceof THREE.Object3D);
    assert.ok(plane.userData.prop2 instanceof THREE.Object3D);
    assert.ok(countMeshes(plane) >= 18);
  });

  it('builds all 3 vehicle types with steerable front axles and multi-spoke wheels', () => {
    const types = Object.keys(VEHICLES) as VehicleType[];
    for (const t of types) {
      const vm = makeVehicle(t, 0xef4444);
      const expectedWheels = t === 'truck' ? 6 : t === 'car' ? 4 : 2;
      assert.equal(vm.wheels.length, expectedWheels);
      assert.ok(vm.steer.length >= 1);
      assert.ok(countMeshes(vm.group) >= 14);
    }
  });

  it('builds supply crates and all 5 ground item pickups', () => {
    assert.ok(countMeshes(makeLootBox(0xef4444)) >= 6);
    for (const am of ['light', 'rifle', 'shell'] as AmmoType[]) {
      assert.ok(countMeshes(makeSupplyItem('ammo', am)) >= 3);
    }
    for (const kind of ['medkit', 'shield', 'grenade', 'bomb'] as const) {
      assert.ok(countMeshes(makeSupplyItem(kind)) >= 3);
    }
  });

  it('covers all 5 biome map palettes, 9 playlists, and rayCyl headshot hitboxes', () => {
    assert.equal(MAPS.length, 5);
    assert.equal(MODES.length, 9);
    for (const m of MAPS) {
      const pal = BIOME_MAP_PALETTE[m.biome];
      assert.ok(pal.land.startsWith('#') && pal.bld.startsWith('#'));
    }
    const hitT = rayCyl(0, 1.7, 10, 0, 0, -1, 0, 0, 0.5, 0, 1.95, 100);
    assert.ok(hitT > 9.4 && hitT < 9.6);
  });
});
