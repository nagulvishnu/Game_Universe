import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_SPECIES, WILD } from '../src/game/data/species.ts';
import { MOVES } from '../src/game/data/moves.ts';
import { initialMovesFor, repairMonMoves, validMoveIds, switchBlockReason, TYPE_FALLBACK } from '../src/game/data/moveLogic.ts';

const basics = ['tackle', 'scratch', 'pound', 'peck'];
const isNonUlt = (id) => !!MOVES[id] && !MOVES[id].ult;

test('every species receives valid initial moves', () => {
  for (const id of Object.keys(ALL_SPECIES)) {
    const ids = initialMovesFor(id, 5);
    assert.ok(ids.length >= 2, `${id} got too few moves: ${ids}`);
    assert.ok(ids.length <= 4, `${id} got too many moves: ${ids}`);
    assert.equal(new Set(ids).size, ids.length, `${id} has duplicate moves`);
    for (const mv of ids) assert.ok(MOVES[mv], `${id} got nonexistent move ${mv}`);
    assert.ok(ids.some(isNonUlt), `${id} has no usable non-ultimate move`);
  }
});

test('initial moves respect identity and original learnsets', () => {
  assert.deepEqual(initialMovesFor('charmander', 5), ['scratch', 'ember', 'flamethrower']);
  assert.ok(initialMovesFor('caterpie', 5).includes('tackle'));
  assert.ok(initialMovesFor('pikachu', 5).includes('wspark'));
  assert.ok(initialMovesFor('magikarp', 5).includes('tackle'));
  assert.ok(initialMovesFor('charizard', 16).includes('blastburn'));
});

test('missing learnset fallback covers every type and never invents move ids', () => {
  for (const ids of Object.values(TYPE_FALLBACK)) {
    assert.ok(ids.length > 0);
    for (const id of ids) assert.ok(MOVES[id], `fallback references missing move ${id}`);
  }
  const noLearn = ALL_SPECIES['charizard-mega-x'];
  assert.ok(!noLearn.learn && !noLearn.mv);
  const ids = initialMovesFor(noLearn.id, 5);
  assert.ok(ids.length >= 2 && ids.every((id) => !!MOVES[id]));
  assert.ok(ids.some((id) => ['wember', 'ember', 'firepunch', 'flamethrower', 'wdragon', 'dragonclaw', 'dragonrage'].includes(id)));
  assert.deepEqual(initialMovesFor('not-a-species', 5), basics.slice(0, 3));
});

test('repair fills empty move sets for all wild species', () => {
  for (const sp of WILD) {
    const mon = { sp: sp.id, level: 5, learned: [], moves: ['', '', '', ''] };
    assert.equal(repairMonMoves(mon), true);
    assert.ok(mon.learned.length >= 2, `${sp.id} learned too little`);
    for (const id of mon.learned) assert.ok(MOVES[id]);
    assert.equal(mon.moves.length, 4);
    assert.ok(mon.moves[0] && isNonUlt(mon.moves[0]), `${sp.id} has no first move`);
    for (let i = 0; i < 3; i++) if (mon.moves[i]) assert.ok(isNonUlt(mon.moves[i]));
    if (mon.moves[3]) assert.ok(MOVES[mon.moves[3]].ult);
    assert.equal(repairMonMoves(mon), false, 'repair must be idempotent');
  }
});

test('move validation drops nonexistent ids and keeps valid ones', () => {
  assert.deepEqual(validMoveIds(['nope', null, 42, 'tackle', 'tackle', 'ember']), ['tackle', 'ember']);
  const mon = { sp: 'pidgey', level: 5, learned: ['nope', 'gust'], moves: ['nope', 'gust', '', 'nope'] };
  assert.equal(repairMonMoves(mon), true);
  assert.deepEqual(mon.learned.slice(0, 1), ['gust']);
  assert.ok(!mon.learned.includes('nope'));
  assert.ok(!mon.moves.includes('nope'));
  assert.equal(mon.moves[1], 'gust');
});

const view = (extra = {}) => ({
  slots: ['o_charmander', 'o_torchic', 'o_treecko', 'o_froakie', 'w5', 'w6'],
  mons: {
    o_charmander: { hp: 40, orig: true }, o_torchic: { hp: 0, orig: true },
    o_treecko: { hp: 40, orig: true }, o_froakie: { hp: 40, orig: true },
    w5: { hp: 30 }, w6: { hp: 25 },
    ...extra,
  },
  unlocked: { o_charmander: true, o_torchic: true, o_treecko: true, o_froakie: true, w5: true, w6: true },
});

test('switching accepts slot 5 and slot 6 captured Pokémon', () => {
  assert.equal(switchBlockReason(view(), 'w5', 'o_charmander'), null);
  assert.equal(switchBlockReason(view(), 'w6', 'o_charmander'), null);
});

test('switching does not require four equipped moves', () => {
  const v = view({ w5: { hp: 30, moves: ['gust'] } });
  assert.equal(switchBlockReason(v, 'w5', 'o_charmander'), null);
  assert.equal(switchBlockReason(v, 'six', 'o_charmander'), 'That Pokémon is not in your active team.');
  assert.equal(switchBlockReason(v, 'o_torchic', 'o_charmander'), 'That Pokémon has fainted.');
  assert.equal(switchBlockReason(view({ w5: { hp: 0 } }), 'w5', 'o_charmander'), 'That Pokémon has fainted.');
  assert.ok(switchBlockReason({ ...view(), unlocked: { o_charmander: true } }, 'o_treecko', 'o_charmander').includes('rescue them'));
  assert.equal(switchBlockReason({ ...view(), unlocked: { o_charmander: true, w5: true } }, 'w5', 'o_charmander'), null);
});

test('zero-move Pokémon are repaired before becoming active', () => {
  const mon = { sp: 'caterpie', level: 5, learned: [], moves: ['', '', '', ''] };
  assert.equal(switchBlockReason(view({ w5: { hp: 30, ...mon } }), 'w5', 'o_charmander'), null);
  repairMonMoves(mon);
  assert.ok(mon.moves.filter(Boolean).length >= 2);
  assert.equal(switchBlockReason(view({ w5: { hp: 30, ...mon } }), 'w5', 'o_charmander'), null);
});

test('repair preserves valid equipped moves and individual progression', () => {
  const mon = { sp: 'vulpix', level: 12, learned: ['wember', 'bite'], moves: ['wember', 'bite', '', ''], xp: 88, fr: 62 };
  const other = { sp: 'pidgey', level: 4, learned: ['gust'], moves: ['gust', '', '', ''], xp: 12, fr: 40 };
  const snapshot = JSON.stringify(other);
  repairMonMoves(mon);
  assert.equal(mon.moves[0], 'wember');
  assert.equal(mon.moves[1], 'bite');
  assert.equal(mon.xp, 88);
  assert.equal(mon.fr, 62);
  assert.equal(JSON.stringify(other), snapshot, 'another Pokémon must not change');
});

test('repaired move data survives save/load serialization', () => {
  const mon = { sp: 'caterpie', level: 5, learned: [], moves: ['', '', '', ''] };
  repairMonMoves(mon);
  const loaded = JSON.parse(JSON.stringify(mon));
  assert.deepEqual(loaded, mon);
  assert.equal(repairMonMoves(loaded), false);
  assert.ok(loaded.moves.filter(Boolean).length >= 2);
});
