import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS, newWeapon, weaponStats } from '../data/weapons';
import { CHARACTERS } from '../data/characters';
import { mulberry32 } from '../util';
import { ZONE_PHASES } from '../data/config';
test('Dawnwarden equipment and every weapon have valid combat stats', () => {
 assert.equal(WEAPONS.dawn.burst, 3);
 assert.equal(CHARACTERS[0].skins[0].name, 'Dawnwarden');
 for (const w of Object.values(WEAPONS)) { assert.ok(w.dmg > 0 && w.reload > 0 && w.mag > 0); assert.ok(weaponStats(newWeapon(w.id)).magSize >= w.mag); }
});
test('seeded simulation and shrinking zones are reproducible', () => {
 const a = mulberry32(42), b = mulberry32(42);
 for(let i=0;i<100;i++) assert.equal(a(), b());
 for(let i=1;i<ZONE_PHASES.length;i++) { assert.ok(ZONE_PHASES[i].radius < ZONE_PHASES[i-1].radius); assert.ok(ZONE_PHASES[i].dmg >= ZONE_PHASES[i-1].dmg); }
});
