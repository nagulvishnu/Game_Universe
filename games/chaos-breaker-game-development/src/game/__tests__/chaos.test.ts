import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WEAPON_ORDER, WEAPONS } from '../data/weapons';
import { ARENA_ORDER, ARENAS, CHALLENGES, SANCTUM_NPCS, STORY_CHAPTERS } from '../data/world';
import { buildWeapon } from '../weaponModels';
import { buildArena } from '../arenas';
import { Rig } from '../rig';
import { initEngine } from '../engine';
import { spawnEnemy } from '../enemy';
import { doChaosBurst, equip } from '../player';
import { W } from '../world';

// 1. All 7 Astral Weapons & 3D Models + Awakening transforms
assert.equal(WEAPON_ORDER.length, 7);
assert.ok(WEAPON_ORDER.includes('solar'));
for (const wid of WEAPON_ORDER) {
  const wp = WEAPONS[wid];
  assert.ok(wp.light.length >= 3 && wp.skins.length === 3);
  assert.equal(CHALLENGES[wid].length, 3);
  const m = buildWeapon(wid, wp.color, wp.color2);
  m.update(1.5, true, 0.25);
  let meshCount = 0;
  m.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshCount++; });
  assert.ok(meshCount >= 4, `Weapon ${wid} should construct 3D geometry`);
}

// 2. Story Chronicles & Sanctum Mentors
assert.equal(STORY_CHAPTERS.length, 5);
assert.equal(SANCTUM_NPCS.length, 3);
assert.equal(STORY_CHAPTERS[4].arena, 'astralis');
assert.equal(STORY_CHAPTERS[4].weaponRec, 'solar');

// 3. All 5 Arenas (including Astralis Sky-City) + Sanctum Watcher NPCs
assert.equal(ARENA_ORDER.length, 5);
for (const aid of ARENA_ORDER) {
  const ar = buildArena(ARENAS[aid], 'medium');
  ar.update(0.016, 1.2, { hazard: () => {}, px: 3, pz: -2, shakeCam: () => {} });
  assert.ok(ar.group.children.length >= 10, `Arena ${aid} should include sky, terrain & Sanctum Watcher NPCs`);
}

// 4. 3D Character Rig IK + Chaos Burst Combat Skill + Weapon Switching
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 500);
initEngine(scene, camera, null);

equip('solar', true);
assert.equal(W.P.weaponId, 'solar');
const rigCheck = new Rig({ kind: 'hero', main: 0x1b1d2c, accent: 0xffaa22, scale: 1 });
rigCheck.pose([0.35, 1.1, 0.4, 0.9, 0.2, 0.4, 0, 0], null, 0.016, 15, 0.5);
rigCheck.legAnim(5, 0.016, false);

const foe = spawnEnemy('knight', new THREE.Vector3(0, 0, 2.2), { hp: 1, dmg: 1, speed: 1 });
const foeHpBefore = foe.hp;
const okBurst = doChaosBurst();
assert.equal(okBurst, true, 'Chaos Burst should trigger when stamina >= 22');
assert.ok(foe.hp < foeHpBefore, 'Chaos Burst should damage and stagger nearby enemies');
assert.ok(W.P.burstCd > 0 && W.P.ult > 0 && W.P.awk > 0, 'Chaos Burst should grant Ult & Awakening charge');

console.log('✓ Chaos Breaker v2.0.0 — all 7 weapons, Astralis Sky-City, Sanctum NPCs, Chronicles & Chaos Burst checks passed!');
process.exit(0);
