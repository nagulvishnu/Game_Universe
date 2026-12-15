import { REGIONS, CONNECTORS, BUMPS, LAKES, RIVERS, FLAT, FLOATING, SANCT_POS, type Region } from '../data/world.ts';
import { BUILDINGS, PROPS, CITY_C, roadAt, mulberry32 } from './layout.ts';

export const CH = 96; // chunk size in meters
const FLAME_C = REGIONS.find((r) => r.id === 'flame')!.c;

const hash = (ix: number, iz: number, s = 0) => {
  let n = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(s + 1, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
};
export function noise(x: number, z: number, s = 0) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, s), b = hash(ix + 1, iz, s), c = hash(ix, iz + 1, s), d = hash(ix + 1, iz + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x: number, z: number, oct = 4, s = 0) {
  let a = 0.5, f = 1, t = 0;
  for (let i = 0; i < oct; i++) { t += a * noise(x * f, z * f, s + i); f *= 2; a *= 0.5; }
  return t / (1 - Math.pow(0.5, oct)) * 0.5;
}
const ridge = (x: number, z: number, oct = 3) => {
  let a = 0.5, f = 1, t = 0;
  for (let i = 0; i < oct; i++) { t += a * (1 - Math.abs(noise(x * f, z * f, 40 + i) * 2 - 1)); f *= 2; a *= 0.5; }
  return t / (1 - Math.pow(0.5, oct)) * 0.5;
};
export const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const VOLC: [number, number] = [520, -110];

export function regionAt(x: number, z: number): Region {
  let best = REGIONS[0], bd = 1e9;
  for (const r of REGIONS) {
    const d = Math.hypot(x - r.c[0], z - r.c[1]) / r.r;
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}

const flatH: (number | null)[] = FLAT.map((f) => f[3] ?? null);
function flatInfluence(x: number, z: number, pad = 0) {
  let m = 0;
  for (const f of FLAT) {
    const d = Math.hypot(x - f[0], z - f[1]);
    m = Math.max(m, smooth(f[2] * 1.4 + pad, f[2] + pad, d));
  }
  return m;
}

export function lavaFactor(x: number, z: number): number {
  const dx = x - FLAME_C[0], dz = z - FLAME_C[1];
  if (dx * dx + dz * dz > 300 * 300) return 0;
  const vd = Math.hypot(x - VOLC[0], z - VOLC[1]);
  if (vd < 20) return 1;
  const n = Math.abs(noise(x * 0.011 + 3, z * 0.011 + 9) - 0.5);
  const f = 1 - smooth(0.016, 0.04, n);
  return f * smooth(60, 90, vd) * (1 - flatInfluence(x, z, 14));
}

function landHeight(id: string, x: number, z: number, e: number): number {
  switch (id) {
    case 'verdant': return 5.5 + 9 * fbm(x * 0.009, z * 0.009, 3) + 2.5 * noise(x * 0.05, z * 0.05);
    case 'flame': {
      const vd = Math.hypot(x - VOLC[0], z - VOLC[1]);
      return 12 + 26 * ridge(x * 0.006, z * 0.006, 3) + 85 * Math.exp(-((vd / 105) ** 2)) - 30 * Math.exp(-((vd / 26) ** 2)) + 2 * noise(x * 0.08, z * 0.08) - 3 * lavaFactor(x, z);
    }
    case 'azure': return 3.4 + 2.4 * fbm(x * 0.02, z * 0.02, 3) + 1.2 * noise(x * 0.07, z * 0.07);
    case 'metropolis': return 7 + 1.6 * fbm(x * 0.02, z * 0.02, 2);
    case 'skylands': return 30 + (45 + 60 * e) * ridge(x * 0.007, z * 0.007, 3) + 70 * Math.exp(-((Math.hypot(x + 20, z + 560) / 90) ** 2));
    default: return 7 + 4.5 * fbm(x * 0.02, z * 0.02, 3);
  }
}

export function baseHeight(x: number, z: number): number {
  const sea = -15 - 11 * fbm(x * 0.004 + 50, z * 0.004, 3);
  const tr = Math.max(0, 1 - Math.abs(noise(x * 0.0035 + 20, z * 0.0035 + 5) * 2 - 1) * 5) * smooth(520, 760, Math.hypot(x, z - 300));
  let h = sea - 30 * tr;
  for (let i = 0; i < REGIONS.length; i++) {
    const r = REGIONS[i];
    const d = Math.hypot(x - r.c[0], z - r.c[1]);
    if (d > r.r * 1.3) continue;
    const dd = d + (fbm(x * 0.006 + i * 13, z * 0.006, 2) - 0.5) * r.r * 0.45;
    if (dd > r.r) continue;
    const e = smooth(r.r, r.r * 0.78, dd);
    h = Math.max(h, lerp(-26, landHeight(r.id, x, z, e), Math.sqrt(e)));
  }
  for (let i = 0; i < CONNECTORS.length; i++) {
    const c = CONNECTORS[i];
    const d = Math.hypot(x - c[0], z - c[1]);
    if (d > c[2] * 1.3) continue;
    const dd = d + (fbm(x * 0.01 + i * 7, z * 0.01, 2) - 0.5) * c[2] * 0.4;
    if (dd > c[2]) continue;
    const e = smooth(c[2], c[2] * 0.7, dd);
    const rg = regionAt(x, z);
    h = Math.max(h, lerp(-26, rg.id === 'flame' ? landHeight('flame', x, z, e) * 0.5 + 4 : 4.5 + 4 * fbm(x * 0.02, z * 0.02, 2), Math.sqrt(e)));
  }
  for (const b of BUMPS) {
    const d = Math.hypot(x - b[0], z - b[1]);
    if (d < b[2] * 1.6 && h > -1) h += b[3] * Math.exp(-((d / b[2]) ** 2) * 1.6) * (0.8 + 0.4 * noise(x * 0.04, z * 0.04));
  }
  for (const l of LAKES) {
    const d = Math.hypot(x - l[0], z - l[1]);
    if (d < l[2] * 1.3 && l[3] > 0) h = lerp(h, Math.min(h, -l[3]), smooth(l[2] * 1.15, l[2] * 0.55, d));
  }
  for (const rv of RIVERS) {
    for (let i = 0; i < rv.length - 1; i++) {
      const [ax, az] = rv[i], [bx, bz] = rv[i + 1];
      const vx = bx - ax, vz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
      const d = Math.hypot(x - (ax + vx * t), z - (az + vz * t));
      if (d < 14) h = lerp(h, Math.min(h, -1.2), smooth(13, 4.5, d));
    }
  }
  return h;
}

export function heightAt(x: number, z: number): number {
  let h = baseHeight(x, z);
  for (let i = 0; i < FLAT.length; i++) {
    const f = FLAT[i];
    const d = Math.hypot(x - f[0], z - f[1]);
    if (d > f[2] * 1.4) continue;
    if (flatH[i] === null) flatH[i] = Math.max(2.2, baseHeight(f[0], f[1]));
    h = lerp(h, flatH[i]!, smooth(f[2] * 1.4, f[2], d));
  }
  return h;
}

export type Biome = 'sea' | 'beach' | 'grass' | 'forest' | 'mountain' | 'snow' | 'volcanic' | 'lava' | 'ashforest' | 'city' | 'sanct';
export function biomeAt(x: number, z: number, h = heightAt(x, z)): Biome {
  const reg = regionAt(x, z);
  if (h < -0.3) return 'sea';
  if (h < 1.5) return 'beach';
  const f = fbm(x * 0.011 + 7, z * 0.011, 3);
  switch (reg.id) {
    case 'verdant': return h > 58 ? 'snow' : h > 34 ? 'mountain' : f > 0.5 ? 'forest' : 'grass';
    case 'flame': return lavaFactor(x, z) > 0.4 ? 'lava' : f > 0.55 && h < 35 ? 'ashforest' : 'volcanic';
    case 'azure': return h < 3.2 ? 'beach' : f > 0.55 ? 'forest' : 'grass';
    case 'metropolis': return Math.hypot(x - CITY_C[0], z - CITY_C[1]) < 118 ? 'city' : f > 0.55 ? 'forest' : 'grass';
    case 'skylands': return h > 120 ? 'snow' : h > 62 ? 'mountain' : f > 0.5 ? 'forest' : 'grass';
    default: return 'sanct';
  }
}

const hex = (s: string): [number, number, number] => [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255];
const PAL: Record<string, [number, number, number]> = {
  sand: hex('#d8c890'), deep: hex('#33506e'), beach: hex('#ecdca4'), grass: hex('#6fbf4a'), grass2: hex('#86d25a'), forest: hex('#4a9a3a'),
  mountain: hex('#8c8a7c'), snow: hex('#f2f6fa'), volcanic: hex('#4a3c3a'), ash: hex('#363034'), lava: hex('#ff7a20'), road: hex('#5a5f6c'),
  pave: hex('#b0b0b8'), sanct: hex('#8ad860'), rock: hex('#7a766c'), skyg: hex('#7ac060'),
};
export function colorAt(x: number, z: number, h: number, slope: number, out: number[]): number {
  const b = biomeAt(x, z, h);
  const n = noise(x * 0.09, z * 0.09, 3) * 0.14 - 0.07;
  let c = PAL.grass, glow = 0;
  switch (b) {
    case 'sea': { const t = smooth(-2, -34, h); c = [lerp(PAL.sand[0], PAL.deep[0], t), lerp(PAL.sand[1], PAL.deep[1], t), lerp(PAL.sand[2], PAL.deep[2], t)]; break; }
    case 'beach': c = PAL.beach; break;
    case 'grass': c = noise(x * 0.03, z * 0.03, 8) > 0.5 ? PAL.grass2 : PAL.grass; break;
    case 'forest': c = PAL.forest; break;
    case 'mountain': c = PAL.mountain; break;
    case 'snow': c = PAL.snow; break;
    case 'volcanic': c = PAL.volcanic; break;
    case 'ashforest': c = PAL.ash; break;
    case 'lava': c = PAL.lava; glow = 1; break;
    case 'city': c = roadAt(x, z) ? PAL.road : PAL.pave; break;
    case 'sanct': c = PAL.sanct; break;
  }
  if (b === 'grass' || b === 'forest') {
    const f = fbm(x * 0.011 + 7, z * 0.011, 3);
    const canopy = smooth(0.44, 0.59, f);
    const shore = smooth(1.5, regionAt(x, z).id === 'azure' ? 5 : 3.5, h);
    c = [0, 1, 2].map((i) => lerp(PAL.beach[i], lerp(PAL.grass[i], PAL.forest[i], canopy), shore)) as [number, number, number];
  }
  if (b !== 'lava' && b !== 'sea' && b !== 'city') {
    const lf = regionAt(x, z).id === 'flame' ? lavaFactor(x, z) : 0;
    if (lf > 0.05) { glow = Math.min(0.9, lf * 1.3); c = [lerp(c[0], PAL.lava[0], lf), lerp(c[1], PAL.lava[1], lf), lerp(c[2], PAL.lava[2], lf)]; }
    if (slope > 0.62 && b !== 'snow') { const t = smooth(0.62, 1.0, slope); c = [lerp(c[0], PAL.rock[0], t), lerp(c[1], PAL.rock[1], t), lerp(c[2], PAL.rock[2], t)]; }
    if (regionAt(x, z).id === 'skylands' && b === 'mountain' && h > 100) c = [lerp(c[0], PAL.snow[0], 0.5), lerp(c[1], PAL.snow[1], 0.5), lerp(c[2], PAL.snow[2], 0.5)];
  }
  out[0] = Math.min(1, Math.max(0, c[0] + n)); out[1] = Math.min(1, Math.max(0, c[1] + n)); out[2] = Math.min(1, Math.max(0, c[2] + n));
  return glow;
}

// ------------------------------------------------------------------ water
export const WATER_Y = 0;
export function waveAt(x: number, z: number, t: number) {
  return Math.sin(x * 0.11 + t * 1.3) * 0.22 + Math.sin(z * 0.15 - t * 1.7) * 0.16 + Math.sin((x + z) * 0.23 + t * 2.1) * 0.08;
}
export const isWater = (x: number, z: number) => heightAt(x, z) < WATER_Y - 0.15;

// ------------------------------------------------------------------ obstacles
export interface Obs { kind: 'c' | 'b'; x: number; z: number; r: number; hw: number; hd: number; top: number; bot: number; solid: boolean; tree?: boolean; id?: string }
const buckets = new Map<number, Obs[]>();
const bk = (cx: number, cz: number) => (cx + 512) * 1024 + (cz + 512);
const cOf = (v: number) => Math.floor(v / CH);
function addObs(o: Obs) {
  const k = bk(cOf(o.x), cOf(o.z));
  let a = buckets.get(k);
  if (!a) { a = []; buckets.set(k, a); }
  a.push(o);
}
let staticReady = false;
function ensureStatic() {
  if (staticReady) return;
  staticReady = true;
  for (const b of BUILDINGS) {
    const y = heightAt(b.x, b.z);
    addObs({ kind: 'b', x: b.x, z: b.z, r: 0, hw: b.hw, hd: b.hd, top: y + b.h, bot: -999, solid: true });
  }
  for (const p of PROPS) {
    if (p.kind === 'banner' || p.kind === 'stone' && p.r < 1.3) continue;
    addObs({ kind: 'c', x: p.x, z: p.z, r: p.r, hw: 0, hd: 0, top: heightAt(p.x, p.z) + p.h, bot: -999, solid: true, id: p.id });
  }
  for (const f of FLOATING) addObs({ kind: 'c', x: f.x, z: f.z, r: f.r * 0.96, hw: 0, hd: 0, top: f.y, bot: f.y - 9, solid: true });
  void SANCT_POS;
}

export interface Tree { x: number; z: number; y: number; h: number; r: number; k: 'pine' | 'broad' | 'palm' | 'ash' | 'giant' }
export interface Rock { x: number; z: number; y: number; s: number }
export interface Pickup { id: string; x: number; z: number; y: number; item: string; n: number }
export interface Content { cx: number; cz: number; trees: Tree[]; rocks: Rock[]; grass: number[]; flowers: number[]; corals: number[]; pickups: Pickup[]; obs: Obs[] }
const contents = new Map<number, Content>();

const DENS: Record<Biome, number> = { sea: 0, beach: 0.02, grass: 0.05, forest: 0.85, mountain: 0.06, snow: 0, volcanic: 0.015, lava: 0, ashforest: 0.5, city: 0, sanct: 0.08 };

export function getContent(cx: number, cz: number): Content {
  ensureStatic();
  const key = bk(cx, cz);
  const have = contents.get(key);
  if (have) return have;
  const rng = mulberry32(hash(cx, cz, 99) * 4294967296);
  const c: Content = { cx, cz, trees: [], rocks: [], grass: [], flowers: [], corals: [], pickups: [], obs: [] };
  const x0 = cx * CH, z0 = cz * CH, step = 6.5;
  const slopeAt = (x: number, z: number, h: number) => Math.max(Math.abs(heightAt(x + 1.5, z) - h), Math.abs(heightAt(x, z + 1.5) - h)) / 1.5;
  for (let gx = 0; gx < CH; gx += step) for (let gz = 0; gz < CH; gz += step) {
    const x = x0 + gx + rng() * step, z = z0 + gz + rng() * step;
    const h = heightAt(x, z);
    const roll = rng();
    if (h < -2.2) {
      // sea floor: coral/rocks in azure shallows
      const reg = regionAt(x, z);
      if (h > -22 && (reg.id === 'azure' || reg.id === 'metropolis') && roll < 0.55 && Math.hypot(x, z) > 60) c.corals.push(x, h, z, 0.6 + rng() * 1.6, Math.floor(rng() * 6));
      else if (roll < 0.08) c.rocks.push({ x, z, y: h, s: 0.8 + rng() * 2 });
      continue;
    }
    if (h < 0.4) continue;
    const biome = biomeAt(x, z, h);
    if (flatInfluence(x, z, 3) > 0.02) continue;
    const sl = slopeAt(x, z, h);
    const reg = regionAt(x, z);
    let dens = DENS[biome];
    if (reg.id === 'skylands' && biome === 'forest') dens = 0.45;
    if (reg.id === 'verdant' && biome === 'forest') dens = 0.92;
    if (reg.id === 'verdant' && biome === 'grass') dens = 0.14;
    if (reg.id === 'sanctuary') dens = Math.max(dens, 0.24);
    if (reg.id === 'azure' && biome === 'beach') dens = 0.05;
    if (biome === 'beach' && reg.id !== 'azure') dens = 0;
    if (biome === 'city') dens = 0.0;
    if (roll < dens && sl < 0.8) {
      let k: Tree['k'] = biome === 'beach' ? 'palm' : biome === 'ashforest' || biome === 'volcanic' ? 'ash' : biome === 'forest' && rng() < 0.45 || reg.id === 'skylands' || biome === 'mountain' ? 'pine' : 'broad';
      const giantChance = reg.id === 'verdant' ? 0.13 : reg.id === 'sanctuary' ? 0.11 : reg.id === 'skylands' ? 0.1 : biome === 'forest' ? 0.06 : 0;
      if ((biome === 'forest' || biome === 'grass' || reg.id === 'sanctuary') && h > 1.5 && rng() < giantChance) k = 'giant';
      const hh = k === 'giant' ? 16 + rng() * 13 : k === 'pine' ? 9 + rng() * 8 : k === 'palm' ? 8 + rng() * 4 : k === 'ash' ? 5 + rng() * 4 : 7 + rng() * 6;
      const rr = k === 'giant' ? 4.8 + rng() * 1.8 : k === 'pine' ? 2.8 : k === 'broad' ? 3.4 : k === 'palm' ? 2.8 : 1.8;
      c.trees.push({ x, z, y: h, h: hh, r: rr, k });
    } else if ((biome === 'mountain' || biome === 'volcanic' || biome === 'snow') && roll > 0.78 && roll < 0.9 && sl < 1.5) {
      c.rocks.push({ x, z, y: h, s: 0.9 + rng() * 2.4 });
    } else if ((biome === 'grass' || biome === 'sanct') && roll > 0.9 && roll < 0.96) {
      c.rocks.push({ x, z, y: h, s: 0.5 + rng() * 0.9 });
    }
  }
  // grass tufts + flowers
  for (let i = 0; i < 340; i++) {
    const x = x0 + rng() * CH, z = z0 + rng() * CH;
    const h = heightAt(x, z);
    if (h < 1.2) continue;
    const b = biomeAt(x, z, h);
    if (b === 'grass' || b === 'forest' || b === 'sanct') {
      c.grass.push(x, h, z, 0.5 + rng() * 0.7);
      if (rng() < 0.16 && b !== 'forest') c.flowers.push(x + 0.3, h + 0.35, z, Math.floor(rng() * 5));
    }
  }
  // pickups
  const np = rng() < 0.7 ? 1 + Math.floor(rng() * 2) : 0;
  for (let i = 0; i < np; i++) {
    const x = x0 + rng() * CH, z = z0 + rng() * CH;
    const h = heightAt(x, z);
    if (h < 0.8 || flatInfluence(x, z, 2) > 0.05) continue;
    const r = rng();
    const item = r < 0.38 ? 'berry' : r < 0.6 ? 'pokeBall' : r < 0.74 ? 'potion' : r < 0.86 ? 'starShard' : r < 0.94 ? 'greatBall' : 'superPotion';
    c.pickups.push({ id: `p${cx}_${cz}_${i}`, x, z, y: h + 0.9, item, n: item === 'berry' || item === 'pokeBall' ? 2 : 1 });
  }
  for (const t of c.trees) {
    const giant = t.k === 'giant';
    const trunkR = giant ? Math.max(0.95, t.r * 0.22) : t.k === 'palm' ? 0.45 : 0.65;
    const trunk: Obs = { kind: 'c', x: t.x, z: t.z, r: trunkR, hw: 0, hd: 0, top: t.y + t.h * (giant ? 0.96 : 0.9), bot: -999, solid: true, tree: true };
    const crown: Obs = { kind: 'c', x: t.x, z: t.z, r: t.r * (giant ? 0.95 : 0.85), hw: 0, hd: 0, top: t.y + t.h * (giant ? 0.98 : 0.92), bot: t.y + t.h * (giant ? 0.55 : 0.75), solid: false };
    c.obs.push(trunk, crown);
  }
  for (const r of c.rocks) if (r.s > 1.4) c.obs.push({ kind: 'c', x: r.x, z: r.z, r: r.s * 0.85, hw: 0, hd: 0, top: r.y + r.s * 0.9, bot: -999, solid: true });
  for (const o of c.obs) addObs(o);
  contents.set(key, c);
  return c;
}
export function dropContent(cx: number, cz: number) {
  const key = bk(cx, cz);
  const c = contents.get(key);
  if (!c) return;
  const arr = buckets.get(key);
  if (arr) buckets.set(key, arr.filter((o) => !c.obs.includes(o)));
  contents.delete(key);
}

let caveFloorState: { x: number; z: number; r: number; y: number; surfaceY: number } | null = null;
export function setCaveFloor(v: typeof caveFloorState) { caveFloorState = v; }
export function caveFloorY() { return caveFloorState?.y ?? null; }

/** Highest standable surface at (x,z) that is not above feet + step. */
export function groundAt(x: number, z: number, feet: number, step = 0.7): number {
  ensureStatic();
  const cf = caveFloorState;
  const inCave = !!cf && feet < cf.surfaceY - 4 && (x - cf.x) ** 2 + (z - cf.z) ** 2 < cf.r * cf.r;
  let g = inCave && cf ? cf.y : heightAt(x, z);
  const cx = cOf(x), cz = cOf(z);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const a = buckets.get(bk(cx + i, cz + j));
    if (!a) continue;
    for (const o of a) {
      if (o.top > feet + step || o.top <= g) continue;
      if (o.kind === 'c') { const dx = x - o.x, dz = z - o.z; if (dx * dx + dz * dz < o.r * o.r) g = o.top; }
      else if (Math.abs(x - o.x) < o.hw && Math.abs(z - o.z) < o.hd) g = o.top;
    }
  }
  return g;
}

export interface Hit { hit: boolean; nx: number; nz: number; tree?: Obs }
const hitRes: Hit = { hit: false, nx: 0, nz: 0 };
/** Pushes position out of solid obstacles. Mutates pos. */
export function collide(pos: { x: number; y: number; z: number }, rad: number, height: number): Hit {
  ensureStatic();
  hitRes.hit = false; hitRes.tree = undefined;
  if (caveFloorState && pos.y < caveFloorState.surfaceY - 4) return hitRes;
  const cx = cOf(pos.x), cz = cOf(pos.z);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const a = buckets.get(bk(cx + i, cz + j));
    if (!a) continue;
    for (const o of a) {
      if (!o.solid || pos.y >= o.top - 0.35 || pos.y + height <= o.bot) continue;
      if (o.kind === 'c') {
        const dx = pos.x - o.x, dz = pos.z - o.z, rr = rad + o.r, d2 = dx * dx + dz * dz;
        if (d2 < rr * rr) {
          const d = Math.sqrt(d2) || 1;
          const nx = d2 < 1e-12 ? 1 : dx / d, nz = d2 < 1e-12 ? 0 : dz / d;
          pos.x = o.x + nx * rr; pos.z = o.z + nz * rr;
          hitRes.hit = true; hitRes.nx = nx; hitRes.nz = nz; if (o.tree) hitRes.tree = o;
        }
      } else {
        const dx = pos.x - o.x, dz = pos.z - o.z;
        const px = o.hw + rad - Math.abs(dx), pz = o.hd + rad - Math.abs(dz);
        if (px > 0 && pz > 0) {
          if (px < pz) { pos.x += Math.sign(dx || 1) * px; hitRes.nx = Math.sign(dx || 1); hitRes.nz = 0; }
          else { pos.z += Math.sign(dz || 1) * pz; hitRes.nx = 0; hitRes.nz = Math.sign(dz || 1); }
          hitRes.hit = true;
        }
      }
    }
  }
  return hitRes;
}

/** nearest climbable tree trunk near a point */
export function nearestTree(x: number, z: number, range: number): Obs | null {
  const cx = cOf(x), cz = cOf(z);
  let best: Obs | null = null, bd = range;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const a = buckets.get(bk(cx + i, cz + j));
    if (!a) continue;
    for (const o of a) {
      if (!o.tree) continue;
      const d = Math.hypot(x - o.x, z - o.z) - o.r;
      if (d < bd) { bd = d; best = o; }
    }
  }
  return best;
}

/** Read-only camera volume check. Includes roofs and loaded tree trunks. */
export function cameraBlocked(x: number, y: number, z: number): boolean {
  ensureStatic();
  const ground = heightAt(x, z);
  // Cave/interior scene has its own floor; do not collide with the surface above it.
  if (caveFloorState && y < caveFloorState.surfaceY - 4) {
    const cave = caveFloorState;
    return Math.hypot(x - cave.x, z - cave.z) > cave.r - 0.5 || y < cave.y + 0.35;
  }
  if (y < ground + 0.35) return true;
  const cx = cOf(x), cz = cOf(z), radius = 0.3;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const list = buckets.get(bk(cx + i, cz + j));
    if (!list) continue;
    for (const o of list) {
      if (!o.solid || y > o.top + (o.kind === 'b' ? 3.2 : radius) || y < o.bot - radius) continue;
      if (o.kind === 'b' ? Math.abs(x - o.x) < o.hw + radius && Math.abs(z - o.z) < o.hd + radius : (x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + radius) ** 2) return true;
    }
  }
  return false;
}
