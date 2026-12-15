import test from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB } from 'fake-indexeddb';
import { packSave, unpackSave, writeSave, readSave, wipeSave, saveRecovery } from '../src/game/persist.ts';
import { objectiveEvidence, explorationCount, EXPLORATION_REWARDS } from '../src/game/data/campaign.ts';
import { savePosition, validPosition, restorePosition, START_POINT } from '../src/game/data/checkpoints.ts';
import { CAVES } from '../src/game/data/caves.ts';
import { INTERIORS } from '../src/game/data/interiors.ts';
import { flankingPoint, mayCommitAttack, EncounterEpochs } from '../src/game/data/tactics.ts';
import { MobileResolutionBudget } from '../src/game/data/performance.ts';
import { objectiveDestination, travelHint } from '../src/game/data/guidance.ts';
import { QUESTS } from '../src/game/data/quests.ts';
import '../src/game/models/index.ts';
import { EXPANSION_DETAILS } from '../src/game/models/expansion.ts';
import { getTemplate } from '../src/game/models/builder.ts';

const storage = new Map();
globalThis.localStorage = { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) };
globalThis.indexedDB = indexedDB;
const current = 'pw_save_backup', previous = 'pw_save_previous';
async function databasePut(key, env) {
  const db = await new Promise((resolve, reject) => { const r = indexedDB.open('pokeworld', 1); r.onsuccess = () => resolve(r.result); r.onerror = reject; });
  await new Promise((resolve, reject) => { const tx = db.transaction('saves', 'readwrite'); tx.objectStore('saves').put(env, key); tx.oncomplete = resolve; tx.onerror = reject; }); db.close();
}

test('save envelopes preserve versions 1–5 and reject corruption/future/invalid payloads', () => {
  const env = packSave({ value: 42 });
  for (let v = 1; v <= 5; v++) assert.equal(unpackSave({ ...env, v }).value, 42);
  for (const bad of [null, {}, { ...env, v: 6 }, { ...env, t: NaN }, { ...env, body: '{}' }, packSave([]), packSave(null)]) assert.equal(unpackSave(bad), null);
  assert.equal(unpackSave(env, (v) => typeof v.value === 'string'), null);
});
test('save snapshots immediately and serializes write/read/wipe without resurrecting old data', async () => {
  await wipeSave(); const live = { value: 1, nested: { hp: 10 } };
  const first = writeSave(live); live.nested.hp = 0;
  await first; assert.equal((await readSave()).nested.hp, 10);
  const saves = [writeSave({ value: 2 }), writeSave({ value: 3 })]; await Promise.all(saves);
  assert.equal((await readSave()).value, 3);
  assert.equal(unpackSave(JSON.parse(storage.get(previous))).value, 2);
  const pending = writeSave({ value: 4 }), wiping = wipeSave(); await Promise.all([pending, wiping]);
  assert.equal(await readSave(), null); assert.equal(storage.size, 0);
});
test('damaged newest generation recovers previous copy with a recovery signal', async () => {
  await wipeSave(); await writeSave({ value: 1 }); await writeSave({ value: 2 });
  const broken = { ...JSON.parse(storage.get(current)), body: 'broken' };
  storage.set(current, JSON.stringify(broken)); await databasePut('slot1', broken);
  assert.equal((await readSave()).value, 1); assert.equal(saveRecovery.recovered, true);
  assert.match(saveRecovery.source, /previous/);
});
test('structurally bad but checksummed newest save cannot mask valid previous save', async () => {
  await wipeSave(); await writeSave({ value: 1 }); await writeSave({ invalid: true });
  assert.equal((await readSave((d) => Number.isFinite(d.value))).value, 1);
  assert.equal(saveRecovery.recovered, true);
});
test('database and local mirrors survive either storage mechanism being unavailable', async () => {
  await wipeSave(); const originalDB = globalThis.indexedDB;
  globalThis.indexedDB = { open() { throw new Error('disabled'); } };
  assert.equal(await writeSave({ value: 10 }), true); assert.equal((await readSave()).value, 10);
  globalThis.indexedDB = originalDB; const local = globalThis.localStorage;
  globalThis.localStorage = { getItem() { throw Error('denied'); }, setItem() { throw Error('quota'); }, removeItem() {} };
  try { assert.equal(await writeSave({ value: 20 }), true); assert.equal((await readSave()).value, 20); }
  finally { globalThis.localStorage = local; }
  await wipeSave();
});
test('a blocked database times out rather than hanging the adventure', async () => {
  await wipeSave(); storage.set(current, JSON.stringify(packSave({ value: 55 })));
  const originalDB = globalThis.indexedDB; globalThis.indexedDB = { open: () => ({}) };
  try { const start = Date.now(); assert.equal((await readSave()).value, 55); assert.ok(Date.now() - start < 3000); }
  finally { globalThis.indexedDB = originalDB; }
});
const evidence = () => ({ freed: ['c_treecko'], bossesDone: ['ignis'], discRegions: ['skylands'], discLocs: ['h_one', 'h_two', 'forest'], flags: { puzzle_p_grove: true, 'event_talk:Elder': true }, inv: { starShard: 3 }, stats: { captures: 4, recruits: 2 }, mons: { o_charmander: { sp: 'charizard' } }, unlocked: { o_charmander: true } });
test('campaign evidence restores actions performed before their quest unlocked', () => {
  const s = evidence();
  for (const [type, key, n, expected] of [['free', 'c_treecko', 1, 1], ['boss', 'ignis', 1, 1], ['reach', 'skylands', 1, 1], ['discover', undefined, 4, 2], ['collect', 'starShard', 5, 3], ['puzzle', 'p_grove', 1, 1], ['talk', 'Elder', 1, 1], ['capture', undefined, 3, 3], ['final', undefined, 4, 1], ['boss', 'kade', 1, 0]]) assert.equal(objectiveEvidence({ type, key, n }, s), expected, type);
});
test('exploration excludes repeated visits and service markers', () => {
  assert.equal(explorationCount(['h_one', 'h_one', 'forest', 'v:town', 'c:camp', 'i_center']), 2);
  assert.deepEqual(EXPLORATION_REWARDS.map((r) => r.n), [4, 10, 20]);
});
test('every cave and interior saves at its surface entrance, siege uses previous checkpoint', () => {
  const p = { x: 860, y: -46, z: 860 }, fallback = { x: 10, y: 2, z: 30 };
  for (const c of CAVES) assert.deepEqual(savePosition(p, c.id, null, false, null), { x: c.entrance[0], y: 0, z: c.entrance[1] });
  for (const i of INTERIORS) assert.deepEqual(savePosition(p, null, i.id, false, null), { x: i.entrance[0], y: 0, z: i.entrance[1] });
  assert.deepEqual(savePosition(p, null, null, true, fallback), fallback);
  for (const bad of [null, { x: NaN, y: 0, z: 0 }, { x: 9999, y: 0, z: 0 }, { x: 0, y: -999, z: 0 }]) { assert.equal(validPosition(bad), false); assert.deepEqual(savePosition(bad, null, null, false, null), START_POINT); }
});
test('squad flanks alternate sides, attack budget stays bounded, cancellation isolates encounters', () => {
  const a = flankingPoint(1, 10, 0, 0, 0), b = flankingPoint(2, 10, 0, 0, 0);
  assert.ok(a.z > 0 && b.z < 0); assert.ok(Math.abs(Math.hypot(a.x, a.z) - 1.8) < 0.001);
  assert.equal(mayCommitAttack(1), true); assert.equal(mayCommitAttack(2), false);
  const epochs = new EncounterEpochs(), owner = {}, other = {}, token = epochs.token(owner);
  epochs.cancel(other); assert.equal(epochs.valid(owner, token), true);
  epochs.cancel(owner); assert.equal(epochs.valid(owner, token), false);
});
test('mobile resolution steps down with sustained load, recovers slowly, ignores background gaps', () => {
  const budget = new MobileResolutionBudget();
  for (let i = 0; i < 400; i++) budget.sample(1 / 20);
  assert.equal(budget.scale, 0.65);
  const before = budget.scale; budget.sample(10); budget.sample(NaN); assert.equal(budget.scale, before);
  for (let i = 0; i < 240 * 4; i++) budget.sample(1 / 60);
  assert.ok(budget.scale > 0.65 && budget.scale < 1);
  for (let i = 0; i < 6000; i++) budget.sample(1 / 60);
  assert.equal(budget.scale, 1);
});
test('main quest navigation resolves first rescues and matches map compass', () => {
  for (const id of ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm12']) assert.ok(objectiveDestination(QUESTS.find((q) => q.id === id).objs[0]), id);
  assert.equal(travelHint({ x: 0, z: 0 }, { x: 0, z: -100 }), '100 m N');
  assert.equal(travelHint({ x: 0, z: 0 }, { x: 100, z: 0 }), '100 m E');
});
test('all eighteen expansion species expose a unique detailed rig and finite animation tracks', () => {
  for (const id of EXPANSION_DETAILS) {
    const tpl = getTemplate(id);
    assert.equal(tpl.group.userData.expansionIdentity, id);
    assert.ok(tpl.group.getObjectByName('speciesDetail'), id);
    for (const clip of tpl.clips) for (const track of clip.tracks) assert.ok(Array.from(track.values).every(Number.isFinite), id);
  }
});

test('legacy underground coordinates migrate to the matching surface entrance without changing normal dives', () => {
  for (const c of CAVES) assert.deepEqual(restorePosition({ x: c.interior[0], y: c.floorY + 1, z: c.interior[1] }), { x: c.entrance[0], y: 0, z: c.entrance[1] });
  for (const i of INTERIORS) assert.deepEqual(restorePosition({ x: i.floor[0], y: i.floorY + 1, z: i.floor[1] }), { x: i.entrance[0], y: 0, z: i.entrance[1] });
  assert.deepEqual(restorePosition({ x: 20, y: -20, z: 550 }), { x: 20, y: -20, z: 550 });
});

test('quota failure while rotating previous local generation still permits primary replacement', async () => {
  await wipeSave(); storage.set(current, JSON.stringify(packSave({ value: 1 })));
  const db = globalThis.indexedDB, local = globalThis.localStorage;
  globalThis.indexedDB = { open() { throw Error('disabled'); } };
  globalThis.localStorage = { ...local, setItem(k, v) { if (k === previous) throw Error('quota'); storage.set(k, String(v)); } };
  try { assert.equal(await writeSave({ value: 2 }), true); assert.equal((await readSave()).value, 2); }
  finally { globalThis.indexedDB = db; globalThis.localStorage = local; }
});
