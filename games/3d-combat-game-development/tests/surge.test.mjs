import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SURGE, createSurge, hasSurge, stepSurge, surgeEnemies, surgePosition } from '../src/game/surge.ts';

const player = { x: 0, z: 0 };
const random = () => 0.25;

test('surges appear on selected non-boss waves', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14].map(hasSurge), [false, true, false, true, false, false, true, false, true, false, true, true]);
});

test('rift position stays inside the arena and remains reachable from an edge', () => {
  for (const p of [player, { x: 22, z: 0 }, { x: -21, z: -10 }]) {
    const pos = surgePosition(p, 24, random);
    assert.ok(Math.hypot(pos.x, pos.z) <= 20.0001);
    assert.ok(Math.hypot(pos.x - p.x, pos.z - p.z) >= 6.9);
  }
});

test('a surge opens after its countdown and charging pauses outside the ring', () => {
  let state = createSurge(player, 24, random);
  assert.equal(state.phase, 'waiting');
  let result = stepSurge(state, SURGE.opensIn - 0.1, player);
  assert.equal(result.state.phase, 'waiting');
  assert.equal(result.event, null);
  result = stepSurge(result.state, 0.1, player);
  assert.equal(result.state.phase, 'active');
  assert.equal(result.event, 'opened');
  state = result.state;
  const inside = { x: state.x, z: state.z };
  result = stepSurge(state, 1, inside);
  assert.equal(result.state.charge, 1);
  result = stepSurge(result.state, 1, { x: 100, z: 100 });
  assert.equal(result.state.charge, 1);
  assert.equal(result.state.remaining, SURGE.duration - 2);
  assert.equal(state.charge, 0);
});

test('sealing a surge wins once and shows a short outcome notice', () => {
  let state = { ...createSurge(player, 24, random), phase: 'active' };
  let result = stepSurge(state, SURGE.charge, { x: state.x, z: state.z });
  assert.equal(result.event, 'sealed');
  assert.equal(result.state.phase, 'sealed');
  assert.equal(result.state.charge, SURGE.charge);
  result = stepSurge(result.state, SURGE.notice, player);
  assert.equal(result.state.phase, 'done');
  assert.equal(result.event, null);
  assert.equal(stepSurge(result.state, 1, player).state, result.state);
});

test('an ignored surge erupts and later waves add a mage', () => {
  const state = { ...createSurge(player, 24, random), phase: 'active' };
  const result = stepSurge(state, SURGE.duration, { x: 100, z: 100 });
  assert.equal(result.event, 'erupted');
  assert.equal(result.state.phase, 'erupted');
  assert.deepEqual(surgeEnemies(2), ['runner', 'runner', 'runner']);
  assert.deepEqual(surgeEnemies(4), ['runner', 'runner', 'mage']);
});
