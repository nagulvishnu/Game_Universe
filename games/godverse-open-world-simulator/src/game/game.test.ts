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
import {
  ENVS, RESOURCES, MAX_UNIVERSES, PLANETS_PER_UNIVERSE, MAX_PLANETS,
  ERAS_INTELLECT, ERAS_ARCANE, eraIndex, eraName, maxEra, envOf, satisfies, foodStability,
  newDev, tickDev, checkContacts, rulerAchieved, emptyCosmos, loadCosmos, saveCosmos,
  loadSnap, saveSnap, createUniverse, createPlanet, removePlanet, removeUniverse,
  type CosmosState, type PlanetDef, type PlanetSnapshot,
} from './cosmos';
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
  assert.equal(t.orbs.length, 1, 'the ghost hologram invites the first universe');
  assert.equal(t.orbs[0].universeId, null, 'the ghost belongs to no universe');
  assert.equal(ORB_COLORS.length, 4, 'four universe colour slots');
  const cam = new THREE.PerspectiveCamera(72, 16 / 9, 0.4, 70000);
  t.update(0.16, cam, 0, 0);
  for (const v of [cam.position.x, cam.position.y, cam.position.z]) assert.ok(Number.isFinite(v), 'camera must be finite');
  const d = Math.hypot(cam.position.x, cam.position.y - THRONE_Y, cam.position.z);
  assert.ok(d > 10 && d < 60, `camera should orbit the throne (got ${d.toFixed(1)})`);
  for (let i = 0; i < 30; i++) t.update(0.05, cam, 3, 1.4);
  assert.ok(Number.isFinite(cam.position.x + cam.position.y + cam.position.z), 'extreme look input must stay finite');
  // the god SITS on the throne: thighs forward, shins down, pelvis on the seat
  for (let i = 0; i < 40; i++) t.update(0.05, cam, 0, 0);
  assert.ok(t.god.C[6] < -1.3, `left thigh forward (got ${t.god.C[6].toFixed(2)})`);
  assert.ok(t.god.C[8] < -1.3, `right thigh forward (got ${t.god.C[8].toFixed(2)})`);
  assert.ok(t.god.C[7] > 1.2, `knees bent down (got ${t.god.C[7].toFixed(2)})`);
  assert.ok(t.god.C[10] < -0.8, `pelvis lowered onto the seat (got ${t.god.C[10].toFixed(2)})`);
});

test('throne holograms mirror universes: sync, planet dots, raycast picking', () => {
  const t = new ThroneScene();
  const alpha = { id: 'u1', name: 'Alpha', color: 0x4fd8ff, planets: [0x57d98a, 0x8ad8ff] };
  const beta = { id: 'u2', name: 'Beta', color: 0x7dff9a, planets: [0xff7a4d] };
  t.syncUniverses([alpha, beta]);
  assert.equal(t.orbs.length, 2, 'one hologram per universe');
  assert.deepEqual(t.orbs.map((o) => o.universeId), ['u1', 'u2'], 'holograms carry their universe ids');
  assert.equal(t.orbs[0].ring?.children.length, 2, 'two planets → two orbiting dots');
  assert.equal(t.orbs[1].ring?.children.length, 1, 'one planet → one orbiting dot');
  const first = t.orbs[0];
  t.syncUniverses([alpha, beta]);
  assert.equal(t.orbs[0], first, 'unchanged cosmos keeps the same holograms (no rebuild)');
  t.syncUniverses([{ ...alpha, planets: [...alpha.planets, 0xff7a4d] }, beta]);
  assert.notEqual(t.orbs[0], first, 'a new planet rebuilds the hologram');
  assert.equal(t.orbs[0].ring?.children.length, 3, 'the new planet adds a dot');
  // raycast picking against the rebuilt scene
  const cam = new THREE.PerspectiveCamera(72, 16 / 9, 0.4, 70000);
  const target = t.orbs[0].group.position.clone();
  cam.position.set(target.x, target.y, target.z + 12);
  cam.lookAt(target);
  cam.updateMatrixWorld();
  assert.equal(t.pick(new THREE.Vector2(0, 0), cam)?.universeId, 'u1', 'centered ray hits the first hologram');
  assert.equal(t.pick(new THREE.Vector2(5, 5), cam), null, 'off-screen ray hits nothing');
  t.syncUniverses([]);
  assert.equal(t.orbs.length, 1, 'clearing the cosmos returns to the ghost');
  assert.equal(t.orbs[0].universeId, null);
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

// ---------------------------------------------------------------------------
// Godverse 2.0: cosmos — environments, eras, development, relations, ruler arc
// ---------------------------------------------------------------------------

function mkDef(over: Partial<PlanetDef> = {}): PlanetDef {
  return {
    id: 'p_test', universeId: 'u_test', name: 'Terra', env: 'verdant', resources: [],
    speciesIds: ['sp1'], spark: 'intellect', seed: 42, createdAt: 0, ...over,
  };
}
function mkState(over: Partial<CosmosState> = {}): CosmosState {
  return { ...emptyCosmos(), ...over };
}

test('cosmos: environment & resource catalogs are coherent', () => {
  const envIds = new Set(ENVS.map((e) => e.id));
  assert.equal(envIds.size, ENVS.length, 'environment ids must be unique');
  assert.ok(ENVS.length >= 5, 'at least five environments');
  const resIds = new Set(RESOURCES.map((r) => r.id));
  assert.equal(resIds.size, RESOURCES.length, 'resource ids must be unique');
  for (const e of ENVS) {
    assert.ok(WEATHERS.some((w) => w.id === e.weather), `${e.id} weather "${e.weather}" must exist`);
    assert.ok(Number.isFinite(e.gravity) && e.gravity > 0, `${e.id} gravity`);
    assert.ok(Number.isFinite(e.daySpeed) && e.daySpeed > 0, `${e.id} daySpeed`);
    assert.ok(Number.isFinite(e.sea), `${e.id} sea level`);
    assert.ok(e.tintAmt >= 0 && e.tintAmt <= 1, `${e.id} tintAmt in [0,1]`);
    assert.ok(e.color.startsWith('#'), `${e.id} color`);
  }
  assert.equal(MAX_PLANETS, MAX_UNIVERSES * PLANETS_PER_UNIVERSE, 'planet cap follows universe caps');
  assert.equal(MAX_UNIVERSES, 4, 'four universes');
  assert.equal(PLANETS_PER_UNIVERSE, 4, 'four planets per universe');
  assert.equal(new Set(ERAS_INTELLECT).size, ERAS_INTELLECT.length, 'intellect eras unique');
  assert.equal(new Set(ERAS_ARCANE).size, ERAS_ARCANE.length, 'arcane eras unique');
});

test('cosmos: satisfies() matches environment + resources to food sources', () => {
  const verdant = envOf(mkDef());
  const frost = envOf(mkDef({ env: 'frost' }));
  const ember = envOf(mkDef({ env: 'ember' }));
  const voidEnv = envOf(mkDef({ env: 'void' }));
  assert.ok(satisfies(verdant, 'flora', []), 'verdant grows flora');
  assert.ok(!satisfies(verdant, 'crystal', []), 'verdant has no crystals for free');
  assert.ok(satisfies(verdant, 'crystal', ['crystal']), 'crystal deposits feed crystal-eaters');
  assert.ok(satisfies(frost, 'fauna', []), 'frost keeps fauna');
  assert.ok(!satisfies(frost, 'photosynthesis', []), 'frost sun never shines');
  assert.ok(satisfies(ember, 'thermal', []), 'ember vents are thermal');
  assert.ok(satisfies(ember, 'flora', ['emberwood']), 'emberwood feeds flora-eaters on ember');
  assert.ok(satisfies(voidEnv, 'crystal', ['crystal']), 'void worlds still hold crystal');
  assert.ok(!satisfies(voidEnv, 'fauna', []), 'void gives nothing');
  for (const e of ENVS) assert.ok(satisfies(e, 'omnivore', []), 'omnivores always eat');
  const fed = [createSpecies({ food: 'flora' })];
  const crystalEaters = [createSpecies({ food: 'crystal' })];
  assert.equal(foodStability(mkDef(), fed), 1);
  assert.equal(foodStability(mkDef(), crystalEaters), 0, 'verdant has no crystal for crystal-eaters');
  assert.equal(foodStability(mkDef({ env: 'void' }), crystalEaters), 1, 'void uniquely sustains crystal-eaters');
  assert.equal(foodStability(mkDef({ env: 'void' }), fed), 0, 'void starves the flora-fed');
});

test('cosmos: era engine thresholds, names and caps', () => {
  assert.equal(eraIndex(0, 'intellect'), 0);
  assert.equal(eraIndex(179, 'intellect'), 0);
  assert.equal(eraIndex(180, 'intellect'), 1);
  assert.equal(eraIndex(480, 'intellect'), 2);
  assert.equal(eraIndex(1000, 'intellect'), 3);
  assert.equal(eraIndex(2000, 'intellect'), 4);
  assert.equal(eraIndex(999999, 'intellect'), 4, 'intellect caps at Space Age');
  assert.equal(eraIndex(399, 'arcane'), 0);
  assert.equal(eraIndex(400, 'arcane'), 1);
  assert.equal(eraIndex(1200, 'arcane'), 2);
  assert.equal(eraIndex(999999, 'arcane'), 2, 'arcane caps at Ascendant');
  assert.equal(eraName(2500, 'intellect'), 'Space Age');
  assert.equal(eraName(5000, 'arcane'), 'Ascendant Age');
  assert.equal(maxEra('intellect'), ERAS_INTELLECT.length - 1);
  assert.equal(maxEra('arcane'), ERAS_ARCANE.length - 1);
});

test('cosmos: tickDev grows worlds, famines, faith and eras', () => {
  const flora = createSpecies({ food: 'flora', traits: ['devout', 'curious'] });
  const def = mkDef({ speciesIds: [flora.id] });
  const dev = newDev();
  const seen = new Set<string>();
  for (let t = 0; t < 400; t++) {
    for (const e of tickDev(dev, def, [flora], 1, null, 1000 + t)) seen.add(e.text);
  }
  assert.ok(dev.population > 12, `fed world grows (got ${dev.population})`);
  assert.ok(dev.food > 0.6, 'fed world stays fed');
  assert.equal(dev.era, eraIndex(dev.age, 'intellect'), 'era tracks age');
  assert.ok(dev.age >= 180, 'reached the Classical threshold');
  assert.ok(dev.era >= 1, 'ushered in era 1');
  assert.ok([...seen].some((t) => t.startsWith('A new era dawns')), 'era event fired');
  assert.ok(dev.faith > 0, 'devout species generate faith');
  assert.ok(dev.pop.length > 3, 'population history samples');
  assert.ok(dev.pop.length <= 61, 'population history stays bounded');
  const plain = createSpecies({ food: 'flora' });
  const voidDef = mkDef({ env: 'void', speciesIds: [plain.id] });
  const dev2 = newDev();
  let famineText = '';
  for (let t = 0; t < 120 && !famineText; t++) {
    for (const e of tickDev(dev2, voidDef, [plain], 1, null, 0)) if (e.kind === 'food') famineText = e.text;
  }
  assert.ok(famineText.includes('Famine'), 'starvation event fires');
  assert.ok(dev2.population < 12, 'famine shrinks the population');
  const dev3 = newDev();
  tickDev(dev3, def, [flora], 1, 777, 0);
  assert.equal(dev3.population, 777, 'active planet reads its live population');
});

test('cosmos: contacts form between Space Age worlds; ruler arc gates on all criteria', () => {
  const st = mkState();
  const u1 = createUniverse(st, 'One')!;
  const u2 = createUniverse(st, 'Two')!;
  assert.ok(u1 && u2, 'two universes created');
  const p1 = createPlanet(st, u1.id, { name: 'A', env: 'verdant', resources: [], speciesIds: ['s1'], spark: 'intellect' })!;
  const p2 = createPlanet(st, u1.id, { name: 'B', env: 'frost', resources: ['iron'], speciesIds: ['s2'], spark: 'arcane' })!;
  const p3 = createPlanet(st, u2.id, { name: 'C', env: 'ember', resources: ['thermal'], speciesIds: ['s3'], spark: 'intellect' })!;
  assert.ok(p1 && p2 && p3, 'three planets across two universes');
  assert.equal(rulerAchieved(st), false, 'arc incomplete at birth');
  // A and B reach the Space Age / Ascendant cap; C stays young
  st.dev[p1.id].age = 5000;
  st.dev[p2.id].age = 5000;
  assert.equal(rulerAchieved(st), false, 'still needs faith from two worlds');
  st.dev[p1.id].faith = 70;
  st.dev[p2.id].faith = 65;
  assert.equal(rulerAchieved(st), true, 'all criteria met');
  st.dev[p2.id].faith = 10;
  assert.equal(rulerAchieved(st), false, 'one faithful world is not enough');
  st.dev[p2.id].faith = 65;
  const first = checkContacts(st, 12345);
  assert.equal(first.length, 2, 'both sides get a first-contact event');
  assert.equal(st.relations.length, 1, 'one relation recorded');
  assert.ok(['ally', 'enemy'].includes(st.relations[0].state), 'relation is ally or enemy');
  const again = checkContacts(st, 12346);
  assert.equal(again.length, 0, 'no duplicate contacts');
  const st2 = mkState();
  const u = createUniverse(st2, 'Solo')!;
  createPlanet(st2, u.id, { name: 'Young', env: 'verdant', resources: [], speciesIds: ['s1'], spark: 'intellect' });
  st2.planets.forEach((p) => { st2.dev[p.id].age = 100; });
  assert.equal(checkContacts(st2, 1).length, 0, 'young worlds never meet');
});

test('cosmos: creation guards, cascade deletes and storage round-trip', () => {
  const store = installStorage();
  const st = mkState();
  const universes = [];
  for (let i = 0; i < 5; i++) universes.push(createUniverse(st, `U${i}`));
  assert.equal(universes.filter(Boolean).length, MAX_UNIVERSES, 'universe cap enforced');
  const u0 = st.universes[0].id;
  for (let i = 0; i < PLANETS_PER_UNIVERSE + 1; i++) {
    createPlanet(st, u0, { name: `P${i}`, env: 'verdant', resources: [], speciesIds: ['s'], spark: 'intellect' });
  }
  assert.equal(st.planets.filter((p) => p.universeId === u0).length, PLANETS_PER_UNIVERSE, 'per-universe planet cap');
  assert.equal(createPlanet(st, 'nope', { name: 'X', env: 'verdant', resources: [], speciesIds: ['s'], spark: 'intellect' }), null, 'unknown universe rejected');
  assert.equal(createPlanet(st, u0, { name: 'X', env: 'verdant', resources: [], speciesIds: [], spark: 'intellect' }), null, 'needs at least one species');
  assert.equal(createPlanet(st, u0, { name: 'X', env: 'verdant', resources: [], speciesIds: ['a', 'b', 'c', 'd'], spark: 'intellect' }), null, 'max three species');
  const withRel = mkState();
  const ua = createUniverse(withRel, 'A')!;
  const ub = createUniverse(withRel, 'B')!;
  const pa = createPlanet(withRel, ua.id, { name: 'Pa', env: 'verdant', resources: [], speciesIds: ['s'], spark: 'intellect' })!;
  const pb = createPlanet(withRel, ub.id, { name: 'Pb', env: 'void', resources: [], speciesIds: ['s'], spark: 'arcane' })!;
  withRel.relations.push({ a: pa.id, b: pb.id, state: 'ally', t: 1 });
  const snap: PlanetSnapshot = {
    seed: 7,
    player: { x: 1, y: 2, z: 3, yaw: 0, pitch: 0, form: 'supreme', flying: true, speedLevel: 0, hp: 100, invulnerable: false },
    hour: 9, weather: 'clear', seaLevel: 0,
    heights: [[0, 1.5]], origs: [], deadBuildings: [], deadSegs: [[3, [1, 2]]], destroyedCount: 4, deadScatter: [9],
  };
  assert.equal(saveSnap(pa.id, snap), true, 'snapshot saved');
  assert.deepEqual(loadSnap(pa.id), snap, 'snapshot round-trips');
  removePlanet(withRel, pa.id);
  assert.equal(withRel.relations.length, 0, 'relations cascade');
  assert.equal(loadSnap(pa.id), null, 'snapshot deleted with planet');
  const doomed = removeUniverse(withRel, ub.id);
  assert.deepEqual(doomed, [pb.id], 'universe delete cascades its planets');
  assert.equal(withRel.planets.length, 0, 'no planets left');
  assert.equal(withRel.universes.length, 1, 'one universe left');
  assert.equal(saveCosmos(withRel), true, 'cosmos saved');
  assert.deepEqual(loadCosmos(), withRel, 'cosmos round-trips');
  assert.ok(store.has('godverse.cosmos.v1'), 'stored under the versioned key');
  delete (globalThis as unknown as { window?: unknown }).window;
  assert.deepEqual(loadCosmos(), emptyCosmos(), 'headless load is empty, not a crash');
  assert.equal(saveCosmos(withRel), false, 'headless save refuses');
  assert.equal(loadSnap('anything'), null, 'headless snapshot load refuses');
});
