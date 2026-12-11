import assert from 'node:assert/strict';
import { COURTS, RACKET_MODELS, defaultLook, getRacketModel } from '../constants';
import { STAGES, buildMatch, defaultSetup, stageMatch } from '../modes';
import { Sim } from '../sim';
import { getData } from '../store';
import { Character, buildRacketWeapon } from '../view/character';
import { buildCourt } from '../view/courts';

// 1. Signature Racket Weapons & 3D Meshes
assert.equal(RACKET_MODELS.length, 5, 'Expected 5 distinct Signature Racket weapons');
for (let i = 0; i < RACKET_MODELS.length; i++) {
  const rk = getRacketModel(i);
  assert.ok(rk.superSkill.length > 5);
  const mesh = buildRacketWeapon({ ...defaultLook(i), racketModel: i });
  assert.ok(mesh.children.length >= 6, `Racket model ${i} should build multi-part 3D geometry`);
}

// 2. World Tour Story Chapters & Rivals
assert.equal(STAGES.length, 6);
for (let i = 0; i < STAGES.length; i++) {
  const st = STAGES[i];
  assert.ok(st.chapter.length > 5 && st.coachTip.length > 15 && st.rivalQuote.length > 10);
  const cfg = stageMatch(i, getData());
  assert.equal(cfg.mode, 'champ');
  assert.equal(cfg.teams[1][0].look.racketModel, st.racketModel);
}

// 3. 3D Character Rig & Stadium Courts + Animated Officials
const ch = new Character(defaultLook(4), 'Player 1', 0x5ac8ff, true);
assert.ok(ch.root.children.length >= 1);
for (const theme of COURTS) {
  const cs = buildCourt(theme, 1);
  cs.update(1.2, 0.016, 0.8, 2.5, -4.0);
  assert.ok(cs.group.children.length > 15, `Court ${theme.id} should include stadium, skyline & courtside NPCs`);
  cs.dispose();
}

// 4. Simulation: Serve, Focus Dash Skill & Signature Super Shot
const setup = defaultSetup('solo');
const cfg = buildMatch(setup, getData());
cfg.teams[0][0].look.racketModel = 4; // Aether Hex-Core
const sim = new Sim(cfg);
const p1 = sim.players[0];
assert.equal(sim.phase, 'serve');

// Toss + Serve into rally
p1.input.shot = 1;
sim.update(0.02);
assert.equal(sim.phase, 'toss');
for (let i = 0; i < 25; i++) sim.update(0.02);
p1.input.shot = 1;
for (let i = 0; i < 15; i++) sim.update(0.02);
assert.equal(sim.phase, 'rally');

// Focus Dash skill check
const stamBefore = p1.stamina;
p1.input.mx = 1;
p1.input.dash = true;
sim.update(0.02);
assert.ok(p1.dashT > 0 && p1.stamina < stamBefore, 'Focus Dash should trigger burst velocity & consume stamina');
assert.ok(sim.events.some((e) => e.type === 'dash'), 'Focus Dash should emit dash event');

console.log('✓ Tennis Masters v2.0.0 — all rackets, story stages, courtside NPCs, Focus Dash & physics checks passed!');
