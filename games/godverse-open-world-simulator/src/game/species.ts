import { clamp, pick } from './noise';

// ---------------------------------------------------------------------------
// Archive of Life — species model, validation and persistence.
// Pure data module: no three.js, no DOM beyond guarded localStorage.
// ---------------------------------------------------------------------------

export type Spark = 'arcane' | 'intellect';
export type FoodSource = 'flora' | 'fauna' | 'omnivore' | 'photosynthesis' | 'crystal' | 'thermal';
export type TraitId = 'peaceful' | 'industrial' | 'devout' | 'warlike' | 'curious' | 'nomadic';
export type BodyPreset = 'humanoid' | 'stocky' | 'tall' | 'small' | 'synthetic';

export interface Species {
  id: string;
  name: string;
  lore: string;
  spark: Spark;
  food: FoodSource;
  traits: TraitId[];
  body: BodyPreset;
  scale: number; // 0.8 – 1.3
  colors: { skin: string; eyes: string; shirt: string; pants: string };
  parts: { horns: boolean; ears: boolean; antennae: boolean; glowEyes: boolean };
  createdAt: number;
}

export interface TraitDef { id: TraitId; name: string; desc: string; color: string }
export interface FoodDef { id: FoodSource; name: string; desc: string; needs: string; color: string }
export interface SparkDef { id: Spark; name: string; tag: string; desc: string; color: string }
export interface BodyDef { id: BodyPreset; name: string; desc: string; w: number; h: number }

export const MAX_SPECIES = 12;
export const MIN_TRAITS = 2;
export const MAX_TRAITS = 3;

export const SPARKS: SparkDef[] = [
  { id: 'arcane', name: 'Arcane', tag: 'Born with powers', desc: 'Their people are born with magic — mystic wonders, slower progress, and they recognize divine power when they see it.', color: '#c08bff' },
  { id: 'intellect', name: 'Intellect', tag: 'No powers · High science', desc: 'No magic, but brilliant minds — they advance through eras of science toward the space age.', color: '#6bd9ff' },
];

export const TRAITS: TraitDef[] = [
  { id: 'peaceful', name: 'Peaceful', desc: 'They flee disasters and welcome your blessings.', color: '#7dff9a' },
  { id: 'industrial', name: 'Industrial', desc: 'Constant construction — their districts grow fastest.', color: '#ffb84d' },
  { id: 'devout', name: 'Devout', desc: 'They pray to you; faith rises quickly.', color: '#ffd24d' },
  { id: 'warlike', name: 'Warlike', desc: 'They train and fight; friction events are common.', color: '#ff6a6a' },
  { id: 'curious', name: 'Curious', desc: 'They study everything — discoveries come sooner.', color: '#6bd9ff' },
  { id: 'nomadic', name: 'Nomadic', desc: 'They roam between districts; settlements shift.', color: '#c8a2ff' },
];

export const FOODS: FoodDef[] = [
  { id: 'flora', name: 'Flora-eaters', desc: 'Live off fruits and grains.', needs: 'Needs farmland and forests', color: '#7dff9a' },
  { id: 'fauna', name: 'Fauna-hunters', desc: 'Hunt the wildlife of the planet.', needs: 'Needs animal herds', color: '#ff9a6a' },
  { id: 'omnivore', name: 'Omnivores', desc: 'Eat anything that grows or runs.', needs: 'Survives on almost any world', color: '#ffd24d' },
  { id: 'photosynthesis', name: 'Photosynthesizers', desc: 'Feed on sunlight itself.', needs: 'Needs open land and clear skies', color: '#ffe27a' },
  { id: 'crystal', name: 'Crystal-drinkers', desc: 'Dissolve minerals for energy.', needs: 'Needs crystal deposits', color: '#6bd9ff' },
  { id: 'thermal', name: 'Thermal-fed', desc: 'Bask in volcanic heat.', needs: 'Needs volcanic or desert heat', color: '#ff6a4d' },
];

export const BODIES: BodyDef[] = [
  { id: 'humanoid', name: 'Humanoid', desc: 'Classic balanced form', w: 1, h: 1 },
  { id: 'stocky', name: 'Stocky', desc: 'Broad and sturdy', w: 1.28, h: 0.9 },
  { id: 'tall', name: 'Tall', desc: 'Long-limbed and graceful', w: 0.88, h: 1.12 },
  { id: 'small', name: 'Small', desc: 'Compact and swift', w: 1.12, h: 0.78 },
  { id: 'synthetic', name: 'Synthetic', desc: 'Built, not born', w: 1.04, h: 1.02 },
];

const NAME_A = ['Vor', 'Kel', 'An', 'Zy', 'Mir', 'Thor', 'Lum', 'Nex', 'Or', 'Ser', 'Kael', 'Vash', 'El', 'Rho', 'Qua', 'Fen', 'Tal', 'Bru'];
const NAME_B = ['an', 'i', 'u', 'ok', 'ar', 'en', 'is', 'yx', 'ova', 'ath', 'el', 'um', 'ia', 'or'];

export function randomSpeciesName(): string {
  return pick(NAME_A) + pick(NAME_B);
}

export function defaultColors(spark: Spark): Species['colors'] {
  return spark === 'arcane'
    ? { skin: '#e8c9a0', eyes: '#7a3aff', shirt: '#8a5cd8', pants: '#2f2a4a' }
    : { skin: '#d8cfc4', eyes: '#2a7aff', shirt: '#9fb4c8', pants: '#3a4556' };
}

export function bodyFactors(body: BodyPreset): { w: number; h: number } {
  const b = BODIES.find((x) => x.id === body) ?? BODIES[0];
  return { w: b.w, h: b.h };
}

let seq = 0;
export function createSpecies(p: Partial<Species> = {}): Species {
  const spark: Spark = p.spark === 'intellect' || p.spark === 'arcane' ? p.spark : 'arcane';
  const traits = Array.isArray(p.traits) ? p.traits.filter((t) => TRAITS.some((x) => x.id === t)) : [];
  return {
    id: `sp_${Date.now().toString(36)}_${(seq++).toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 24) : randomSpeciesName(),
    lore: typeof p.lore === 'string' ? p.lore.slice(0, 140) : '',
    spark,
    food: FOODS.some((f) => f.id === p.food) ? p.food as FoodSource : 'omnivore',
    traits: (traits.length >= MIN_TRAITS ? traits : (['peaceful', 'curious'] as TraitId[])).slice(0, MAX_TRAITS),
    body: BODIES.some((b) => b.id === p.body) ? p.body as BodyPreset : 'humanoid',
    scale: clamp(typeof p.scale === 'number' && Number.isFinite(p.scale) ? p.scale : 1, 0.8, 1.3),
    colors: { ...defaultColors(spark), ...(p.colors ?? {}) },
    parts: { horns: false, ears: false, antennae: false, glowEyes: false, ...(p.parts ?? {}) },
    createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now(),
  };
}

const HEX = /^#[0-9a-f]{6}$/i;

/** Returns an error message, or null when the species is valid. */
export function validateSpecies(v: unknown): string | null {
  if (typeof v !== 'object' || v === null) return 'Not a species record';
  const s = v as Partial<Species>;
  if (typeof s.id !== 'string' || !s.id) return 'Missing species id';
  if (typeof s.name !== 'string' || !s.name.trim() || s.name.length > 24) return 'Name must be 1–24 characters';
  if (typeof s.lore !== 'string' || s.lore.length > 140) return 'Lore is too long';
  if (s.spark !== 'arcane' && s.spark !== 'intellect') return 'Unknown origin spark';
  if (!FOODS.some((f) => f.id === s.food)) return 'Unknown food source';
  if (!Array.isArray(s.traits) || s.traits.length < MIN_TRAITS || s.traits.length > MAX_TRAITS) return `Nature needs ${MIN_TRAITS}–${MAX_TRAITS} traits`;
  if (!s.traits.every((t) => TRAITS.some((x) => x.id === t))) return 'Unknown trait';
  if (!BODIES.some((b) => b.id === s.body)) return 'Unknown body preset';
  if (typeof s.scale !== 'number' || !Number.isFinite(s.scale) || s.scale < 0.5 || s.scale > 2) return 'Invalid scale';
  const c = s.colors as Species['colors'] | undefined;
  if (!c || !HEX.test(c.skin ?? '') || !HEX.test(c.eyes ?? '') || !HEX.test(c.shirt ?? '') || !HEX.test(c.pants ?? '')) return 'Invalid colors';
  const p = s.parts as Species['parts'] | undefined;
  if (!p || typeof p.horns !== 'boolean' || typeof p.ears !== 'boolean' || typeof p.antennae !== 'boolean' || typeof p.glowEyes !== 'boolean') return 'Invalid parts';
  if (typeof s.createdAt !== 'number' || !Number.isFinite(s.createdAt)) return 'Invalid timestamp';
  return null;
}

export function serializeSpecies(list: Species[]): string {
  return JSON.stringify(list.slice(0, MAX_SPECIES));
}

/** Parse stored species JSON, dropping anything invalid. */
export function parseSpecies(raw: string): Species[] {
  try {
    const arr: unknown = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter((x) => validateSpecies(x) === null).slice(0, MAX_SPECIES) as Species[];
  } catch {
    return [];
  }
}

const KEY = 'godverse.species.v1';

export function loadSpecies(): Species[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(KEY);
    return raw ? parseSpecies(raw) : [];
  } catch {
    return [];
  }
}

export function saveSpecies(list: Species[]): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(KEY, serializeSpecies(list));
    return true;
  } catch {
    return false;
  }
}
