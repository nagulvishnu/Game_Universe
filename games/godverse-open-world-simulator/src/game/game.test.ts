import assert from 'node:assert/strict';
import test from 'node:test';

import {
  POWERS, POWER_MAP, CATS, FORMS, FORM_MAP, STARTER_POWERS, WEATHERS,
  TELEPORT_DESTS, BUILDING_KINDS, VEHICLE_KINDS, ANIMAL_KINDS, WEAPON_KINDS,
  DISASTER_KINDS, STRUCTURE_KINDS, TERRAFORM_MODES,
} from './types';
import { RIVAL_GODS, isPantheonConquered } from './godwars';
import { readGameSave, writeGameSave } from './save';
import { initialHud } from './store';
import type { GameSave } from './save';
import { clamp, lerp, smoothstep, hash2, fbm, angleLerp, pick } from './noise';
import { zoneAt, SAT_CITIES, Terrain } from './terrain';
import { City } from './city';
import { ThroneScene, THRONE_Y, ORB_COLORS } from './throne';
import {
  createSpecies, validateSpecies, serializeSpecies, parseSpecies, loadSpecies, saveSpecies,
  randomSpeciesName, MAX_SPECIES, MIN_TRAITS, MAX_TRAITS, SPARKS, FOODS, TRAITS, BODIES,
} from './species';
import * as THREE from 'three';
import { ICONS } from '../ui/icons';

// ---------------------------------------------------------------------------
// Catalog integrity
// ---------------------------------------------------------------------------

test('power catalog: unique ids, valid categories & modes, POWER_MAP round-trips', () => {
  assert.ok(POWERS.length >= 50, `expected a rich catalog, got ${POWERS.length} powers`);
  const ids = new Set<string>();
  const cats = new Set(CATS.map((c) => c.id));
  const modes = new Set(['click', 'hold', 'toggle', 'charge']);
  for (const p of POWERS) {
    assert.ok(!ids.has(p.id), `duplicate power id "${p.id}"`);
    ids.add(p.id);
    assert.ok(cats.has(p.cat), `power "${p.id}" has unknown category "${p.cat}"`);
    assert.ok(modes.has(p.mode), `power "${p.id}" has unknown mode "${p.mode}"`);
    assert.equal(POWER_MAP[p.id], p, `POWER_MAP entry for "${p.id}" should be the same object`);
    assert.ok(p.name && p.desc && p.hint, `power "${p.id}" is missing copy`);
  }
  assert.equal(Object.keys(POWER_MAP).length, POWERS.length, 'POWER_MAP must cover every power');
});

test('starter powers are a small subset of the catalog', () => {
  const ids = new Set(POWERS.map((p) => p.id));
  assert.ok(STARTER_POWERS.length >= 1 && STARTER_POWERS.length <= 6, 'a handful of starters, not all');
  for (const id of STARTER_POWERS) assert.ok(ids.has(id), `starter "${id}" must exist in POWERS`);
});

test('campaign completeness: every power is obtainable in one playthrough', () => {
  // Starters + the powers granted by defeating the 4 rival gods must cover the
  // whole catalog — otherwise a power could never be unlocked by a player.
  const obtainable = new Set<string>([...STARTER_POWERS, ...RIVAL_GODS.flatMap((g) => g.powers)]);
  const unobtainable = POWERS.filter((p) => !obtainable.has(p.id)).map((p) => p.id);
  assert.deepEqual(unobtainable, [], `powers that can never be unlocked: ${unobtainable.join(', ')}`);
});

test('pantheon conquest is detected only when every region is owned', () => {
  assert.equal(isPantheonConquered([]), false);
  assert.equal(isPantheonConquered(['Aether Sanctum']), false);
  const all = RIVAL_GODS.map((g) => g.region);
  assert.equal(isPantheonConquered(all.slice(0, all.length - 1)), false, 'one region short must not count as victory');
  assert.equal(isPantheonConquered(all), true);
  assert.equal(isPantheonConquered([...all, 'Aether Sanctum']), true);
});

test('premise: every power unlocked from the start, rival-god campaign dormant', () => {
  assert.equal(initialHud.unlockedPowers.length, POWERS.length, 'all powers should be unlocked at start');
  for (const p of POWERS) assert.ok(initialHud.unlockedPowers.includes(p.id), `${p.id} should be unlocked from the start`);
  assert.equal(initialHud.godWarsEnabled, false, 'god fights stay dormant until re-enabled');
  assert.equal(initialHud.warActive, false, 'no war may be running by default');
  assert.equal(initialHud.victoryOpen, false);
  assert.equal(initialHud.realm, 'throne', 'every session begins on the Void Throne');
});

test('species: catalog integrity — unique ids, valid refs', () => {
  for (const [name, list] of [['sparks', SPARKS], ['foods', FOODS], ['traits', TRAITS], ['bodies', BODIES]] as const) {
    const ids = new Set<string>();
    for (const x of list as { id: string }[]) {
      assert.ok(!ids.has(x.id), `${name}: duplicate id "${x.id}"`);
      ids.add(x.id);
    }
  }
  assert.ok(SPARKS.length >= 2, 'both origin sparks exist');
  assert.ok(FOODS.length >= 6, 'all food sources exist');
  assert.equal(MIN_TRAITS, 2);
  assert.equal(MAX_TRAITS, 3);
  assert.ok(MAX_SPECIES >= 6, 'room for a healthy archive');
});

test('species: creation defaults, validation, trait limits, name generator', () => {
  const a = createSpecies();
  const b = createSpecies();
  assert.notEqual(a.id, b.id, 'ids must be unique');
  assert.ok(a.name.length > 0, 'species get a name');
  assert.equal(validateSpecies(a), null, 'fresh species must validate');
  assert.equal(validateSpecies({ ...a, name: '' }), 'Name must be 1–24 characters');
  assert.equal(validateSpecies({ ...a, traits: ['peaceful'] }), `Nature needs ${MIN_TRAITS}–${MAX_TRAITS} traits`);
  assert.equal(validateSpecies({ ...a, colors: { ...a.colors, skin: 'red' } }), 'Invalid colors');
  assert.equal(validateSpecies(null), 'Not a species record');
  // trait clamping on create
  const many = createSpecies({ traits: ['peaceful', 'industrial', 'devout', 'warlike', 'curious'] });
  assert.equal(many.traits.length, MAX_TRAITS, 'traits clamp to the maximum');
  const few = createSpecies({ traits: ['devout'] });
  assert.equal(few.traits.length, MIN_TRAITS, 'under-traited species get defaults');
  // name generator produces non-empty syllable names
  for (let i = 0; i < 20; i++) assert.ok(randomSpeciesName().length >= 3);
  // both sparks round-trip through create
  for (const sp of SPARKS) assert.equal(createSpecies({ spark: sp.id }).spark, sp.id);
});

test('species: serialize/parse round-trip drops invalid records; storage is safe headless', () => {
  const list = [createSpecies({ name: 'Zylara' }), createSpecies({ name: 'Keth' })];
  const raw = serializeSpecies(list);
  const back = parseSpecies(raw);
  assert.equal(back.length, 2);
  assert.equal(back[0].name, 'Zylara');
  assert.equal(parseSpecies('not json').length, 0);
  assert.equal(parseSpecies('{"a":1}').length, 0);
  const poisoned = JSON.stringify([list[0], { id: 'x', name: '' }]);
  assert.equal(parseSpecies(poisoned).length, 1, 'invalid records are dropped');
  // headless environment: storage helpers must never throw
  assert.ok(Array.isArray(loadSpecies()));
  assert.equal(typeof saveSpecies(list), 'boolean');
});

test('void throne scene: populated, orbits the camera, survives extreme input', () => {
  const t = new ThroneScene();
  assert.ok(t.scene.children.length > 6, 'throne scene should be populated');
  assert.equal(t.orbs.length, ORB_COLORS.length, 'placeholder holograms for future universes');
  const cam = new THREE.PerspectiveCamera(72, 16 / 9, 0.4, 70000);
  t.update(0.16, cam, 0, 0);
  for (const v of [cam.position.x, cam.position.y, cam.position.z]) assert.ok(Number.isFinite(v), 'camera must be finite');
  const d = Math.hypot(cam.position.x, cam.position.y - THRONE_Y, cam.position.z);
  assert.ok(d > 10 && d < 60, `camera should orbit the throne (got ${d.toFixed(1)})`);
  for (let i = 0; i < 30; i++) t.update(0.05, cam, 3, 1.4);
  assert.ok(Number.isFinite(cam.position.x + cam.position.y + cam.position.z), 'extreme look input must stay finite');
});

test('rival gods: unique ids & regions, valid power refs, positive HP', () => {
  assert.ok(RIVAL_GODS.length >= 3, 'the campaign needs rival gods to challenge');
  const ids = new Set<string>(), regions = new Set<string>(), powerIds = new Set(POWERS.map((p) => p.id));
  for (const g of RIVAL_GODS) {
    assert.ok(!ids.has(g.id), `duplicate god id "${g.id}"`);
    assert.ok(!regions.has(g.region), `duplicate region "${g.region}"`);
    ids.add(g.id); regions.add(g.region);
    assert.ok(g.hp > 0, `${g.name} needs positive HP`);
    assert.ok(g.name && g.title && g.region, `${g.id} is missing copy`);
    assert.ok(Number.isFinite(g.x) && Number.isFinite(g.z), `${g.id} needs a world position`);
    for (const p of g.powers) assert.ok(powerIds.has(p), `${g.id} references unknown power "${p}"`);
  }
  const starter = new Set(STARTER_POWERS);
  for (const g of RIVAL_GODS) {
    for (const p of g.powers) assert.ok(!starter.has(p), `starter power "${p}" should not also be a god reward`);
  }
});

// ---------------------------------------------------------------------------
// Catalog tables
// ---------------------------------------------------------------------------

test('forms: unique ids, FORM_MAP round-trips, fits the 1-9 hotkeys', () => {
  const ids = new Set<string>();
  for (const f of FORMS) {
    assert.ok(!ids.has(f.id), `duplicate form id "${f.id}"`);
    ids.add(f.id);
    assert.equal(FORM_MAP[f.id], f);
    assert.ok(f.name && f.desc && f.tagline, `form "${f.id}" is missing copy`);
  }
  assert.ok(FORMS.length >= 1 && FORMS.length <= 9, 'forms map to digit keys 1-9');
});

test('selection tables all have unique ids', () => {
  const tables: [string, { id: string }[]][] = [
    ['WEATHERS', WEATHERS], ['BUILDING_KINDS', BUILDING_KINDS], ['VEHICLE_KINDS', VEHICLE_KINDS],
    ['ANIMAL_KINDS', ANIMAL_KINDS], ['WEAPON_KINDS', WEAPON_KINDS], ['DISASTER_KINDS', DISASTER_KINDS],
    ['STRUCTURE_KINDS', STRUCTURE_KINDS], ['TERRAFORM_MODES', TERRAFORM_MODES],
  ];
  for (const [name, list] of tables) {
    assert.ok(list.length > 0, `${name} must not be empty`);
    const ids = new Set(list.map((x) => x.id));
    assert.equal(ids.size, list.length, `${name} contains duplicate ids`);
  }
});

test('teleport destinations: unique ids and finite coordinates', () => {
  const ids = new Set<string>();
  for (const d of TELEPORT_DESTS) {
    assert.ok(!ids.has(d.id), `duplicate teleport id "${d.id}"`);
    ids.add(d.id);
    assert.ok(Number.isFinite(d.x) && Number.isFinite(d.y) && Number.isFinite(d.z), `${d.id} has non-finite coords`);
  }
  assert.ok(TELEPORT_DESTS.length >= 8, 'the world should offer plenty of travel targets');
});

test('satellite cities: multiple, distinct, clear of the capital and each other', () => {
  assert.ok(SAT_CITIES.length >= 3, 'the world should span multiple cities');
  const names = new Set<string>();
  for (const s of SAT_CITIES) {
    assert.ok(!names.has(s.name), `duplicate city name "${s.name}"`);
    names.add(s.name);
    const d = Math.hypot(s.x, s.z);
    assert.ok(d - s.r > 470, `${s.name} must not overlap the capital city`);
    assert.ok(d + s.r < 1400, `${s.name} must sit inside the island`);
    assert.equal(zoneAt(s.x, s.z), s.name, `${s.name} zone should announce the city`);
    assert.ok(TELEPORT_DESTS.some((t) => t.name === s.name), `${s.name} should be teleport-reachable`);
  }
  for (let i = 0; i < SAT_CITIES.length; i++) for (let j = i + 1; j < SAT_CITIES.length; j++) {
    const a = SAT_CITIES[i], b = SAT_CITIES[j];
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > a.r + b.r + 50, `${a.name} and ${b.name} must not overlap`);
  }
});

test('world generation: capital and all satellite cities build with free pool capacity', () => {
  const anyGlobal = globalThis as any;
  if (!anyGlobal.document) anyGlobal.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ fillRect() {}, fillStyle: '' }) }) };
  const g: any = { scene: new THREE.Scene() };
  g.terrain = new Terrain(g.scene);
  g.city = new City(g);
  const c: City = g.city;
  c.generate();
  assert.ok(c.buildings.length > 250, `expected a thriving world, got ${c.buildings.length} buildings`);
  assert.ok(c.spots.home.length > 40 && c.spots.work.length > 20, 'cities should offer home/work spots');
  const pools = [['glass', c.glass], ['solid', c.solid], ['roofs', c.roofs], ['boxes', c.boxes], ['spires', c.spires], ['slabs', c.slabs]] as const;
  for (const [name, p] of pools) assert.ok(p.n < p.cap, `${name} pool should keep headroom (${p.n}/${p.cap})`);
  assert.ok(c.buildings.every((b) => b.seg.every((s) => s.idx >= 0)), 'no segment may be dropped by a full pool');
  for (const s of SAT_CITIES) {
    const near = c.buildings.filter((b) => Math.hypot(b.x - s.x, b.z - s.z) < s.r);
    assert.ok(near.length >= 10, `${s.name} should contain buildings (got ${near.length})`);
    assert.ok(c.spots.work.some((v) => Math.hypot(v.x - s.x, v.z - s.z) < s.r + 40), `${s.name} should have work spots`);
    assert.ok(Math.abs(g.terrain.heightAt(s.x, s.z) - (s.baseY ?? 0)) < 0.05, `${s.name} should be flattened`);
    assert.equal(zoneAt(s.x, s.z), s.name);
  }
});

test('every icon referenced by the catalogs exists in the icon registry', () => {
  const needed = new Set<string>();
  for (const c of CATS) needed.add(c.icon);
  for (const p of POWERS) needed.add(p.icon);
  for (const f of FORMS) needed.add(f.icon);
  for (const w of WEATHERS) needed.add(w.icon);
  for (const name of needed) assert.ok(ICONS[name], `icon "${name}" is missing from ICONS (HUD would fall back to Sparkles)`);
});

// ---------------------------------------------------------------------------
// Math helpers
// ---------------------------------------------------------------------------

test('noise helpers behave within their contracts', () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-1, 0, 3), 0);
  assert.equal(clamp(2, 0, 3), 2);
  assert.equal(lerp(0, 10, 0.5), 5);
  assert.equal(smoothstep(0, 1, -1), 0);
  assert.equal(smoothstep(0, 1, 2), 1);
  assert.equal(smoothstep(0, 1, 0.5), 0.5);
  for (let i = 0; i < 200; i++) {
    const h = hash2(i * 0.37, i * 1.91);
    assert.ok(h >= 0 && h < 1, `hash2 out of range: ${h}`);
    const n = fbm(i * 0.13, i * 0.29, 4);
    assert.ok(n >= 0 && n <= 1, `fbm out of range: ${n}`);
  }
  assert.equal(angleLerp(1, 2, 0.5), 1.5);
  // wrapping takes the short way around the circle
  const wrapped = angleLerp(Math.PI * 2 - 0.1, 0.1, 1);
  const delta = Math.min(Math.abs(wrapped - 0.1), Math.abs(wrapped - (0.1 + Math.PI * 2)));
  assert.ok(delta < 1e-9, `angleLerp should take the short arc, off by ${delta}`);
  assert.equal(pick([7] as const), 7);
});

test('zoneAt classifies the world into named regions', () => {
  assert.equal(zoneAt(0, 0), 'Downtown');
  assert.equal(zoneAt(2000, 2000), 'Open Ocean');
  assert.equal(zoneAt(100, -640), 'Snow Mountains');
  assert.ok(zoneAt(640, 90).length > 0, 'airport area must resolve to a zone');
});

// ---------------------------------------------------------------------------
// Save / load
// ---------------------------------------------------------------------------

function installStorage(): Map<string, string> {
  const store = new Map<string, string>();
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
    },
  };
  return store;
}

function validSave(): GameSave {
  return {
    version: 1,
    savedAt: new Date().toISOString(),
    player: {
      position: [10, 90, 120], yaw: 0.5, pitch: -0.2, form: 'supreme',
      flying: true, speedLevel: 1, hp: 80, invulnerable: true,
    },
    powers: [...STARTER_POWERS],
    selectedPower: 'divine_bolt',
    ownedRegions: ['Aether Sanctum'],
    selectedGod: 'ashara',
    warStatus: 'idle',
    warChoice: 'none',
    warGodHp: 0,
    warGodMaxHp: 420,
    previousInvulnerable: true,
    hour: 9,
    weather: 'clear',
    seaLevel: 0,
  };
}

test('save round-trips through localStorage', () => {
  installStorage();
  const save = validSave();
  writeGameSave(save);
  const read = readGameSave();
  assert.ok(read, 'a written save must be readable');
  assert.deepEqual(read, save, 'round-trip must preserve the whole save');
});

test('readGameSave returns null when nothing was saved', () => {
  installStorage();
  assert.equal(readGameSave(), null);
});

test('save validation rejects tampered or damaged data', () => {
  const cases: [string, (s: GameSave) => void, RegExp][] = [
    ['wrong version', (s) => { (s as { version: number }).version = 2; }, /unsupported version/],
    ['unknown power', (s) => { s.powers.push('not-a-power'); }, /damaged/],
    ['missing starter power', (s) => { s.powers = s.powers.filter((p) => p !== 'divine_bolt'); }, /damaged/],
    ['selected power not owned', (s) => { s.selectedPower = 'fire'; }, /damaged/],
    ['unknown form', (s) => { s.player.form = 'dragon'; }, /damaged/],
    ['speed level out of range', (s) => { s.player.speedLevel = 9; }, /damaged/],
    ['hp out of range', (s) => { s.player.hp = 500; }, /damaged/],
    ['unknown weather', (s) => { s.weather = 'hurricane'; }, /damaged/],
    ['invalid war status', (s) => { (s as { warStatus: string }).warStatus = 'won'; }, /damaged/],
    ['non-finite position', (s) => { s.player.position = [NaN, 0, 0]; }, /damaged/],
    ['unknown god', (s) => { s.selectedGod = 'zeus'; }, /damaged/],
    ['corrupt json', null as never, /damaged/],
  ];
  for (const [name, mutate, pattern] of cases) {
    installStorage();
    if (mutate) {
      const save = validSave();
      mutate(save);
      writeGameSave(save);
    } else {
      (globalThis as unknown as { window: { localStorage: { getItem: () => string } } }).window
        .localStorage.getItem = () => '{not json';
    }
    assert.throws(() => readGameSave(), pattern, `case "${name}" must be rejected`);
  }
});

test('save validation fails safely when browser storage is unavailable', () => {
  delete (globalThis as unknown as { window?: unknown }).window;
  assert.throws(() => readGameSave(), /storage is unavailable/i);
});
