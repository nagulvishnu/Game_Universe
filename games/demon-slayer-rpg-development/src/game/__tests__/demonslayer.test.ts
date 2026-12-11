import assert from 'node:assert/strict';
import { CHARACTERS, CHAR_BY_ID, CORPS_CHRONICLES, NPC_LOOKS } from '../data/characters';
import { ALL_SKILLS, STYLES } from '../data/styles';
import { EQUIPMENT, ITEMS, SHOP, SWORDS } from '../data/items';
import { REGIONS, REGION_BY_ID } from '../data/regions';
import { QUEST_BY_ID, SIDE, STORY, TRIALS } from '../data/quests';
import { computeStats } from '../engine/stats';
import { buildRig } from '../engine/rig';
import { useStore } from '../store';

let passed = 0;
function suite(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

console.log('Running Demon Slayer: The Breathing World v2.0.0 checks...');

suite('14 Breathing Styles, 14 Playable Slayers, Ubuyashiki Sanctuary & Chronicles', () => {
  assert.equal(Object.keys(STYLES).length, 14, 'Expected 14 Breathing Styles including Flower and Moon');
  assert.ok(STYLES.flower && STYLES.flower.forms.length === 6);
  assert.ok(STYLES.moon && STYLES.moon.forms.length === 6);
  assert.ok(ALL_SKILLS.flower6 && ALL_SKILLS.moon7);

  assert.equal(CHARACTERS.length, 14, 'Expected 14 playable characters');
  assert.ok(CHAR_BY_ID.kanao && CHAR_BY_ID.kanao.style === 'flower');
  assert.ok(CHAR_BY_ID.yoriichi && CHAR_BY_ID.yoriichi.style === 'sun');
  assert.ok(NPC_LOOKS.ubuyashiki && NPC_LOOKS.kotetsu);

  assert.equal(REGIONS.length, 14, 'Expected 14 Taisho regions including Ubuyashiki Sanctuary');
  const ubu = REGION_BY_ID.ubuyashiki;
  assert.ok(ubu && ubu.unlock === 1);
  assert.ok(ubu.npcs.some((n) => n.id === 'oyakata') && ubu.npcs.some((n) => n.smith) && ubu.npcs.some((n) => n.shop));

  assert.equal(STORY.length, 12);
  assert.equal(TRIALS.length, 7, 'Expected 7 Trials including Kanao and Yoriichi');
  assert.ok(SIDE.some((q) => q.id === 's_sanctuary'));
  assert.equal(CORPS_CHRONICLES.length, 6, 'Expected 6 Corps Chronicles lore scrolls');

  assert.equal(Object.keys(SWORDS).length, 8, 'Expected 8 Nichirin blades');
  assert.ok(SWORDS.sw_crimson && SWORDS.sw_moonlight);
  assert.ok(EQUIPMENT.haori_sun && EQUIPMENT.charm_mark && ITEMS.crimson_elixir);
  assert.ok(SHOP.includes('sw_crimson') && SHOP.includes('crimson_elixir'));
});

suite('Store progression, Yoriichi Trial unlock, Crimson Nichirin forging & stats', () => {
  const st = useStore.getState();
  st.newGame();
  st.completeQuest(QUEST_BY_ID.ch1);
  assert.ok(useStore.getState().profile.regions.includes('ubuyashiki'), 'Chapter 1 unlocks Ubuyashiki Sanctuary');

  st.completeQuest(QUEST_BY_ID.trial_yoriichi);
  assert.ok(useStore.getState().profile.unlockedChars.includes('yoriichi'), 'Trial unlocks Yoriichi Tsugikuni');

  st.switchChar('yoriichi');
  assert.equal(useStore.getState().profile.activeChar, 'yoriichi');

  st.addSen(15000);
  st.addItem('steel_shard', 10);
  assert.equal(st.buy('sw_crimson'), true);
  assert.equal(st.buy('haori_sun'), true);
  assert.equal(st.buy('charm_mark'), true);

  st.equipSword('sw_crimson');
  assert.equal(st.upgradeSword('sw_crimson'), true);
  st.equipGear('haori', 'haori_sun');
  st.equipGear('charm', 'charm_mark');

  const stats = computeStats(useStore.getState().profile);
  assert.ok(stats.atk > 40, 'Yoriichi with Ancestral Crimson Nichirin +1 should exceed 40 ATK');
  assert.equal(stats.burn, true);
  assert.ok(stats.steal >= 0.05);
  assert.ok(stats.crit > 0.35);
});

suite('3D Slayer Rig, Tsuba Guard & Crimson Nichirin Blade Awakening', () => {
  const rig = buildRig(CHAR_BY_ID.yoriichi.look, {
    blade: SWORDS.sw_crimson.color,
    glow: SWORDS.sw_crimson.glow,
    weapon: 'sword',
    outline: true,
  });
  assert.ok(rig.group.children.length > 0);
  assert.equal(typeof rig.setCrimsonBlade, 'function');

  rig.setCrimsonBlade!(true);
  rig.anim.pose = 'spin';
  rig.anim.pt = 0.5;
  rig.update(0.05, 1.5);
  rig.setCrimsonBlade!(false);
  rig.dispose();

  const oyakataRig = buildRig(NPC_LOOKS.ubuyashiki, { sword: false });
  oyakataRig.update(0.05, 0.8);
  oyakataRig.dispose();
});

console.log(`All ${passed} Demon Slayer: The Breathing World v2.0.0 test suites passed!`);
process.exit(0);
