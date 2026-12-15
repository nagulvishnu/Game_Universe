import { disposeModel } from '../src/game/rt.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import '../src/game/models/index.ts';
import { registry, getTemplate, instantiate } from '../src/game/models/builder.ts';
import { PLAYABLE, WILD, GMAX_SPECIES } from '../src/game/data/species.ts';
import { battleLook } from '../src/game/data/presentation.ts';
import { safeCameraDistance } from '../src/game/world/cameraSafety.ts';
import { cameraBlocked, collide, heightAt, colorAt, setCaveFloor } from '../src/game/world/terrain.ts';
import { BUILDINGS, PROPS } from '../src/game/world/layout.ts';
import { fx } from '../src/game/systems/fx.ts';
import { disposeOwnedGroup } from '../src/game/scene/disposeOwnedGroup.ts';

test('every partner, special form and wild species has a real finite rig and complete clips', () => {
  for (const sp of [...PLAYABLE, ...WILD, ...GMAX_SPECIES]) {
    assert.ok(registry[sp.id], sp.id);
    const tpl = getTemplate(sp.id); tpl.group.updateMatrixWorld(true);
    assert.ok(tpl.h > 0 && Number.isFinite(tpl.h), sp.id);
    let count = 0;
    tpl.group.traverse((o) => { if (o.isMesh) { count++; assert.ok(Array.from(o.geometry.attributes.position.array).every(Number.isFinite), sp.id); } });
    assert.ok(count >= 3 && count < 250, `${sp.id}: ${count}`);
    const box = new THREE.Box3().setFromObject(tpl.group), size = box.getSize(new THREE.Vector3());
    assert.ok(size.toArray().every((v) => Number.isFinite(v) && v > 0 && v < 30), sp.id);
    for (const action of ['idle', 'walk', 'run', 'attack', 'cast', 'hurt', 'swim', 'fly', 'sleep']) assert.ok(tpl.clips.some((c) => c.name === action), `${sp.id}: ${action}`);
    for (const clip of tpl.clips) for (const track of clip.tracks) assert.ok(Array.from(track.values).every(Number.isFinite), `${sp.id}: ${clip.name}`);
  }
});
test('all partner evolutions have independently animated eyes; original gameplay heights remain unchanged', () => {
  const heights = { charmeleon: 1.28, combusken: 1.38, grovyle: 1.38, frogadier: 1.22, charizard: 2.2, blaziken: 2, sceptile: 2, greninja: 1.9 };
  for (const sp of PLAYABLE.filter((s) => s.id !== 'mewtwo')) {
    const tpl = getTemplate(sp.id);
    assert.equal(tpl.group.userData.partner, sp.id);
    assert.ok(tpl.group.getObjectByName('eyeL'), sp.id);
    assert.ok(tpl.clips.find((c) => c.name === 'sleep').tracks.some((t) => t.name === 'eyeL.scale'), sp.id);
    if (heights[sp.id]) assert.equal(tpl.h, heights[sp.id], sp.id);
  }
});
test('Gigantamax models retain their species skeleton, not the grey fallback, and do not bake giant scale', () => {
  for (const sp of GMAX_SPECIES) {
    const tpl = getTemplate(sp.id), base = getTemplate(sp.baseOf);
    assert.equal(tpl.group.userData.specialForm, sp.baseOf);
    assert.equal(tpl.h, base.h);
    assert.equal(tpl.group.scale.y, base.group.scale.y);
    assert.ok(tpl.group.getObjectByName('surgeCloud0'));
    assert.ok(tpl.group.getObjectByName('head'));
  }
});
test('wild identity includes biped Pikachu, Eevee tail, Vulpix six tails and species-paced gaits', () => {
  assert.ok(getTemplate('pikachu').group.getObjectByName('armL'));
  assert.equal(getTemplate('pikachu').group.getObjectByName('legFL'), undefined);
  assert.equal(getTemplate('eevee').group.getObjectByName('tail').children.length, 2);
  assert.equal(getTemplate('vulpix').group.getObjectByName('tail').children.length, 12); // Six two-part curved tails.
  const run = (id) => getTemplate(id).clips.find((c) => c.name === 'run').duration;
  assert.ok(run('rattata') < run('snorlax'));
});
test('form switches share geometry but never instance-owned damage materials or expressions', () => {
  for (const id of ['greninja-bond', 'charizard-mega-x', 'gmax-charizard', 'pikachu']) {
    const a = instantiate(id), b = instantiate(id);
    assert.notEqual(a.joints.eyeL, b.joints.eyeL);
    const previous = b.joints.eyeL.scale.y; a.joints.eyeL.scale.y = 0.1; assert.equal(b.joints.eyeL.scale.y, previous);
    assert.notEqual(a.mats[0], b.mats[0]);
    for (const m of [a, b]) { m.mixer.stopAllAction(); m.mixer.uncacheRoot(m.group.children[0]); m.mats.forEach((mat) => mat.dispose()); }
  }
});
test('presentation distinguishes contact, fire, water and grass without changing move data', () => {
  assert.deepEqual(['normal', 'fire', 'water', 'grass', 'electric'].map((t) => battleLook(t)), ['physical', 'embers', 'splash', 'leaves', 'energy']);
  assert.equal(battleLook('dark', true), 'physical');
});
test('camera sweep catches thin obstructions between old sample positions and permits open space', () => {
  const focus = { x: 0, y: 2, z: 0 }, dir = { x: 0, y: 0, z: 1 };
  assert.equal(safeCameraDistance(focus, dir, 9, () => false), 9);
  assert.ok(safeCameraDistance(focus, dir, 9, (_, __, z) => z >= 2.1 && z < 2.5) < 2.1);
  assert.equal(safeCameraDistance(focus, dir, 9, () => true), 0.3);
});
test('camera sees building walls/roofs, permits sky and cave interiors', () => {
  const b = BUILDINGS[0], y = heightAt(b.x, b.z);
  assert.equal(cameraBlocked(b.x, y + 1, b.z), true);
  assert.equal(cameraBlocked(b.x, y + b.h + 1, b.z), true);
  assert.equal(cameraBlocked(b.x, y + b.h + 20, b.z), false);
  setCaveFloor({ x: b.x, z: b.z, r: 60, y: -50, surfaceY: y });
  assert.equal(cameraBlocked(b.x, -45, b.z), false);
  assert.equal(cameraBlocked(b.x + 62, -45, b.z), true);
  assert.equal(cameraBlocked(b.x, -51, b.z), true);
  setCaveFloor(null);
});
test('exact-center obstacle collision resolves instead of trapping the player', () => {
  for (const b of [...BUILDINGS.slice(0, 20), ...PROPS.filter((p) => ['pillar', 'pylon', 'tent'].includes(p.kind)).slice(0, 20)]) {
    const p = { x: b.x, y: heightAt(b.x, b.z), z: b.z };
    assert.ok(collide(p, 0.5, 1).hit);
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z));
    assert.ok(p.x !== b.x || p.z !== b.z);
  }
});
test('terrain palette remains bounded across biome transitions', () => {
  const out = [];
  for (let x = -1000; x <= 1000; x += 31) for (let z = -1000; z <= 1000; z += 67) {
    colorAt(x, z, heightAt(x, z), 0.3, out);
    assert.ok(out.every((c) => Number.isFinite(c) && c >= 0 && c <= 1));
  }
});
test('effect reset immediately clears matrices, then allows clean reuse without growing pools', () => {
  fx.init(); fx.setScale(1);
  const mesh = fx.root.children.find((o) => o.isInstancedMesh), before = fx.root.children.length, m = new THREE.Matrix4();
  fx.emit(1, 2, 3, 0, 1, 0, '#ffffff', 1, 10); fx.update(0.02);
  mesh.getMatrixAt(0, m); assert.notEqual(m.elements[0], 0);
  fx.clear(); mesh.getMatrixAt(0, m); assert.equal(m.elements[0], 0);
  for (let i = 0; i < 30; i++) { fx.emit(0, 1, 0, 1, 1, 1, '#ffaa00', 0.2, 0.1); fx.update(0.2); fx.clear(); }
  assert.equal(fx.root.children.length, before);
});
test('transient scene cleanup disposes shared-in-group assets once and instance buffers', () => {
  const g = new THREE.Group(), geo = new THREE.BoxGeometry(), mat = new THREE.MeshBasicMaterial();
  const a = new THREE.Mesh(geo, mat), b = new THREE.InstancedMesh(geo, mat, 3); g.add(a, b);
  let geometries = 0, materials = 0, instances = 0;
  geo.addEventListener('dispose', () => geometries++); mat.addEventListener('dispose', () => materials++); b.addEventListener('dispose', () => instances++);
  disposeOwnedGroup(g);
  assert.deepEqual([geometries, materials, instances], [1, 1, 1]);
});

test('retiring a player model releases each cloned material and leaves shared geometry intact', () => {
  const model = instantiate('charizard-mega-x'), template = getTemplate('charizard-mega-x');
  let freed = 0, geometryFreed = 0;
  model.mats.forEach((m) => m.addEventListener('dispose', () => freed++));
  const geometries = new Set(); template.group.traverse((o) => { if (o.isMesh) geometries.add(o.geometry); });
  geometries.forEach((g) => g.addEventListener('dispose', () => geometryFreed++));
  disposeModel(model);
  assert.equal(freed, model.mats.length); assert.equal(geometryFreed, 0);
  const next = instantiate('charizard-mega-x'); assert.ok(next.mats.length > 0); disposeModel(next);
});
