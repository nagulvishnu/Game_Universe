import test from 'node:test';
import assert from 'node:assert/strict';
import { transformBlock, canStartMax, maxDuration, maxScale, maxHpBoost, restoredStats, zUseError, zAfterBattle, consumeZ, DYNAMAX_DURATION_SECONDS } from '../src/game/data/transformRules.ts';
import { GIGANTAMAX, GMAX_MOVES, gmaxFor, maxMoveFor } from '../src/game/data/transformations.ts';

const idle = { evolving: false, mega: false, maxActive: false, zBusy: false, ultBusy: false, locked: false };
const powers = { max: true, gmax: ['charizard'] };

test('mutually exclusive transformations are rejected', () => {
  assert.equal(transformBlock(idle), null);
  assert.ok(transformBlock({ ...idle, mega: true }));
  assert.ok(transformBlock({ ...idle, maxActive: true }));
  assert.ok(transformBlock({ ...idle, evolving: true }));
  assert.ok(transformBlock({ ...idle, zBusy: true }));
  assert.ok(transformBlock({ ...idle, ultBusy: true }));
  assert.ok(transformBlock({ ...idle, locked: true }));
});

test('Dynamax and Gigantamax eligibility uses explicit unlock data', () => {
  assert.equal(canStartMax(idle, powers, 'dynamax', 'charizard', GIGANTAMAX), null);
  assert.equal(canStartMax(idle, powers, 'gigantamax', 'charizard', GIGANTAMAX), null);
  assert.ok(canStartMax(idle, powers, 'gigantamax', 'snorlax', GIGANTAMAX));
  assert.ok(canStartMax(idle, powers, 'gigantamax', 'pidgey', GIGANTAMAX));
  assert.ok(canStartMax(idle, { max: false, gmax: [] }, 'dynamax', 'charizard', GIGANTAMAX));
  assert.ok(canStartMax({ ...idle, mega: true }, powers, 'dynamax', 'charizard', GIGANTAMAX));
});

test('Dynamax duration, scale, HP boost and restoration are deterministic', () => {
  assert.equal(DYNAMAX_DURATION_SECONDS, 30);
  assert.equal(maxDuration(), 30);
  assert.equal(maxDuration(30), 30);
  assert.ok(maxScale('gigantamax') > maxScale('dynamax'));
  assert.ok(maxHpBoost > 1);
  const base = { scale: 1.12, height: 2, radius: 0.7, maxHp: 200, hp: 150 };
  const r = restoredStats({ ...base, hp: 500 });
  assert.equal(r.maxHp, 200);
  assert.equal(r.hp, 200);
  assert.deepEqual({ scale: r.scale, height: r.height, radius: r.radius }, { scale: 1.12, height: 2, radius: 0.7 });
});

test('Z-Move is once per battle, crystals are never consumed, energy resets after combat', () => {
  assert.equal(zUseError({ charge: 0, used: false }), 'Z-Energy is not charged yet.');
  assert.equal(zUseError({ charge: 100, used: false }), null);
  const spent = consumeZ();
  assert.deepEqual(spent, { charge: 0, used: true });
  assert.ok(zUseError(spent));
  assert.deepEqual(zAfterBattle(), { charge: 0, used: false });
  assert.equal(zUseError(zAfterBattle()), 'Z-Energy is not charged yet.');
});

test('G-Max moves are species-specific and beat generic Max Moves', () => {
  for (const [sp, def] of Object.entries(GIGANTAMAX)) {
    assert.ok(GMAX_MOVES[def.move], `missing G-Max move for ${sp}`);
    assert.ok(GMAX_MOVES[def.move].power > (maxMoveFor('tackle', ['normal'])?.power ?? 999));
  }
  assert.equal(gmaxFor('garchomp'), null);
  assert.equal(GMAX_MOVES['gmax-wildfire'].id, 'gmax-wildfire');
});
