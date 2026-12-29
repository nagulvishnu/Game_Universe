import assert from 'node:assert/strict';
import { test } from 'node:test';
import { UPGRADES } from '../src/game/data.ts';
import { advanceContract, availableUpgrades, getBlessings, pickUpgrades, wavePlan } from '../src/game/progression.ts';
import { mergeRecords, readRecords, writeRecords } from '../src/game/records.ts';

const random = () => 0.42;

test('early waves introduce enemies deliberately and retain the original encounter sizes', () => {
  const one = wavePlan(1, random);
  assert.equal(one.enemies.length, 7);
  assert.deepEqual([...new Set(one.enemies)].sort(), ['grunt', 'runner']);
  assert.equal(one.contract.id, 'combo');
  assert.equal(wavePlan(2, random).enemies.filter((e) => e === 'mage').length, 3);
  assert.equal(wavePlan(3, random).enemies.filter((e) => e === 'brute').length, 2);
  assert.equal(wavePlan(4, random).enemies.length, 14);
  assert.equal(wavePlan(5, random).enemies[0], 'boss');
  assert.equal(wavePlan(5, random).enemies.length, 12);
  assert.equal(wavePlan(5, random).contract.id, 'boss');
});

test('later waves vary by theme, keep boss cadence and provide brute contracts', () => {
  assert.notEqual(wavePlan(6, random).name, wavePlan(7, random).name);
  assert.equal(wavePlan(8, random).contract.id, 'brute');
  assert.ok(wavePlan(8, random).enemies.filter((e) => e === 'brute').length >= 2);
  assert.equal(wavePlan(10, random).enemies.filter((e) => e === 'boss').length, 1);
  assert.equal(wavePlan(15, random).enemies.filter((e) => e === 'boss').length, 1);
  assert.equal(wavePlan(11, random).enemies.filter((e) => e === 'boss').length, 0);
});

test('combo contract keeps the best combo, rewards once and ignores irrelevant events', () => {
  let c = wavePlan(1).contract;
  assert.equal(advanceContract(c, 'hurt'), c);
  c = advanceContract(c, 'hit', 6);
  assert.equal(c.progress, 6);
  c = advanceContract(c, 'hit', 2);
  assert.equal(c.progress, 6);
  c = advanceContract(c, 'hit', 8);
  assert.equal(c.status, 'complete');
  assert.equal(c.progress, c.goal);
  assert.equal(advanceContract(c, 'hit', 15), c);
});

test('flawless can only succeed at clear and fails after taking damage', () => {
  const c = wavePlan(2).contract;
  assert.equal(advanceContract(c, 'kill'), c);
  assert.equal(advanceContract(c, 'clear').status, 'complete');
  const failed = advanceContract(c, 'hurt');
  assert.equal(failed.status, 'failed');
  assert.equal(advanceContract(failed, 'clear'), failed);
});

test('contracts only progress on their own event', () => {
  assert.equal(advanceContract(wavePlan(3).contract, 'kill').progress, 0);
  assert.equal(advanceContract(wavePlan(3).contract, 'freeze').progress, 1);
  assert.equal(advanceContract(wavePlan(4).contract, 'perfect').status, 'complete');
  assert.equal(advanceContract(wavePlan(5).contract, 'boss').status, 'complete');
  assert.equal(advanceContract(wavePlan(6).contract, 'kill').progress, 1);
});

test('upgrade offers exclude capped blessings and rerolls prefer fresh choices', () => {
  assert.equal(availableUpgrades(UPGRADES, { boom: 1 }).some((u) => u.id === 'boom'), false);
  assert.equal(availableUpgrades(UPGRADES, { dash: 3 }).some((u) => u.id === 'dash'), false);
  const first = pickUpgrades(UPGRADES, {}, [], random);
  const second = pickUpgrades(UPGRADES, {}, first, random);
  assert.equal(first.length, 3);
  assert.equal(new Set(first.map((u) => u.id)).size, 3);
  assert.equal(second.some((u) => first.some((old) => old.id === u.id)), false);
  assert.deepEqual(pickUpgrades(UPGRADES, Object.fromEntries(UPGRADES.map((u) => [u.id, u.maxStacks])), [], random), []);
  assert.deepEqual(getBlessings(UPGRADES, { power: 2, boom: 1 }), [{ id: 'power', name: "Titan's Might", icon: '✊', count: 2 }, { id: 'boom', name: 'Volatile Souls', icon: '✹', count: 1 }]);
});

test('records persist safely and track independent personal bests', () => {
  const map = new Map();
  const storage = { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
  assert.deepEqual(readRecords(storage), { score: 0, wave: 0, combo: 0 });
  const first = mergeRecords(readRecords(storage), { score: 250, wave: 2, combo: 8 });
  assert.equal(first.newBest, true);
  writeRecords(first.record, storage);
  assert.deepEqual(readRecords(storage), first.record);
  const next = mergeRecords(first.record, { score: 150, wave: 3, combo: 12 });
  assert.equal(next.newBest, false);
  assert.deepEqual(next.record, { score: 250, wave: 3, combo: 12 });
  assert.deepEqual(readRecords({ getItem: () => '{invalid' }), { score: 0, wave: 0, combo: 0 });
  assert.deepEqual(readRecords({ getItem: () => JSON.stringify({ score: -4, wave: 'bad', combo: 2.7 }) }), { score: 0, wave: 0, combo: 2 });
  assert.doesNotThrow(() => writeRecords(first.record, { setItem: () => { throw new Error('blocked'); } }));
});
