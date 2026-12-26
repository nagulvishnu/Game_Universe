/* Deterministic terrain function for the single continuous world (and flat instanced arenas). */
import * as THREE from "three";
import { REGIONS, REGION_IDS, POIS, ROADS, CELESTIAL_BRIDGES, CELESTIAL_ISLANDS, type RegionId } from "../data/world";

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a += 0x6d2b79f5; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hashN = (x: number, y: number) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
export function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hashN(xi, yi), b = hashN(xi + 1, yi), c = hashN(xi, yi + 1), d = hashN(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x: number, y: number) => noise(x, y) * 0.6 + noise(x * 2.1, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3) * 0.12;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const BLEND = REGION_IDS.filter((r) => r !== "celestial");
const CEL = { x: 0, z: -620, r: 168 };
export const inCelestial = (x: number, z: number) => Math.hypot(x - CEL.x, z - CEL.z) < CEL.r;

export interface Instance { active: boolean; x: number; z: number; circles: [number, number, number][]; rects: [number, number, number, number][]; color: number; theme: RegionId }
export const INSTANCE_X = 4000;
export const instance: Instance = { active: false, x: INSTANCE_X, z: 0, circles: [], rects: [], color: 0x555566, theme: "verdant" };

const weights = new Float32Array(BLEND.length);
function computeWeights(x: number, z: number) {
  const wx = x + (noise(x / 90, z / 90) - 0.5) * 90, wz = z + (noise(z / 90 + 31, x / 90) - 0.5) * 90;
  let min = 1e9;
  for (let i = 0; i < BLEND.length; i++) { const r = REGIONS[BLEND[i]]; const d = Math.hypot(wx - r.x, wz - r.z); weights[i] = d; if (d < min) min = d; }
  let sum = 0;
  for (let i = 0; i < BLEND.length; i++) { const w = Math.max(0, 1 - (weights[i] - min) / 110); weights[i] = w * w * w; sum += weights[i]; }
  for (let i = 0; i < BLEND.length; i++) weights[i] /= sum;
}

export function regionAt(x: number, z: number): RegionId {
  if (x > 2000) return instance.theme;
  if (inCelestial(x, z) || (Math.abs(x) < 24 && z < -400 && z > -520)) return "celestial";
  computeWeights(x, z);
  let best = 0;
  for (let i = 1; i < BLEND.length; i++) if (weights[i] > weights[best]) best = i;
  return BLEND[best];
}

function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): [number, number] {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return [Math.hypot(px - ax - dx * t, pz - az - dz * t), t];
}
export function roadDist(x: number, z: number) {
  let m = 1e9;
  for (const road of ROADS) for (let i = 0; i < road.length - 1; i++) {
    const a = road[i], b = road[i + 1];
    if (x < Math.min(a[0], b[0]) - 20 || x > Math.max(a[0], b[0]) + 20 || z < Math.min(a[1], b[1]) - 20 || z > Math.max(a[1], b[1]) + 20) continue;
    m = Math.min(m, segDist(x, z, a[0], a[1], b[0], b[1])[0]);
  }
  return m;
}

const FLATS = POIS.filter((p) => p.data !== "underwater").map((p) => ({ x: p.x, z: p.z, r: p.data === "leviathan" ? 9 : p.type === "village" ? 34 : p.type === "boss" ? 34 : p.type === "temple" ? 16 : p.type === "secret" || p.type === "chest" ? 6 : 10, region: p.region, village: p.type === "village" }));

export function lavaAt(x: number, z: number) {
  if (x > 2000 || Math.hypot(x - REGIONS.ashen.x, z - REGIONS.ashen.z) > 260) return 0;
  const n = Math.abs(noise(x / 75 + 9, z / 75 + 4) - 0.5);
  if (n > 0.045 || roadDist(x, z) < 9) return 0;
  for (const f of FLATS) if (Math.hypot(x - f.x, z - f.z) < f.r + 8) return 0;
  computeWeights(x, z);
  return weights[BLEND.indexOf("ashen")] > 0.9 ? 1 : 0;
}

function rawHeight(x: number, z: number): number {
  computeWeights(x, z);
  let base = 0, hill = 0;
  let wv = 0, wt = 0, wf = 0, wab = 0, was = 0;
  for (let i = 0; i < BLEND.length; i++) {
    const w = weights[i]; if (!w) continue;
    const r = REGIONS[BLEND[i]];
    base += w * r.base; hill += w * r.hill;
    if (r.id === "verdant") wv = w; else if (r.id === "tidemark") wt = w; else if (r.id === "frostveil") wf = w; else if (r.id === "abyss") wab = w; else if (r.id === "ashen") was = w;
  }
  const n = fbm(x / 70, z / 70) - 0.45;
  let h = base + n * hill * 2;
  if (wf > 0.2) h += Math.max(0, noise(x / 55 + 3, z / 55) - 0.55) * 60 * wf;
  if (was > 0.2) h += Math.max(0, noise(x / 60, z / 60 + 7) - 0.6) * 55 * was;
  // rivers and lakes
  if (wv > 0.5) { const riv = Math.abs(noise(x / 130 + 2, z / 130 + 8) - 0.5); h = lerp(h, -2.2, (1 - smooth(0.012, 0.045, riv)) * smooth(0.5, 0.9, wv)); }
  if (wf > 0.6) { const lake = noise(x / 85 + 11, z / 85 + 2); if (lake > 0.64) h = lerp(h, -1.6, smooth(0.64, 0.7, lake)); }
  // ocean: western coast with islands
  if (wt > 0.05) {
    const sea = smooth(-575, -635, x + (noise(z / 50, 3) - 0.5) * 70);
    if (sea > 0) { const isle = Math.max(0, noise(x / 40 + 5, z / 40) - 0.66) * 46; h = lerp(h, -11 + isle + n * 3, sea); }
    const cliff = noise(x / 45, z / 45 + 20); if (cliff > 0.68 && sea < 0.3) h += (cliff - 0.68) * 40 * wt;
  }
  // the abyss is a sunken cavern ringed by cliffs
  if (wab > 0.01) h += Math.sin(Math.min(1, wab) * Math.PI) * 30 * (roadDist(x, z) < 16 ? 0 : 1);
  // world rim
  const rim = smooth(800, 900, Math.hypot(x, z));
  if (rim > 0) h = x < -560 ? lerp(h, -13, rim) : lerp(h, 75 + n * 30, rim);
  // roads
  const rd = roadDist(x, z);
  if (rd < 14) {
    const t = 1 - smooth(4, 14, rd);
    let flat = base + n * Math.min(hill, 6) * 0.5;
    flat = Math.max(flat, 1.4);
    h = lerp(h, flat, t);
  }
  for (const f of FLATS) {
    const dx = x - f.x, dz = z - f.z;
    if (Math.abs(dx) > f.r + 14 || Math.abs(dz) > f.r + 14 || f.region === "celestial") continue;
    const d = Math.hypot(dx, dz);
    if (d < f.r + 14) h = lerp(h, Math.max(1.6, REGIONS[f.region].base + 0.5), 1 - smooth(f.r * 0.7, f.r + 14, d));
  }
  return h;
}

export function height(x: number, z: number): number {
  if (x > 2000) {
    for (const [cx, cz, r] of instance.circles) if (Math.hypot(x - cx, z - cz) <= r) return 1;
    for (const [x0, z0, x1, z1] of instance.rects) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return 1;
    return -30;
  }
  // two ancient causeways climb to the Celestial Dominion, following the roads
  const ramp = causeway(x, z);
  if (inCelestial(x, z)) {
    for (const [cx, cz, r] of CELESTIAL_ISLANDS) {
      const d = Math.hypot(x - cx, z - cz);
      if (d < r + (noise(x / 9, z / 9) - 0.5) * 5) return 46 + (fbm(x / 22, z / 22) - 0.5) * 2.4 * smooth(r, r * 0.6, d);
    }
    for (const [ax, az, bx, bz] of CELESTIAL_BRIDGES) if (segDist(x, z, ax, az, bx, bz)[0] < 4) return 46;
    return ramp ?? -30;
  }
  if (ramp !== null) return ramp;
  return rawHeight(x, z);
}

/** [x0, z0, x1, z1, startHeight, endHeight] */
const CAUSEWAYS: [number, number, number, number, number, number][] = [
  [0, -300, 0, -478, 6.4, 46],
  [-200, -430, -80, -520, 9, 41],
  [-80, -520, -40, -522, 41, 46],
];
function causeway(x: number, z: number): number | null {
  if (x > 10 || x < -212 || z > -295 || z < -532) return null;
  let best: number | null = null, bd = 9;
  for (const [ax, az, bx, bz, h0, h1] of CAUSEWAYS) {
    const [d, t] = segDist(x, z, ax, az, bx, bz);
    if (d < bd) { bd = d; best = lerp(h0, h1, t); }
  }
  // the foot of each causeway blends into the surrounding land
  if (best !== null && best < 10.5 && !inCelestial(x, z)) best = lerp(rawHeight(x, z), best, smooth(0, 6, z < -400 ? Math.hypot(x + 200, z + 430) : -300 - z));
  return best;
}

/** Height a walker stands on, and the surface type. Water surface is y=0. */
export function surface(x: number, z: number): { y: number; water: boolean; ice: boolean; lava: boolean } {
  const h = height(x, z);
  if (x > 2000 || inCelestial(x, z)) return { y: h, water: false, ice: false, lava: false };
  if (lavaAt(x, z)) return { y: h, water: false, ice: false, lava: true };
  if (h < 0 && x < 2000) {
    if (regionAt(x, z) === "frostveil") return { y: 0.15, water: false, ice: true, lava: false };
    return { y: h, water: true, ice: false, lava: false };
  }
  return { y: h, water: false, ice: false, lava: false };
}

const c1 = new THREE.Color(), c2 = new THREE.Color(), acc = new THREE.Color();
export function colorAt(x: number, z: number, h: number, slope: number, out: THREE.Color): number {
  if (x > 2000) { out.setHex(instance.color).multiplyScalar(0.85 + noise(x / 3, z / 3) * 0.3); if ((Math.floor(x / 4) + Math.floor(z / 4)) & 1) out.multiplyScalar(0.9); return 0; }
  const n = fbm(x / 18, z / 18);
  if (inCelestial(x, z)) {
    const r = REGIONS.celestial;
    out.setHex(r.ground).lerp(c2.setHex(r.ground2), smooth(0.45, 0.62, n));
    if (CELESTIAL_BRIDGES.some(([ax, az, bx, bz]) => segDist(x, z, ax, az, bx, bz)[0] < 4)) out.setHex(0xf0e4b8);
    if (slope > 1.4 || h < 40) out.setHex(0x9a90a8);
    return 0;
  }
  computeWeights(x, z);
  acc.setRGB(0, 0, 0);
  let wf = 0;
  for (let i = 0; i < BLEND.length; i++) {
    const w = weights[i]; if (!w) continue;
    const r = REGIONS[BLEND[i]];
    c1.setHex(r.ground).lerp(c2.setHex(r.ground2), smooth(0.35, 0.65, n));
    acc.r += c1.r * w; acc.g += c1.g * w; acc.b += c1.b * w;
    if (r.id === "frostveil") wf = w;
  }
  out.copy(acc);
  if (slope > 0.9) out.lerp(c2.setHex(wf > 0.5 ? 0x8898b0 : 0x6e665c), smooth(0.9, 1.6, slope));
  if (h < 1 && slope < 1) out.lerp(c2.setHex(wf > 0.5 ? 0xbfe8f8 : 0xbfa878), smooth(1, 0.2, h));
  if (h > 24 && wf > 0.4) out.lerp(c2.setHex(0xffffff), 0.6);
  const rd = roadDist(x, z);
  if (rd < 4.5) out.lerp(c2.setHex(0x9a7a52), 0.8 * (1 - smooth(2.5, 4.5, rd)));
  out.multiplyScalar(0.92 + noise(x / 3.1, z / 3.1) * 0.16);
  if (lavaAt(x, z)) { out.setHex(0xff5a10).lerp(c2.setHex(0xffc030), noise(x / 5, z / 5)); return 1; }
  return 0;
}
