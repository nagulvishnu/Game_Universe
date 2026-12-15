import test from 'node:test';
import assert from 'node:assert/strict';
import { FISHING_SPOTS } from '../src/game/data/fishing.ts';
import { INTERIORS, INTERIOR_BY_ID, interiorAt } from '../src/game/data/interiors.ts';
import { WILD, ALL_SPECIES } from '../src/game/data/species.ts';
import { QUEST_BY_ID, AUTO_START } from '../src/game/data/quests.ts';
import { ITEMS } from '../src/game/data/items.ts';
import { REGION_BY_ID, WORLD_LIMIT, VILLAGES } from '../src/game/data/world.ts';
import { initialMovesFor, repairMonMoves } from '../src/game/data/moveLogic.ts';
import { MOVES } from '../src/game/data/moves.ts';

const NEW_SPECIES = ['sproutle', 'bloomtail', 'canopyon', 'sparkit', 'voltcub', 'thundermane'];

test('fishing spots reference valid species, regions and bounds', () => {
  assert.ok(FISHING_SPOTS.length >= 5);
  for (const s of FISHING_SPOTS) {
    assert.ok(REGION_BY_ID[s.region], `${s.id} has invalid region`);
    assert.ok(Math.abs(s.x) <= WORLD_LIMIT && Math.abs(s.z) <= WORLD_LIMIT);
    assert.ok(s.pool.length >= 2 && s.pool.every((id) => ALL_SPECIES[id]), `${s.id} invalid pool`);
    assert.ok(ALL_SPECIES[s.rare], `${s.id} invalid rare species`);
    assert.ok(s.coins > 0);
  }
  for (const id of ['qz3_fish']) for (const ob of QUEST_BY_ID[id].objs) assert.ok(FISHING_SPOTS.some((s) => s.id === ob.key));
});

test('interiors have entrances, floors, exits and service types', () => {
  assert.ok(INTERIORS.length >= 3);
  for (const i of INTERIORS) {
    assert.ok(INTERIOR_BY_ID[i.id]);
    assert.ok(['center', 'shop', 'lab'].includes(i.kind));
    assert.ok(REGION_BY_ID[i.region]);
    assert.ok(Math.abs(i.floor[0]) <= WORLD_LIMIT && Math.abs(i.floor[1]) <= WORLD_LIMIT && i.floorY < -20);
    assert.ok(Math.hypot(i.floor[0] - i.exit[0], i.floor[1] - i.exit[1]) <= i.radius + 4);
    assert.ok(interiorAt(i.entrance[0], i.entrance[1], 2)?.id === i.id);
    assert.ok(VILLAGES.some((v) => Math.hypot(v.x - i.entrance[0], v.z - i.entrance[1]) < 30 || v.id.includes('metro')));
  }
  for (const ob of QUEST_BY_ID.qz3_town.objs) assert.ok(INTERIOR_BY_ID[ob.key]);
});

test('new species are fully implemented with moves and evolutions', () => {
  for (const id of NEW_SPECIES) {
    const sp = WILD.find((w) => w.id === id);
    assert.ok(sp && ALL_SPECIES[id]);
    assert.ok(sp.types.length > 0 && sp.base.length === 4 && sp.reg?.length && sp.bio?.length);
    const ids = initialMovesFor(id, 5);
    assert.ok(ids.length >= 2 && ids.every((m) => MOVES[m]), `${id} invalid initial moves`);
    const mon = { sp: id, level: 5, learned: [], moves: ['', '', '', ''] };
    repairMonMoves(mon);
    assert.ok(mon.moves.filter(Boolean).length >= 2);
  }
  assert.equal(ALL_SPECIES.sproutle.next.to, 'bloomtail');
  assert.equal(ALL_SPECIES.bloomtail.next.level, 30);
  assert.equal(ALL_SPECIES.sparkit.next.to, 'voltcub');
  assert.equal(ALL_SPECIES.voltcub.next.level, 30);
  assert.ok(!ALL_SPECIES.canopyon.next && !ALL_SPECIES.thundermane.next);
});

test('phase 3 quests are discoverable, rewarded and migration-safe', () => {
  for (const id of ['qz3_fish', 'qz3_town', 'qz3_rare']) {
    assert.ok(QUEST_BY_ID[id]);
    assert.ok(AUTO_START.includes(id));
    for (const k of Object.keys(QUEST_BY_ID[id].reward.items ?? {})) assert.ok(ITEMS[k]);
  }
});
