import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  buildPlayer,
  applyPlayerGear,
  buildVesper,
  buildBeast,
  buildEnemy,
  buildWarden,
  buildPylon,
} from "../models";
import { GEAR, gearById, gearScore, QUESTS } from "../data";
import { Terrain, SEA } from "../terrain";

test("Wayfarer 3D rig exposes full multi-joint humanoid & weapon hierarchy", () => {
  const pm = buildPlayer();
  assert.equal(pm.legs.length, 2);
  assert.equal(pm.knees?.length, 2);
  for (const key of [
    "body",
    "chest",
    "head",
    "hairTail",
    "armL",
    "armR",
    "elbowL",
    "elbowR",
    "kneeL",
    "kneeR",
    "pauldronL",
    "pauldronR",
    "charmOrb",
    "sword",
    "tip",
    "cape",
    "capeTip",
    "glider",
  ]) {
    assert.ok(pm.parts[key], `Expected player part "${key}" to exist`);
  }
  // Sword must be parented to right forearm/hand (elbowR) so elbow flexion carries the blade
  assert.equal(pm.parts.sword.parent, pm.parts.elbowR);
  assert.equal(pm.parts.charmOrb.visible, false);
});

test("applyPlayerGear dynamically updates 3D blade, armor, pauldrons, trail color, and charm talisman", () => {
  const pm = buildPlayer();
  const sd = pm.parts.sword.userData as {
    steel: THREE.MeshStandardMaterial;
    edgeMat: THREE.MeshStandardMaterial;
    bladeGroup: THREE.Group;
    bladeFuller: THREE.Mesh;
    fangL: THREE.Mesh;
    trailColor: number;
  };

  // Default starter gear
  const baseTrail = sd.trailColor;
  const basePauldron = pm.parts.pauldronL.scale.x;
  assert.equal(sd.fangL.visible, false);

  // Equip Emberwake + Starwoven Mantle + Void Pearl
  applyPlayerGear(pm, {
    weapon: "emberwake",
    armor: "starwoven",
    charm: "voidpearl",
  });
  assert.notEqual(sd.trailColor, baseTrail);
  assert.equal(sd.trailColor, 0xff7830);
  assert.equal(sd.fangL.visible, true);
  assert.equal(sd.bladeFuller.visible, true);
  assert.ok(sd.bladeGroup.scale.x > 1.25);
  assert.ok(pm.parts.pauldronL.scale.x > basePauldron);
  assert.equal(pm.parts.charmOrb.visible, true);

  // Equip every registered gear piece in GEAR and verify charm orb activates for every charm
  const weapons = GEAR.filter((g) => g.slot === "weapon");
  const armors = GEAR.filter((g) => g.slot === "armor");
  const charms = GEAR.filter((g) => g.slot === "charm");
  assert.equal(weapons.length, 5);
  assert.equal(armors.length, 4);
  assert.equal(charms.length, 3);

  for (const w of weapons) {
    for (const a of armors) {
      for (const c of charms) {
        applyPlayerGear(pm, { weapon: w.id, armor: a.id, charm: c.id });
        assert.ok(pm.parts.sword.visible);
        assert.equal(pm.parts.charmOrb.visible, true);
      }
    }
  }
});

test("Vesper companion & mount 3D rig includes hock joints, jaw, ears, tail, and multi-pinion wings", () => {
  const vm = buildVesper();
  assert.equal(vm.legs.length, 4);
  assert.equal(vm.knees?.length, 4);
  assert.equal(vm.tail?.length, 4);
  for (const key of ["body", "head", "jaw", "earL", "earR", "wings", "wLg", "wRg", "wLTip", "wRTip", "halo"]) {
    assert.ok(vm.parts[key], `Expected Vesper part "${key}" to exist`);
  }
});

test("All 5 AI Beast archetypes and Sovereign Warden build articulated 3D rigs with preserved baseY", () => {
  for (const kind of ["grazer", "skitter", "horn", "kite", "colossus"]) {
    const m = buildBeast(kind, 2, 1.15);
    assert.ok(m.parts.body, `${kind} should have body`);
    assert.equal(typeof m.parts.body.userData.baseY, "number");
    assert.ok(m.mats.length >= 3);
    if (kind === "skitter") {
      assert.ok(m.parts.jawL && m.parts.jawR);
      assert.equal(m.knees?.length, 4);
    }
    if (kind === "kite") {
      assert.ok(m.parts.wL && m.parts.wR && m.parts.wLTip && m.parts.wRTip);
    }
    if (kind === "colossus") {
      assert.ok(m.parts.armL && m.parts.armR && m.parts.elbowL && m.parts.elbowR && m.parts.core);
      assert.equal(m.knees?.length, 2);
    }
  }

  const warden = buildWarden();
  assert.equal(warden.legs.length, 2);
  assert.equal(warden.knees?.length, 2);
  assert.ok(warden.parts.weapon && warden.parts.elbowR && warden.parts.runeRing && warden.parts.coreGlow);
  assert.equal(warden.parts.body.userData.baseY, 3.2);

  const pylon = buildPylon();
  assert.ok(pylon.parts.crystal && pylon.parts.glow);
});

test("Procedural island terrain & gear progression invariants are deterministic", () => {
  const t1 = new Terrain();
  const t2 = new Terrain();
  assert.equal(t1.groundAt(0, 0), t2.groundAt(0, 0));
  assert.ok(t1.groundAt(0, 0) > SEA, "Spawn sanctuary should sit safely above sea level");
  assert.ok(gearScore(gearById("wardensedge")) > gearScore(gearById("rustblade")));
  assert.ok(QUESTS.length >= 5);
  const tinted = buildEnemy("skitter", 0x3f5f45, 1);
  assert.ok(tinted.parts.jawL && tinted.parts.jawR);
});
