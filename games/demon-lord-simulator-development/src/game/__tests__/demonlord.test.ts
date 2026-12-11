import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  ABILITIES,
  BOSSES,
  COMMANDERS,
  GENERALS,
  IMPERIAL_CODEX,
  ITEMS,
  ITEM_BY_ID,
  QUESTS,
  ROYAL_ADVISORS,
  START_INVENTORY,
  TERRITORIES,
  WEAPON_STATS,
} from '../data';
import { allTerritories, dailyIncome, divisionPower, equipStats, useGame } from '../store';
import { LORD_CFG, ARMOR_SETS } from '../vis';
import { animateRig, buildHumanoid, makeWeapon, setForm, setWeapon } from '../models';
import { buildCapital } from '../capital';
import { W } from '../wlib';

let passed = 0;
function suite(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

console.log('Running Demon Lord Simulator v2.0.0 checks...');

suite('World, Generals, Bosses, Relics, Skills & Imperial Codex integrity', () => {
  assert.equal(TERRITORIES.length, 22, 'Expected 22 territories');
  assert.ok(TERRITORIES.some((t) => t.id === 'eclipse_citadel' && t.faction === 'demon'));
  assert.ok(TERRITORIES.some((t) => t.id === 'empyrean_gate' && t.faction === 'celestial'));

  assert.equal(GENERALS.length, 8, 'Expected 8 Demon Generals');
  assert.ok(GENERALS.some((g) => g.id === 'valkor' && g.ability === 'Eclipse Singularity'));
  assert.equal(COMMANDERS.length, 5, 'Expected 5 Ocean Commanders');
  assert.equal(BOSSES.length, 8, 'Expected 8 World Bosses');
  assert.ok(BOSSES.some((b) => b.id === 'void_sovereign' && b.reward.item === 'eclipse_regalia'));

  assert.equal(Object.keys(WEAPON_STATS).length, 6, 'Expected 6 weapon classes including scythe');
  assert.equal(WEAPON_STATS.scythe.name, 'Abyssal Scythe');
  assert.equal(ITEMS.length, 24, 'Expected 24 equippable items');
  assert.ok(START_INVENTORY.includes('eclipse_scythe'), 'Soulreaper Scythe should be in starting inventory');
  assert.equal(ARMOR_SETS.length, 4, 'Expected 4 Royal Armor visual sets');

  assert.equal(ABILITIES.length, 9, 'Expected 9 Demon Lord abilities');
  assert.ok(ABILITIES.some((a) => a.id === 'eclipse' && a.key === 'B'));
  assert.equal(QUESTS.length, 12, 'Expected 12 optional quests');
  assert.equal(ROYAL_ADVISORS.length, 2, 'Expected Vizier Malphas and Forgemaster Vulkar');
  assert.equal(IMPERIAL_CODEX.length, 6, 'Expected 6 Imperial Codex chapters');
});

suite('Kingdom economy, Mythic equipment stats, divisions & quests', () => {
  const gs = useGame.getState();
  gs.newGame();
  const s0 = useGame.getState();
  assert.equal(allTerritories(s0).length, 22);
  assert.ok(s0.generals.valkor, 'General Valkor state initialized');

  s0.addItem('eclipse_regalia');
  s0.addItem('ring_eclipse');
  s0.addItem('art_grimoire');
  s0.equip('eclipse_scythe');
  s0.equip('eclipse_regalia');
  s0.equip('ring_eclipse', 1);
  s0.equip('art_grimoire');

  const eq = useGame.getState().equipment;
  assert.equal(eq.weapon, 'eclipse_scythe');
  assert.equal(eq.armor, 'eclipse_regalia');
  const st = equipStats(eq);
  assert.ok(st.atk >= 100 + (ITEM_BY_ID.eclipse_scythe.stats.atk ?? 0) + (ITEM_BY_ID.ring_eclipse.stats.atk ?? 0));
  assert.ok(st.hp >= 2000 + (ITEM_BY_ID.eclipse_regalia.stats.hp ?? 0));

  const incBefore = dailyIncome(useGame.getState());
  useGame.getState().build('eclipse_citadel', 'mine');
  const incAfter = dailyIncome(useGame.getState());
  assert.equal(incAfter.crystals, incBefore.crystals + 40);

  useGame.getState().assignGeneral('div_guard', 'valkor');
  const guardDiv = useGame.getState().divisions.find((d) => d.id === 'div_guard')!;
  assert.equal(guardDiv.general, 'valkor');
  assert.ok(divisionPower(useGame.getState(), guardDiv) > 2000);

  useGame.getState().acceptQuest('q_eclipse');
  useGame.getState().report('conquer', 'empyrean_gate', 1);
  assert.ok(useGame.getState().done.includes('q_eclipse'));
});

suite('3D Sovereign Rig, Abyssal Scythe geometry & Eclipse Vortex animation', () => {
  const scythe = makeWeapon('scythe', '#d94bff', '#1a0726', true);
  assert.ok(scythe.children.length >= 7, 'Abyssal Scythe should build shaft, collar, gem, spike, and crescent blades');

  const lord = buildHumanoid(LORD_CFG, 1, 1.12);
  assert.ok(lord.crown !== null, 'Royal Demon Lord rig must include floating Sovereign Crown');
  setWeapon(lord, 'scythe', '#d94bff', '#1a0726');
  assert.equal(lord.wtype, 'scythe');

  setForm(lord, true);
  assert.equal(lord.form, 1);
  assert.ok(Math.abs(lord.crown!.scale.x - 1.38) < 1e-6);

  animateRig(lord, 'eclipse', 2.5, 1, 0.5, 0.1);
  assert.ok(lord.crown!.rotation.y > 0, 'Sovereign Crown should orbit during animation');
  assert.ok(lord.hips.rotation.y > 0.5, 'Eclipse animation should spin the Demon Lord rig');
});

suite('3D Nox Infernum Capital, Grand Soul Forge & 8 General Pavilions', () => {
  const sceneRoot = new THREE.Group();
  buildCapital(sceneRoot);
  assert.equal(Object.keys(W.hq).length, 8, 'All 8 Demon Generals should have Capital HQ pavilions');
  assert.ok(W.hq.valkor, 'Valkor HQ spot registered');
  assert.ok(W.council.length >= 8, 'Royal Council seats all 8 Generals');
  assert.ok(W.interactables.some((i) => i.id === 'soul_forge' && i.data === 'vulkar'), 'Grand Soul Forge interactable registered');
  assert.ok(W.interactables.some((i) => i.id === 'vizier_malphas' && i.data === 'malphas'), 'Vizier Malphas lectern registered');
});

console.log(`All ${passed} Demon Lord Simulator v2.0.0 test suites passed!`);
process.exit(0);
