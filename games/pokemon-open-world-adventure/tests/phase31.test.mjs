import test from 'node:test';
import assert from 'node:assert/strict';
import { UNDER_ZONES } from '../src/game/data/underwater.ts';
import { PUZZLES } from '../src/game/data/puzzles.ts';
import { LEGENDARIES } from '../src/game/data/legendaries.ts';
import { CHALLENGES } from '../src/game/data/challenges.ts';
import { ALL_SPECIES, WILD, GUARDIANS } from '../src/game/data/species.ts';
import { ITEMS } from '../src/game/data/items.ts';
import { ARENAS, REGION_BY_ID, WORLD_LIMIT } from '../src/game/data/world.ts';
import { QUEST_BY_ID, AUTO_START } from '../src/game/data/quests.ts';
import { initialMovesFor, repairMonMoves } from '../src/game/data/moveLogic.ts';
import { MOVES } from '../src/game/data/moves.ts';

test('underwater zones have valid depths, rewards and species', () => {
  for (const z of UNDER_ZONES) {
    assert.ok(REGION_BY_ID[z.region]);
    assert.ok(Math.abs(z.x) <= WORLD_LIMIT && Math.abs(z.z) <= WORLD_LIMIT);
    assert.ok(z.floorY < -5 && z.floorY < z.surfaceY);
    assert.ok(z.species.every((s) => ALL_SPECIES[s]), `${z.id} invalid species`);
    assert.ok(ITEMS[z.treasure.item] && ITEMS[z.relic.item]);
    assert.ok(z.treasure.coins > 0);
  }
});

test('puzzles are solvable with ordered switches and valid rewards', () => {
  for (const p of PUZZLES) {
    assert.ok(p.switches.length >= 3);
    assert.ok(p.switches.every((s) => Number.isFinite(s.x) && Number.isFinite(s.z) && s.label));
    assert.ok(ITEMS[p.reward.item] && p.reward.n > 0);
    assert.ok(p.clue.length > 10);
  }
});

test('legendary encounters have complete species, arenas and conditions', () => {
  for (const l of LEGENDARIES) {
    assert.ok(ALL_SPECIES[l.species] && GUARDIANS.some((s) => s.id === l.species));
    assert.ok(ARENAS.some((a) => a.boss === l.boss && a.id), `${l.id} missing arena`);
    assert.ok(l.condition && l.conditionText && ITEMS[l.reward.item]);
    const ids = initialMovesFor(l.species, 30);
    assert.ok(ids.length >= 2 && ids.every((m) => MOVES[m]));
  }
});

test('battle challenges use valid opponents and rewards', () => {
  for (const c of CHALLENGES) {
    assert.ok(ALL_SPECIES[c.opponent] && WILD.some((s) => s.id === c.opponent));
    assert.ok(REGION_BY_ID[c.region] && ITEMS[c.reward.item] && c.reward.coins > 0);
  }
});

test('new aquatic species have full moves and evolution', () => {
  for (const id of ['glimmerfin', 'luminara']) {
    const sp = WILD.find((w) => w.id === id);
    assert.ok(sp && sp.bio?.length && sp.reg?.length);
    const ids = initialMovesFor(id, 5);
    assert.ok(ids.length >= 2 && ids.every((m) => MOVES[m]));
    const mon = { sp: id, level: 5, learned: [], moves: ['', '', '', ''] };
    repairMonMoves(mon);
    assert.ok(mon.moves.filter(Boolean).length >= 2);
  }
  assert.equal(ALL_SPECIES.glimmerfin.next.to, 'luminara');
});

test('phase 3.1 quests reference real data and are migration-safe', () => {
  for (const id of ['qz4_depth', 'qz4_puzzle', 'qz4_legends', 'qz4_trials']) {
    assert.ok(QUEST_BY_ID[id] && AUTO_START.includes(id));
    for (const k of Object.keys(QUEST_BY_ID[id].reward.items ?? {})) assert.ok(ITEMS[k]);
  }
  const q = QUEST_BY_ID.qz4_depth;
  assert.ok(q.objs.some((o) => o.key === 'u_temple'));
  assert.ok(LEGENDARIES.some((l) => l.id === 'l_abyssor'));
});
