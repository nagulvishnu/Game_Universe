import test from 'node:test';
import assert from 'node:assert/strict';
import { MOVES } from '../src/game/data/moves.ts';
import { ALL_SPECIES } from '../src/game/data/species.ts';
import { ITEMS } from '../src/game/data/items.ts';
import { QUESTS, QUEST_BY_ID } from '../src/game/data/quests.ts';
import { CAVES, CAVE_BY_ID, caveAt, caveInteriorAt } from '../src/game/data/caves.ts';
import { HIDDEN } from '../src/game/data/world.ts';
import { Z_CRYSTALS, Z_MOVES, GIGANTAMAX, GMAX_MOVES, MAX_MOVES, crystalForType, zMoveFor, maxMoveFor, gmaxFor } from '../src/game/data/transformations.ts';
import { initialMovesFor, repairMonMoves } from '../src/game/data/moveLogic.ts';

test('all Z-Crystals, Z-Moves and Max Moves reference real move/item data', () => {
  assert.equal(Z_CRYSTALS.length, 10);
  for (const c of Z_CRYSTALS) {
    assert.ok(ITEMS[c.item], `missing item ${c.item}`);
    assert.ok(Z_MOVES[c.move], `missing Z-Move ${c.move}`);
    assert.ok(MOVES[c.move], `Z-Move not registered in MOVES: ${c.move}`);
    assert.equal(crystalForType(c.type)?.id, c.id);
  }
  for (const m of Object.values(MAX_MOVES)) assert.ok(MOVES[m.id]);
  for (const m of Object.values(GMAX_MOVES)) assert.ok(MOVES[m.id]);
  assert.equal(new Set(Object.values(Z_MOVES).map((m) => m.kind)).size >= 4, true);
});

test('Z-Move requires an unlocked crystal, an owned crystal and a compatible equipped move', () => {
  const mon = { sp: 'charizard', moves: ['ember', 'flamethrower', '', ''] };
  const none = zMoveFor(mon, {}, []);
  assert.equal(none, null);
  const noMove = zMoveFor({ sp: 'snorlax', moves: ['tackle'] }, { zCrystalFire: 1 }, ['fire']);
  assert.equal(noMove, null);
  const ok = zMoveFor(mon, { zCrystalFire: 1 }, ['fire']);
  assert.ok(ok && ok.id === 'z-inferno');
});

test('Max and G-Max move mapping and eligibility are data-driven', () => {
  assert.equal(maxMoveFor('ember', ['fire'])?.type, 'fire');
  assert.equal(maxMoveFor('watergun', ['water'])?.type, 'water');
  assert.equal(maxMoveFor('tackle', ['normal'])?.type, 'normal');
  assert.equal(gmaxFor('charizard')?.move, 'gmax-wildfire');
  assert.equal(gmaxFor('pidgey'), null);
  assert.ok(Object.keys(GIGANTAMAX).length >= 4);
});

test('every cave has entrance/exit, rewards, quest, species and a valid boss key', () => {
  assert.equal(CAVES.length, 6);
  for (const c of CAVES) {
    assert.ok(CAVE_BY_ID[c.id]);
    assert.ok(HIDDEN.some((h) => h.id === c.id), `cave ${c.id} has no surface discovery`);
    assert.ok(QUEST_BY_ID[c.quest], `cave ${c.id} has no quest`);
    assert.ok(ITEMS[c.crystal], `cave ${c.id} has invalid crystal reward`);
    assert.ok(c.species.every((s) => ALL_SPECIES[s]), `cave ${c.id} has invalid species`);
    assert.ok(Math.abs(c.interior[0]) <= 1050 && Math.abs(c.interior[1]) <= 1050);
    assert.ok(caveAt(c.entrance[0], c.entrance[1], 2)?.id === c.id);
    assert.ok(caveInteriorAt(c.interior[0], c.interior[1])?.id === c.id);
    assert.ok(c.floorY < -20);
  }
});

test('all quest rewards and cave quest objectives are valid', () => {
  for (const q of QUESTS) {
    for (const k of Object.keys(q.reward.items ?? {})) assert.ok(ITEMS[k], `quest ${q.id} rewards missing item ${k}`);
  }
  for (const c of CAVES) {
    const q = QUEST_BY_ID[c.quest];
    assert.ok(q.objs.some((o) => o.type === 'discover' && o.key === c.id));
  }
});

test('new species have valid initial moves and evolution data', () => {
  for (const id of ['glimmer', 'radiance', 'emberling', 'blazeforce', 'frostrill', 'glacia', 'crystalix', 'prismara', 'depthfin', 'abyssfins']) {
    const sp = ALL_SPECIES[id];
    assert.ok(sp && sp.name && sp.types.length > 0 && sp.base.length === 4);
    const ids = initialMovesFor(id, 5);
    assert.ok(ids.length >= 2 && ids.every((m) => MOVES[m]), `${id} has invalid initial moves`);
    const mon = { sp: id, level: 5, learned: [], moves: ['', '', '', ''] };
    repairMonMoves(mon);
    assert.ok(mon.moves.filter(Boolean).length >= 2);
  }
  assert.equal(ALL_SPECIES['glimmer'].next?.to, 'radiance');
  assert.equal(ALL_SPECIES['crystalix'].next?.level, 22);
  for (const id of Object.keys(GIGANTAMAX)) assert.ok(ALL_SPECIES['gmax-' + id], `missing G-Max form for ${id}`);
});
