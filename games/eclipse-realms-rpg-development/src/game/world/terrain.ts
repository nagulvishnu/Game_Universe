import { POIS, REGIONS, REGION_IDS, ROADS, WORLD_RADIUS, type RegionId } from "../data/world";

const hash = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x: number, y: number, oct = 4) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    s += a * noise(x * f, y * f);
    a *= 0.5;
    f *= 2.03;
  }
  return s;
}
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const ARENA = { x: 3200, z: 0, y: 10, r: 36 };
export const DUNGEON = { x: -3200, z: 0, y: 10 };
export const isInstance = (x: number) => x > 2500 || x < -2500;

const W = new Float64Array(7);
/** Returns the dominant region and fills W with blend weights. */
export function regionWeights(x: number, z: number): { weights: Float64Array; dom: number; gap: number } {
  // warp borders so regions don't look like perfect polygons
  const wx = x + (noise(x * 0.008 + 11, z * 0.008) - 0.5) * 120;
  const wz = z + (noise(x * 0.008, z * 0.008 + 37) - 0.5) * 120;
  let d1 = Infinity, d2 = Infinity, dom = 0;
  for (let i = 0; i < 7; i++) {
    const r = REGIONS[REGION_IDS[i]];
    const d = Math.hypot(wx - r.x, wz - r.z);
    W[i] = d;
    if (d < d1) {
      d2 = d1;
      d1 = d;
      dom = i;
    } else if (d < d2) d2 = d;
  }
  let sum = 0;
  for (let i = 0; i < 7; i++) {
    const t = Math.max(0, 1 - (W[i] - d1) / 90);
    W[i] = t * t;
    sum += W[i];
  }
  for (let i = 0; i < 7; i++) W[i] /= sum;
  return { weights: W, dom, gap: d2 - d1 };
}
export const regionAt = (x: number, z: number): RegionId => REGION_IDS[regionWeights(x, z).dom];

function regionHeight(id: RegionId, x: number, z: number): number {
  switch (id) {
    case "verdant":
      return 4 + fbm(x * 0.014, z * 0.014) * 11;
    case "tidemark": {
      const coast = smooth(590, 660, z + (noise(x * 0.02, 3) - 0.5) * 50);
      const island = smooth(0.62, 0.8, fbm(x * 0.022 + 9, z * 0.022)) * 12;
      return lerp(2 + fbm(x * 0.02, z * 0.02) * 6, -9 + island, coast);
    }
    case "ashen": {
      const ridge = 1 - Math.abs(fbm(x * 0.011 + 50, z * 0.011) * 2 - 1);
      const valley = smooth(0.42, 0.3, fbm(x * 0.012, z * 0.012 + 70));
      return lerp(13 + ridge * ridge * 20, 9.5, valley);
    }
    case "shadow":
      return 2.5 + fbm(x * 0.018 + 7, z * 0.018) * 9;
    case "celestial":
      return 33 + smooth(0.45, 0.55, fbm(x * 0.012, z * 0.012 + 13)) * 6 + fbm(x * 0.05, z * 0.05) * 2;
    case "frost": {
      const ridge = 1 - Math.abs(fbm(x * 0.01 + 90, z * 0.01) * 2 - 1);
      return 17 + ridge * ridge * 22;
    }
    case "abyss": {
      const river = smooth(0.035, 0.0, Math.abs(fbm(x * 0.012 + 200, z * 0.012) - 0.47));
      return 2.5 + fbm(x * 0.03, z * 0.03) * 4 - river * 6;
    }
  }
}

function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz), 0, 1);
  return { d: Math.hypot(px - ax - dx * t, pz - az - dz * t), t };
}

export function roadInfo(x: number, z: number) {
  const wx = x + (noise(x * 0.02 + 5, z * 0.02) - 0.5) * 22;
  const wz = z + (noise(x * 0.02, z * 0.02 + 8) - 0.5) * 22;
  let best = Infinity, h = 0;
  for (const [a, b] of ROADS) {
    const A = REGIONS[a], B = REGIONS[b];
    const s = segDist(wx, wz, A.x, A.z, B.x, B.z);
    if (s.d < best) {
      best = s.d;
      h = lerp(A.base, B.base, smooth(0.12, 0.88, s.t));
    }
  }
  return { d: best, h };
}

interface Flat { x: number; z: number; r: number; h: number; fade: number }
const flats: Flat[] = [];
for (const p of POIS) {
  const base = REGIONS[p.region].base;
  if (p.kind === "village") flats.push({ x: p.x, z: p.z, r: 30, h: p.region === "tidemark" ? 3 : base, fade: 30 });
  else if (p.kind === "lair") {
    let h = base;
    if (p.data === "leviathan") h = -0.45;
    else if (p.data === "admiral") h = 0.5;
    else if (p.region === "ashen") h = 14;
    flats.push({ x: p.x, z: p.z, r: 28, h, fade: 26 });
  } else if (["dungeon", "temple", "ruin", "seal", "shipwreck", "portal", "cave"].includes(p.kind)) {
    flats.push({ x: p.x, z: p.z, r: 10, h: p.region === "tidemark" ? (p.kind === "shipwreck" ? 0.3 : p.id === "ruin_drowned" ? -4 : 3) : p.region === "ashen" ? 14 : base, fade: 18 });
  }
}

export interface Pool { ax: number; az: number; bx: number; bz: number; r: number; level: number }
export const POOLS: Pool[] = [
  { ax: 60, az: 4, bx: 62, bz: 6, r: 14, level: 5.8 },
  { ax: 88, az: -150, bx: 66, bz: -70, r: 7, level: 5.8 },
  { ax: 66, az: -70, bx: 60, bz: 4, r: 7, level: 5.8 },
  { ax: 60, az: 4, bx: 44, bz: 120, r: 7, level: 5.8 },
];

export function height(x: number, z: number): number {
  if (x > 2500) {
    const d = Math.hypot(x - ARENA.x, z - ARENA.z);
    return ARENA.y + smooth(ARENA.r, ARENA.r + 8, d) * 12;
  }
  if (x < -2500) return DUNGEON.y;
  const { weights, gap } = regionWeights(x, z);
  let h = 0;
  let gapH = 0;
  for (let i = 0; i < 7; i++) if (weights[i] > 0.001) h += regionHeight(REGION_IDS[i], x, z) * weights[i];
  // mountain borders between realms
  gapH = smooth(75, 0, gap) * (10 + fbm(x * 0.03, z * 0.03) * 22);
  const coastFade = smooth(560, 470, z);
  h += gapH * coastFade;
  const road = roadInfo(x, z);
  const rm = smooth(30, 9, road.d);
  if (z < 600) h = lerp(h, road.h, rm);
  for (const p of POOLS) {
    const s = segDist(x, z, p.ax, p.az, p.bx, p.bz);
    if (s.d < p.r + 6) h = lerp(h, p.level - 2.6, smooth(p.r + 6, p.r - 3, s.d) * (1 - rm * 0.75));
  }
  for (const f of flats) {
    const dx = x - f.x, dz = z - f.z;
    if (Math.abs(dx) > f.r + f.fade || Math.abs(dz) > f.r + f.fade) continue;
    const t = smooth(f.r + f.fade, f.r, Math.hypot(dx, dz));
    if (t > 0) h = lerp(h, f.h, t);
  }
  // world rim: mountains everywhere except the southern ocean
  const rr = Math.hypot(x, z);
  if (rr > WORLD_RADIUS - 60) {
    const rim = smooth(WORLD_RADIUS - 60, WORLD_RADIUS + 40, rr);
    const south = smooth(380, 560, z) * smooth(420, 220, Math.abs(x + 40));
    h = lerp(h, lerp(60 + fbm(x * 0.02, z * 0.02) * 40, -12, south), rim);
  }
  return h;
}

/** Water surface height at a point, or -Infinity where there is no water. */
export function waterLevel(x: number, z: number): number {
  if (isInstance(x)) return -Infinity;
  for (const p of POOLS) if (segDist(x, z, p.ax, p.az, p.bx, p.bz).d < p.r + 4) return p.level;
  const r = regionAt(x, z);
  if (r === "ashen") return -Infinity;
  if (r === "abyss") return 1.2;
  return 0;
}
export function lavaLevel(x: number, z: number): number {
  if (isInstance(x)) return -Infinity;
  return regionAt(x, z) === "ashen" ? 10.4 : -Infinity;
}

export function slope(x: number, z: number) {
  const e = 1.2;
  return Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e);
}

// Fishing docks must stand on the bank: walk each spot out of the water and remember which way the water lies.
for (const p of POIS) {
  if (p.kind !== "fishing") continue;
  const wl = waterLevel(p.x, p.z);
  if (height(p.x, p.z) > wl + 0.15) continue;
  search: for (let r = 2; r <= 90; r += 1) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
      if (height(x, z) > wl + 0.15) {
        p.data = String(a + Math.PI);
        p.x = x;
        p.z = z;
        break search;
      }
    }
  }
}
