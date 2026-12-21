import type { Species, FoodSource, Spark } from './species';

// ---------------------------------------------------------------------------
// Cosmos — universes, planets, their living development, relations and the
// Supreme Ruler arc. Pure data + simulation: no three.js, no DOM beyond
// guarded localStorage (snapshots live under their own keys).
// ---------------------------------------------------------------------------

export type EnvId = 'verdant' | 'frost' | 'ember' | 'oceanic' | 'void';
export type ResourceId = 'crystal' | 'iron' | 'emberwood' | 'thermal';

export interface EnvDef {
  id: EnvId; name: string; desc: string; color: string;
  gravity: number; daySpeed: number;
  tint: string; tintAmt: number;
  ocean: string; sea: number; weather: string;
  food: Partial<Record<FoodSource, boolean>>;
}

export const ENVS: EnvDef[] = [
  { id: 'verdant', name: 'Verdant', desc: 'Green and generous — the cradle world.', color: '#57d98a', gravity: 1, daySpeed: 1, tint: '#ffffff', tintAmt: 0, ocean: '#0a6a96', sea: 0, weather: 'clear', food: { flora: true, fauna: true, photosynthesis: true } },
  { id: 'frost', name: 'Frost', desc: 'Endless winter — beautiful and harsh.', color: '#8ad8ff', gravity: 0.92, daySpeed: 0.8, tint: '#bcd8ff', tintAmt: 0.4, ocean: '#123f66', sea: 8, weather: 'snow', food: { fauna: true, crystal: true } },
  { id: 'ember', name: 'Ember', desc: 'Volcanic heat under burning skies.', color: '#ff7a4d', gravity: 1.08, daySpeed: 1.15, tint: '#ffb07a', tintAmt: 0.4, ocean: '#7a2a10', sea: -4, weather: 'sand', food: { photosynthesis: true, crystal: true, thermal: true } },
  { id: 'oceanic', name: 'Oceanic', desc: 'Islands and endless seas.', color: '#4fc3f7', gravity: 0.97, daySpeed: 1, tint: '#bfe8ff', tintAmt: 0.25, ocean: '#0d7fb8', sea: 24, weather: 'rain', food: { flora: true, fauna: true, photosynthesis: true } },
  { id: 'void', name: 'Void', desc: 'A silent dead world — nothing is given.', color: '#b08aff', gravity: 0.7, daySpeed: 0.6, tint: '#c8b8ff', tintAmt: 0.45, ocean: '#1a1030', sea: -12, weather: 'fog', food: { crystal: true } },
];

export const RESOURCES: { id: ResourceId; name: string; color: string; desc: string }[] = [
  { id: 'crystal', name: 'Crystal', color: '#6bd9ff', desc: 'Vivid deposits — feeds crystal-drinkers.' },
  { id: 'iron', name: 'Iron', color: '#c8ccd4', desc: 'Deep ore veins for their industry.' },
  { id: 'emberwood', name: 'Emberwood', color: '#ffb84d', desc: 'Living fire-trees — edible and warm.' },
  { id: 'thermal', name: 'Thermal', color: '#ff6a4d', desc: 'Geothermal vents for the thermal-fed.' },
];

export const UNIVERSE_COLORS = ['#4fd8ff', '#7dff9a', '#c08bff', '#ffd24d'];
export const MAX_UNIVERSES = 4;
export const PLANETS_PER_UNIVERSE = 4;
export const MAX_PLANETS = MAX_UNIVERSES * PLANETS_PER_UNIVERSE;

export interface UniverseDef { id: string; name: string; color: string; createdAt: number }
export interface PlanetDef {
  id: string; universeId: string; name: string;
  env: EnvId; resources: ResourceId[]; speciesIds: string[];
  spark: Spark; seed: number; createdAt: number;
}

export interface PlanetEvent { t: number; kind: 'era' | 'food' | 'faith' | 'contact' | 'growth' | 'danger'; text: string }

export interface PlanetDev {
  age: number; population: number; food: number; faith: number;
  era: number; lastEra: number;
  pop: number[]; events: PlanetEvent[];
  lastSample: number; famine: boolean; milestone: number;
}

export interface Relation { a: string; b: string; state: 'ally' | 'enemy'; t: number }

export interface CosmosState {
  universes: UniverseDef[];
  planets: PlanetDef[];
  dev: Record<string, PlanetDev>;
  activeId: string | null;
  relations: Relation[];
  rulerShown: boolean;
}

export const ERAS_INTELLECT = ['Dawn Age', 'Classical Age', 'Industrial Age', 'Atomic Age', 'Space Age'];
export const ERAS_ARCANE = ['Dawn Age', 'Mythic Age', 'Ascendant Age'];
const ERA_THR_INTELLECT = [0, 180, 480, 1000, 2000];
const ERA_THR_ARCANE = [0, 400, 1200];

export function eraIndex(age: number, spark: Spark): number {
  const th = spark === 'arcane' ? ERA_THR_ARCANE : ERA_THR_INTELLECT;
  let i = 0;
  while (i < th.length - 1 && age >= th[i + 1]) i++;
  return i;
}
export function eraName(age: number, spark: Spark): string {
  const list = spark === 'arcane' ? ERAS_ARCANE : ERAS_INTELLECT;
  return list[Math.min(eraIndex(age, spark), list.length - 1)];
}
export function maxEra(spark: Spark): number {
  return (spark === 'arcane' ? ERAS_ARCANE : ERAS_INTELLECT).length - 1;
}

export function envOf(def: PlanetDef): EnvDef {
  return ENVS.find((e) => e.id === def.env) ?? ENVS[0];
}

/** Does this planet's environment + resources feed the given food source? */
export function satisfies(env: EnvDef, food: FoodSource, resources: ResourceId[]): boolean {
  if (env.food[food]) return true;
  if (food === 'crystal' && resources.includes('crystal')) return true;
  if (food === 'thermal' && resources.includes('thermal')) return true;
  if (food === 'flora' && resources.includes('emberwood')) return true;
  if (food === 'omnivore') return true;
  return false;
}

export function foodStability(def: PlanetDef, species: Species[]): number {
  if (species.length === 0) return 0.5;
  const env = envOf(def);
  const ok = species.filter((s) => satisfies(env, s.food, def.resources)).length;
  return ok / species.length;
}

export function newDev(): PlanetDev {
  return { age: 0, population: 12, food: 0.7, faith: 0, era: 0, lastEra: 0, pop: [12], events: [], lastSample: 0, famine: false, milestone: 0 };
}

function pushEvent(dev: PlanetEvent[] | PlanetDev, e: PlanetEvent) {
  const list = Array.isArray(dev) ? dev : dev.events;
  list.push(e);
  if (list.length > 60) list.splice(0, list.length - 60);
}

const MILESTONES = [50, 100, 200, 350, 500];

/**
 * Advance a planet's development. `livePop` feeds the real population when the
 * planet is the active world; inactive planets grow abstractly.
 * Returns newly-added events (for toasts/logs).
 */
export function tickDev(
  dev: PlanetDev, def: PlanetDef, species: Species[],
  dt: number, livePop: number | null, now: number,
): PlanetEvent[] {
  const added: PlanetEvent[] = [];
  const ev = (kind: PlanetEvent['kind'], text: string) => {
    const e: PlanetEvent = { t: now, kind, text };
    pushEvent(dev, e); added.push(e);
  };
  dev.age += dt;
  const target = foodStability(def, species);
  dev.food += Math.max(-0.08 * dt, Math.min(0.05 * dt, target - dev.food));

  if (livePop !== null) {
    dev.population = livePop;
  } else {
    const industrial = species.some((s) => s.traits.includes('industrial'));
    const cap = 60 + dev.food * 260 + (industrial ? 60 : 0);
    if (dev.food > 0.5) {
      dev.population += dt * (0.7 + (industrial ? 0.5 : 0)) * Math.max(0.15, 1 - dev.population / cap);
      if (dev.famine) { dev.famine = false; ev('food', 'The famine ends — fields bear fruit again.'); }
    } else {
      dev.population = Math.max(0, dev.population - dt * 3.5);
      if (!dev.famine && dev.food < 0.4) { dev.famine = true; ev('food', 'Famine strikes — their food source fails them.'); }
    }
  }

  const devout = species.filter((s) => s.traits.includes('devout')).length;
  if (devout > 0 && dev.food > 0.5) dev.faith = Math.min(100, dev.faith + dt * 0.05 * devout);

  for (const m of MILESTONES) {
    if (dev.population >= m && dev.milestone < m) {
      dev.milestone = m;
      ev('growth', `Population reaches ${m}.`);
    }
  }

  dev.era = eraIndex(dev.age, def.spark);
  if (dev.era > dev.lastEra) {
    dev.lastEra = dev.era;
    const name = eraName(dev.age, def.spark);
    ev('era', `A new era dawns: ${name}.`);
  }

  dev.lastSample += dt;
  if (dev.lastSample >= 8) {
    dev.lastSample = 0;
    dev.pop.push(Math.round(dev.population));
    if (dev.pop.length > 60) dev.pop.splice(0, dev.pop.length - 60);
  }
  return added;
}

/** Planets in the Space Age meet each other — first contact, friendship or war. */
export function checkContacts(state: CosmosState, now: number): PlanetEvent[] {
  const added: PlanetEvent[] = [];
  const space = state.planets.filter((p) => eraIndex(state.dev[p.id]?.age ?? 0, p.spark) >= maxEra(p.spark));
  for (let i = 0; i < space.length; i++) {
    for (let j = i + 1; j < space.length; j++) {
      const a = space[i], b = space[j];
      const key = [a.id, b.id];
      if (state.relations.some((r) => (r.a === key[0] && r.b === key[1]) || (r.a === key[1] && r.b === key[0]))) continue;
      const ally = Math.random() < 0.7;
      state.relations.push({ a: key[0], b: key[1], state: ally ? 'ally' : 'enemy', t: now });
      if (state.relations.length > 24) state.relations.shift();
      const ta = ally ? `${b.name} greets ${a.name} with open arms — trade flows between worlds.` : `${b.name} meets ${a.name} with hostility — sparks fly between worlds.`;
      const tb = ally ? `First contact with ${a.name}: an alliance is born.` : `First contact with ${a.name}: they declare their enmity!`;
      for (const [p, text] of [[a, ta], [b, tb]] as [PlanetDef, string][]) {
        const e: PlanetEvent = { t: now, kind: 'contact', text };
        pushEvent(state.dev[p.id] ?? (state.dev[p.id] = newDev()), e);
        added.push(e);
      }
    }
  }
  return added;
}

/** 3+ living planets across 2+ universes, one Space Age, two faithful worlds. */
export function rulerAchieved(state: CosmosState): boolean {
  if (state.planets.length < 3) return false;
  const universes = new Set(state.planets.map((p) => p.universeId));
  if (universes.size < 2) return false;
  const spaceAge = state.planets.some((p) => eraIndex(state.dev[p.id]?.age ?? 0, p.spark) >= maxEra(p.spark));
  if (!spaceAge) return false;
  const faithful = state.planets.filter((p) => (state.dev[p.id]?.faith ?? 0) >= 60).length;
  return faithful >= 2;
}

// --------------------------- persistence ---------------------------

const KEY = 'godverse.cosmos.v1';
const snapKey = (id: string) => `godverse.snap.${id}`;

/** Storage accessor: works in the browser and under the headless test stub. */
interface KVStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
function store(): KVStore | null {
  try {
    const w = (globalThis as { window?: { localStorage?: unknown } }).window;
    if (w && w.localStorage) return w.localStorage as KVStore;
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch { /* ignore */ }
  return null;
}

export function emptyCosmos(): CosmosState {
  return { universes: [], planets: [], dev: {}, activeId: null, relations: [], rulerShown: false };
}

export function loadCosmos(): CosmosState {
  try {
    const s = store();
    if (!s) return emptyCosmos();
    const raw = s.getItem(KEY);
    if (!raw) return emptyCosmos();
    const v = JSON.parse(raw) as Partial<CosmosState>;
    return {
      universes: Array.isArray(v.universes) ? v.universes : [],
      planets: Array.isArray(v.planets) ? v.planets : [],
      dev: v.dev && typeof v.dev === 'object' ? (v.dev as Record<string, PlanetDev>) : {},
      activeId: typeof v.activeId === 'string' ? v.activeId : null,
      relations: Array.isArray(v.relations) ? v.relations : [],
      rulerShown: !!v.rulerShown,
    };
  } catch {
    return emptyCosmos();
  }
}

export function saveCosmos(state: CosmosState): boolean {
  try {
    const s = store();
    if (!s) return false;
    s.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export interface PlanetSnapshot {
  seed: number;
  player: { x: number; y: number; z: number; yaw: number; pitch: number; form: string; flying: boolean; speedLevel: number; hp: number; invulnerable: boolean };
  hour: number; weather: string; seaLevel: number;
  heights: [number, number][];
  origs: [number, number][];
  deadBuildings: number[];
  deadSegs: [number, number[]][];
  destroyedCount: number;
  deadScatter: number[];
}

export function saveSnap(id: string, snap: PlanetSnapshot): boolean {
  try {
    const s = store();
    if (!s) return false;
    s.setItem(snapKey(id), JSON.stringify(snap));
    return true;
  } catch {
    return false;
  }
}

export function loadSnap(id: string): PlanetSnapshot | null {
  try {
    const s = store();
    if (!s) return null;
    const raw = s.getItem(snapKey(id));
    if (!raw) return null;
    const v = JSON.parse(raw) as PlanetSnapshot;
    if (typeof v.seed !== 'number' || !Array.isArray(v.heights) || !Array.isArray(v.deadBuildings)) return null;
    return v;
  } catch {
    return null;
  }
}

export function deleteSnap(id: string): void {
  try {
    store()?.removeItem(snapKey(id));
  } catch { /* ignore */ }
}

// --------------------------- mutations ---------------------------

let uid = 0;
const newId = (p: string) => `${p}_${Date.now().toString(36)}_${(uid++).toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

export function createUniverse(state: CosmosState, name: string): UniverseDef | null {
  if (state.universes.length >= MAX_UNIVERSES) return null;
  const u: UniverseDef = {
    id: newId('u'),
    name: name.trim().slice(0, 24) || `Universe ${state.universes.length + 1}`,
    color: UNIVERSE_COLORS[state.universes.length % UNIVERSE_COLORS.length],
    createdAt: Date.now(),
  };
  state.universes.push(u);
  return u;
}

export function createPlanet(
  state: CosmosState, universeId: string,
  p: { name: string; env: EnvId; resources: ResourceId[]; speciesIds: string[]; spark: Spark },
): PlanetDef | null {
  const u = state.universes.find((x) => x.id === universeId);
  if (!u) return null;
  const mine = state.planets.filter((x) => x.universeId === universeId);
  if (state.planets.length >= MAX_PLANETS || mine.length >= PLANETS_PER_UNIVERSE) return null;
  if (p.speciesIds.length < 1 || p.speciesIds.length > 3) return null;
  const spark: Spark = p.spark === 'arcane' || p.spark === 'intellect' ? p.spark : 'intellect';
  const def: PlanetDef = {
    id: newId('p'),
    universeId,
    name: p.name.trim().slice(0, 24) || `World ${state.planets.length + 1}`,
    env: ENVS.some((e) => e.id === p.env) ? p.env : 'verdant',
    resources: p.resources.slice(0, 4),
    speciesIds: p.speciesIds.slice(0, 3),
    spark,
    seed: Math.floor(Math.random() * 1e9),
    createdAt: Date.now(),
  };
  state.planets.push(def);
  state.dev[def.id] = newDev();
  return def;
}

/** Spark = majority of the assigned species (ties → first). */
export function planetSpark(def: PlanetDef, species: Species[]): Spark {
  const mine = species.filter((s) => def.speciesIds.includes(s.id));
  if (mine.length === 0) return def.spark;
  const arcane = mine.filter((s) => s.spark === 'arcane').length;
  return arcane * 2 > mine.length ? 'arcane' : 'intellect';
}

export function removePlanet(state: CosmosState, id: string): void {
  state.planets = state.planets.filter((p) => p.id !== id);
  delete state.dev[id];
  state.relations = state.relations.filter((r) => r.a !== id && r.b !== id);
  if (state.activeId === id) state.activeId = null;
  deleteSnap(id);
}

export function removeUniverse(state: CosmosState, id: string): string[] {
  const doomed = state.planets.filter((p) => p.universeId === id).map((p) => p.id);
  for (const pid of doomed) removePlanet(state, pid);
  state.universes = state.universes.filter((u) => u.id !== id);
  return doomed;
}
