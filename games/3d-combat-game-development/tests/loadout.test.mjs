import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS, SKILLS, WEAPONS, characterFor, getSkills } from '../src/game/data.ts';
import { chooseCharacter, chooseWeapon, normalizeLoadout, readLoadout, writeLoadout } from '../src/game/loadout.ts';
import { ABILITIES, absorbDamage, siphonHealing } from '../src/game/abilities.ts';

const memory = () => { const data = new Map(); return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }; };

test('defaults to Kael and Dawnblade when storage is missing or invalid', () => {
  assert.deepEqual(normalizeLoadout(null), { character: 'kael', weapon: 'sword' });
  assert.deepEqual(normalizeLoadout({ character: 'missing', weapon: 'missing' }), { character: 'kael', weapon: 'sword' });
  assert.deepEqual(readLoadout({ getItem: () => '{bad' }), { character: 'kael', weapon: 'sword' });
  assert.deepEqual(readLoadout({ getItem: () => { throw new Error('blocked'); } }), { character: 'kael', weapon: 'sword' });
});

test('validates a partial loadout against the selected hero', () => {
  assert.deepEqual(normalizeLoadout({ character: 'nyx' }), { character: 'nyx', weapon: 'daggers' });
  assert.deepEqual(normalizeLoadout({ character: 'solara', weapon: 'bow' }), { character: 'solara', weapon: 'bow' });
  assert.deepEqual(normalizeLoadout({ weapon: 'hammer' }), { character: 'kael', weapon: 'hammer' });
});

test('switching heroes equips their recommended starter while reselecting preserves custom weapons', () => {
  const custom = chooseWeapon('bow', { character: 'kael', weapon: 'sword' });
  assert.deepEqual(chooseCharacter('kael', custom), custom);
  assert.deepEqual(chooseCharacter('nyx', custom), { character: 'nyx', weapon: 'daggers' });
  assert.deepEqual(chooseCharacter('solara', custom), { character: 'solara', weapon: 'staff' });
  assert.deepEqual(chooseCharacter('kael', { character: 'nyx', weapon: 'daggers' }), { character: 'kael', weapon: 'sword' });
});

test('weapon selection rejects unknown values and persists valid choices', () => {
  const storage = memory();
  const loadout = { character: 'nyx', weapon: 'bow' };
  assert.deepEqual(chooseWeapon('missing', loadout), loadout);
  writeLoadout(loadout, storage);
  assert.deepEqual(readLoadout(storage), loadout);
  assert.doesNotThrow(() => writeLoadout(loadout, { setItem: () => { throw new Error('blocked'); } }));
});

test('each hero has distinct stats, a passive, signature, ultimate and valid starter', () => {
  assert.equal(CHARACTERS.length, 3);
  assert.equal(new Set(CHARACTERS.map((c) => c.signature.name)).size, 3);
  assert.equal(new Set(CHARACTERS.map((c) => c.ultimate.name)).size, 3);
  assert.equal(new Set(CHARACTERS.map((c) => c.css)).size, 3);
  assert.ok(CHARACTERS.every((c) => c.passive && c.passiveDesc && WEAPONS.some((w) => w.id === c.starter)));
  assert.equal(characterFor('kael').hp, 100);
  assert.equal(characterFor('kael').reduction, 0.85);
  assert.equal(characterFor('nyx').dashes, 3);
  assert.equal(characterFor('nyx').crit, 0.25);
  assert.equal(characterFor('solara').cooldown, 0.85);
  assert.equal(characterFor('solara').damage, 1.1);
});

test('all seven slots retain the original controls and expose the new shared and signature skills', () => {
  for (const hero of CHARACTERS) {
    const skills = getSkills(hero.id);
    assert.deepEqual(skills.map((s) => s.key), ['Q', 'E', 'R', 'F', 'Z', 'X', 'C']);
    assert.deepEqual(skills.slice(0, 3).map((s) => s.id), ['whirl', 'frost', 'meteor']);
    assert.deepEqual(skills.slice(4).map((s) => s.id), ['pulse', 'siphon', 'signature']);
    assert.equal(skills[3].name, hero.ultimate.name);
    assert.equal(skills[6].name, hero.signature.name);
    assert.equal(new Set(skills.map((s) => s.id)).size, 7);
  }
  assert.equal(SKILLS[3].name, 'Blade Storm');
});

test('Aegis absorbs damage without leaking until it is depleted', () => {
  assert.deepEqual(absorbDamage(ABILITIES.shield.amount, 10), { blocked: 10, remaining: 0, shield: 25 });
  assert.deepEqual(absorbDamage(10, 18), { blocked: 10, remaining: 8, shield: 0 });
  assert.deepEqual(absorbDamage(0, 18), { blocked: 0, remaining: 18, shield: 0 });
  assert.deepEqual(absorbDamage(-5, -2), { blocked: 0, remaining: 0, shield: 0 });
});

test('Soul Siphon heals per hit, caps at 24, and cannot exceed max health', () => {
  assert.equal(siphonHealing(0, 20, 100), 0);
  assert.equal(siphonHealing(1, 20, 100), 6);
  assert.equal(siphonHealing(3, 20, 100), 18);
  assert.equal(siphonHealing(8, 20, 100), 24);
  assert.equal(siphonHealing(8, 95, 100), 5);
  assert.equal(siphonHealing(8, 100, 100), 0);
});
