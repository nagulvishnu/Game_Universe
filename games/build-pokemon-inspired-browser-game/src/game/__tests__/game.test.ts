import assert from 'node:assert/strict';
import {
  ITEMS, REGIONS, SHOP_HELD, SPECIES, STARTERS, TOURNAMENT,
  burstMoveOf, calcStats, formAt, maxHp, movesOf, rootOf, typeMult,
} from '../data';
import { Game, makeMon } from '../engine';
import { T, genRegion } from '../world';

// 1. Species, Starters, Tier-3 Apex Moves & Sovereign Synergy Burst
assert.equal(Object.keys(SPECIES).length, 44, 'Expected all 44 monster species');
for (const st of STARTERS) {
  const s1 = SPECIES[st];
  assert.ok(s1.lore && s1.lore.length > 10, `Starter ${st} should have lore`);
  assert.equal(rootOf(formAt(st, 40)), st);
}
const highLvl = makeMon('infernox', 45, 'solarfist');
const moves = movesOf(highLvl);
assert.equal(moves.length, 4);
assert.ok(moves.some((m) => m.power >= 110), 'Lv.45 Infernox should unlock Tier-3 Apex move');
const burst = burstMoveOf(highLvl);
assert.equal(burst.power, 120);
assert.equal(burst.burst, true);

// 2. Elemental Weapon Relics & Stat Boosts
for (const relic of ['solarfist', 'tidetrident', 'stormlance', 'gaiahammer']) {
  assert.ok(SHOP_HELD.includes(relic), `${relic} should be stocked in shop`);
  assert.ok(ITEMS[relic].boostTypes && ITEMS[relic].boostTypes!.length >= 3);
}
const plainStats = calcStats(makeMon('infernox', 30));
const armedStats = calcStats(makeMon('infernox', 30, 'solarfist'));
assert.ok(armedStats.atk > plainStats.atk, 'Solar Blade should increase holder ATK');
assert.equal(typeMult('electric', ['water', 'flying']), 4);

// 3. Regions, Town Landmarks (Fountains/Lamps) & Story NPCs
assert.equal(REGIONS.length, 9);
for (let i = 0; i < 9; i++) {
  const r = REGIONS[i];
  assert.ok(r.chapter.length > 5 && r.story.length > 15, `Region ${i} should have story chapter`);
  assert.ok(r.sageName && r.sageGift && ITEMS[r.sageGift], `Region ${i} sage should grant valid gift`);
  const m = genRegion(i);
  assert.ok(m.fountains.length >= 1, `Region ${i} should have town fountain`);
  assert.ok(m.lamps.length >= 3, `Region ${i} should have town street lamps`);
  assert.equal(m.npcs.length, 2, `Region ${i} should spawn Elder & Scout NPCs`);
  assert.equal(m.tiles[m.spawn.y * m.w + m.spawn.x], T.PATH, `Spawn must be on walkable path`);
}
assert.equal(TOURNAMENT.length, 3);

// 4. Engine: New Adventure, Town NPC Dialogue + Gift, and Synergy Overdrive Burst
const g = new Game();
g.startNew('embertail');
assert.equal(g.screen, 'world');
assert.equal(g.p.team.length, 1);

const map0 = g.getMap(0);
const sage = map0.npcs[0];
const beforeGreat = g.p.bag[sage.gift!] || 0;
assert.equal(g.talkToNpc(sage), true);
assert.ok(g.dialogue && g.dialogue.giftText, 'First talk to Elder should open dialogue and grant gift');
assert.ok((g.p.bag[sage.gift!] || 0) > beforeGreat, 'Gift item should be added to bag');
g.closeDialogue();
assert.equal(g.dialogue, null);

// Battle Synergy Overdrive test
g.startWild();
assert.equal(g.screen, 'battle');
assert.ok(g.battle);
g.battle!.synergy = 100;
assert.equal(g.canBurst(), true);
g.battle!.enemy[0].hp = maxHp(g.battle!.enemy[0]);
g.p.team[0].hp = Math.max(1, Math.floor(maxHp(g.p.team[0]) * 0.5));
const hpBefore = g.p.team[0].hp;
g.act({ t: 'burst' });
for (let step = 0; step < 60 && g.battle; step++) g.update(0.05);
assert.ok(g.p.team[0].hp > hpBefore || g.screen === 'world', 'Synergy Burst should heal active monster and strike foe');

console.log('✓ Monster Quest v2.0.0 — all gameplay, story, relic, town & burst checks passed!');
