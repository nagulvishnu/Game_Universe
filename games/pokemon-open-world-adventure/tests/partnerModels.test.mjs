import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { getTemplate, instantiate, registry } from '../src/game/models/builder.ts';
import '../src/game/models/partners.ts';

const partners = ['charmander', 'torchic', 'treecko', 'froakie'];
const heights = [0.88, 0.72, 0.86, 0.78];
test('dedicated starter rigs retain IDs, gameplay heights and animation attachment joints', () => {
  partners.forEach((id, i) => {
    const tpl = getTemplate(id);
    assert.equal(tpl.group.userData.partner, id);
    assert.equal(tpl.h, heights[i]);
    for (const n of ['body', 'head', 'armL', 'armR', 'legL', 'legR', 'eyeL', 'eyeR']) assert.ok(tpl.group.getObjectByName(n), `${id}: ${n}`);
    for (const a of ['idle', 'walk', 'run', 'attack', 'cast', 'hurt', 'sleep', 'swim', 'fly']) assert.ok(tpl.clips.some((c) => c.name === a), `${id}: ${a}`);
  });
});
test('partner rigs have finite geometry, sane bounds and bounded mesh counts', () => {
  for (const id of partners) {
    const root = getTemplate(id).group;
    root.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
    assert.ok(size.x > 0.2 && size.x < 1.5, id);
    assert.ok(size.y > 0.5 && size.y < 1.3, id);
    let meshes = 0;
    root.traverse((o) => {
      if (!o.isMesh) return;
      meshes++;
      assert.ok(Array.from(o.geometry.attributes.position.array).every(Number.isFinite), `${id}: geometry`);
    });
    assert.ok(meshes <= 100, `${id}: ${meshes} meshes`);
  }
});
test('the four partners use distinct gait tracks and Froakie hops with paired legs', () => {
  const track = (id, joint) => getTemplate(id).clips.find((c) => c.name === 'run').tracks.find((t) => t.name === `${joint}.quaternion`);
  assert.notDeepEqual(Array.from(track('charmander', 'armL').values), Array.from(track('treecko', 'armL').values));
  const r = registry.froakie().rig;
  const tpl = getTemplate('froakie');
  const mixer = new THREE.AnimationMixer(r.root);
  mixer.clipAction(tpl.clips.find((c) => c.name === 'run')).play(); mixer.update(0.1);
  assert.ok(Math.abs(r.joints.legL.rotation.x - r.joints.legR.rotation.x) < 0.02);
  mixer.stopAllAction(); mixer.uncacheRoot(r.root);
});
test('blink and sleep expressions animate the eyes, without moving their anchors', () => {
  for (const id of partners) {
    const tpl = getTemplate(id), root = tpl.group.clone(true), eye = root.getObjectByName('eyeL');
    const pos = eye.position.clone(), mixer = new THREE.AnimationMixer(root);
    const idle = tpl.clips.find((c) => c.name === 'idle');
    mixer.clipAction(idle).play(); mixer.update(idle.duration * 9 / 14);
    assert.ok(eye.scale.y < 0.15, id); assert.deepEqual(eye.position.toArray(), pos.toArray());
    mixer.stopAllAction(); mixer.clipAction(tpl.clips.find((c) => c.name === 'sleep')).play(); mixer.update(0.2);
    assert.ok(eye.scale.y < 0.15, id);
    mixer.stopAllAction(); mixer.uncacheRoot(root);
  }
});
test('every animation remains finite and loops close without popping', () => {
  for (const id of partners) for (const clip of getTemplate(id).clips) {
    for (const track of clip.tracks) {
      assert.ok(Array.from(track.values).every(Number.isFinite), `${id}: ${clip.name}`);
      if (!['attack', 'cast', 'hurt', 'roll'].includes(clip.name)) {
        const n = track.getValueSize();
        assert.deepEqual(Array.from(track.values.slice(0, n)), Array.from(track.values.slice(-n)), `${id}: ${clip.name}: ${track.name}`);
      }
    }
  }
});
test('instances share immutable geometry but have independent face joints and damage materials', () => {
  const a = instantiate('charmander'), b = instantiate('charmander');
  assert.notEqual(a.joints.eyeL, b.joints.eyeL);
  const previous = b.joints.eyeL.scale.y; a.joints.eyeL.scale.y = 0.1; assert.equal(b.joints.eyeL.scale.y, previous);
  assert.notEqual(a.mats[0], b.mats[0]);
  a.flash(0.6); assert.notEqual(a.mats[0].emissive.getHex(), b.mats[0].emissive.getHex());
  for (const h of [a, b]) { h.mixer.stopAllAction(); h.mixer.uncacheRoot(h.group.children[0]); h.mats.forEach((m) => m.dispose()); }
});
