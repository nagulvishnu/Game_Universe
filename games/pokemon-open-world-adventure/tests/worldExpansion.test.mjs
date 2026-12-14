import test from 'node:test';
import assert from 'node:assert/strict';
import { REGIONS, REGION_BY_ID, CONNECTORS, BUMPS, LAKES, RIVERS, FLAT, FLOATING, VILLAGES, HIDDEN, ARENAS, WORLD_LIMIT } from '../src/game/data/world.ts';
import { UPDRAFTS } from '../src/game/world/layout.ts';
import { QUESTS, QUEST_BY_ID, AUTO_START } from '../src/game/data/quests.ts';
import { ITEMS } from '../src/game/data/items.ts';
import { WILD, ALL_SPECIES } from '../src/game/data/species.ts';
import { CAVES } from '../src/game/data/caves.ts';

const PHASE2_VILLAGES = ['willow', 'mossford', 'emberfall', 'cinderpeak', 'tidehaven', 'coralbay', 'riverside', 'foundry', 'cloudrest'];
const PHASE2_HIDDEN = ['h_willow', 'h_mosslake', 'h_highfalls', 'h_emberhot', 'h_ashwood', 'h_lavaview', 'h_tidefalls', 'h_coralisles', 'h_deepblue', 'h_riverside', 'h_foundry', 'h_cloudrest', 'h_skyisle', 'h_eastisle', 'h_hiddenpath', 'h_skybridge'];

test('all six regions and their original landmarks are preserved', () => {
  assert.equal(REGIONS.length, 6);
  for (const id of ['verdant', 'flame', 'azure', 'metropolis', 'skylands', 'sanctuary']) assert.ok(REGION_BY_ID[id]);
  for (const id of ['brookside', 'cinder', 'coralia', 'metro', 'nest']) assert.ok(VILLAGES.some((v) => v.id === id));
  for (const id of ['a_virizion', 'a_entei', 'a_suicune', 'a_raikou', 'a_rayquaza']) assert.ok(ARENAS.some((a) => a.id === id));
  assert.equal(CAVES.length, 6);
});

test('phase 2 settlements have terrain, flat ground, NPCs and valid regions', () => {
  for (const id of PHASE2_VILLAGES) {
    const v = VILLAGES.find((x) => x.id === id);
    assert.ok(v, `missing village ${id}`);
    assert.ok(REGION_BY_ID[v.region], `invalid region ${id}`);
    assert.ok(Math.abs(v.x) <= WORLD_LIMIT && Math.abs(v.z) <= WORLD_LIMIT);
    assert.ok(FLAT.some((f) => Math.hypot(f[0] - v.x, f[1] - v.z) < f[2] + v.r), `${id} has no flat ground`);
    assert.ok(CONNECTORS.some((c) => Math.hypot(c[0] - v.x, c[1] - v.z) < c[2] + v.r) || REGION_BY_ID[v.region].c, `${id} is disconnected`);
  }
});

test('new landmarks are unique, reachable and use valid rewards', () => {
  const ids = new Set();
  for (const h of HIDDEN) {
    assert.ok(!ids.has(h.id), `duplicate hidden id ${h.id}`); ids.add(h.id);
    assert.ok(REGION_BY_ID[h.region]);
    assert.ok(Math.abs(h.x) <= WORLD_LIMIT && Math.abs(h.z) <= WORLD_LIMIT);
    if (h.reward.item) assert.ok(ITEMS[h.reward.item], `invalid reward ${h.reward.item}`);
  }
  for (const id of PHASE2_HIDDEN) assert.ok(HIDDEN.some((h) => h.id === id), `missing landmark ${id}`);
  for (const c of CAVES) assert.ok(HIDDEN.some((h) => h.id === c.id), `cave entrance ${c.id} missing`);
});

test('new sky islands have updrafts and floating ground', () => {
  for (const id of ['h_skyisle', 'h_eastisle', 'h_skybridge']) {
    const h = HIDDEN.find((x) => x.id === id);
    const f = FLOATING.find((x) => Math.hypot(x.x - h.x, x.z - h.z) < x.r);
    assert.ok(f, `${id} is not on a floating island`);
    assert.ok(UPDRAFTS.some((u) => Math.hypot(u[0] - h.x, u[1] - h.z) < u[2] + f.r), `${id} is unreachable`);
  }
});

test('rivers, lakes, hills and connectors stay inside world bounds', () => {
  for (const c of CONNECTORS) assert.ok(Math.abs(c[0]) <= WORLD_LIMIT && Math.abs(c[1]) <= WORLD_LIMIT);
  for (const b of BUMPS) assert.ok(Math.abs(b[0]) <= WORLD_LIMIT && Math.abs(b[1]) <= WORLD_LIMIT);
  for (const l of LAKES) assert.ok(Math.abs(l[0]) <= WORLD_LIMIT && Math.abs(l[1]) <= WORLD_LIMIT && l[3] >= 0);
  for (const rv of RIVERS) for (const [x, z] of rv) assert.ok(Math.abs(x) <= WORLD_LIMIT && Math.abs(z) <= WORLD_LIMIT);
  assert.ok(RIVERS.length >= 4 && LAKES.length >= 8 && BUMPS.length >= 12 && CONNECTORS.length >= 20);
});

test('discovery quests reference real landmarks and are persisted via AUTO_START', () => {
  for (const id of ['qz2_wilds', 'qz2_ember', 'qz2_tide', 'qz2_city', 'qz2_sky']) {
    assert.ok(QUEST_BY_ID[id]);
    assert.ok(AUTO_START.includes(id));
    for (const ob of QUEST_BY_ID[id].objs) assert.ok(HIDDEN.some((h) => h.id === ob.key), `${id} references missing ${ob.key}`);
  }
  for (const q of QUESTS) for (const k of Object.keys(q.reward.items ?? {})) assert.ok(ITEMS[k]);
});

test('new species habitats are valid biomes and preserve their regions', () => {
  const biomes = new Set(['sea', 'beach', 'grass', 'forest', 'mountain', 'snow', 'volcanic', 'lava', 'ashforest', 'city', 'sanct']);
  for (const id of ['glimmer', 'radiance', 'emberling', 'blazeforce', 'frostrill', 'glacia', 'crystalix', 'prismara', 'depthfin', 'abyssfins']) {
    const sp = WILD.find((w) => w.id === id);
    assert.ok(sp.bio && sp.bio.length > 0, `${id} has no habitat tag`);
    for (const b of sp.bio) assert.ok(biomes.has(b), `${id} has invalid biome ${b}`);
    assert.ok(sp.reg?.length && sp.reg.every((r) => REGION_BY_ID[r]));
    assert.ok(ALL_SPECIES[id]);
  }
});
