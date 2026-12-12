import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS, SPELLS, RECIPES, NPCS, QUESTS, ITEMS } from '../data';
import { newProgress, useStore, maxHp, buildCost, shipStats } from '../store';
import { ISLAND_MAP, groundAt, radiusAt } from '../world';

test('Dawnwarden gear, spell slots and observatory form a playable content graph', () => {
  assert.equal(SPELLS[5].id, 'arcane');
  assert.equal(SPELLS[6].id, 'dawnward');
  assert.ok(WEAPONS.glaive.range > WEAPONS.sword.range);
  assert.ok(RECIPES.some(r => r.id === 'w:glaive'));
  const isle = ISLAND_MAP.aegis;
  assert.ok(Number.isFinite(groundAt(isle.x, isle.z)));
  assert.ok(radiusAt(isle, 1) > 0);
  for (const npc of NPCS) assert.ok(ISLAND_MAP[npc.island]);
  for (const q of QUESTS) {
    assert.ok(NPCS.some(n => n.id === q.giver));
    for (const [id] of q.rewards) assert.ok(ITEMS[id]);
  }
});

test('new game progression, crafting costs and quest gates remain bounded', () => {
  const p = newProgress();
  assert.equal(maxHp(p), 100);
  assert.ok(shipStats(p).maxHull > 0);
  assert.ok(buildCost('castle', 2).gold >= buildCost('castle', 1).gold);
  const oath = QUESTS.find(q => q.id === 'dawn_oath')!;
  useStore.setState({ ...p });
  assert.equal(useStore.getState().questAvailable(oath), false);
  useStore.setState({ level: 3 });
  assert.equal(useStore.getState().questAvailable(oath), true);
});
