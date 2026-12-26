import { BRIDGES, CONNECTIONS, ISLANDS, REGIONS, REGION_IDS, RS, TOWNS, passPoint } from '../data/world';
import { BOSSES } from '../data/bosses';
import type { RegionId } from '../types';
import { CLIMBS } from '../data/climbs';

export const ARENA_ORIGIN = 4000; // instanced arenas (modes, dungeons) live far away on flat ground

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };

export function hash(x: number, z: number) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function noise(x: number, z: number) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = smooth(x - ix), fz = smooth(z - iz);
  return lerp(lerp(hash(ix, iz), hash(ix + 1, iz), fx), lerp(hash(ix, iz + 1), hash(ix + 1, iz + 1), fx), fz);
}
const fbm = (x: number, z: number) => (noise(x * 0.025, z * 0.025) - 0.5) * 1.5 + (noise(x * 0.07, z * 0.07) - 0.5) * 0.5 + (noise(x * 0.19, z * 0.19) - 0.5) * 0.14;

const cellMap = new Map<string, RegionId>();
REGION_IDS.forEach((id) => cellMap.set(`${REGIONS[id].cx / RS},${REGIONS[id].cz / RS}`, id));
export const cellRegion = (x: number, z: number): RegionId | null => cellMap.get(`${Math.round(x / RS)},${Math.round(z / RS)}`) ?? null;

function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return { d: Math.hypot(px - ax - dx * t, pz - az - dz * t), t };
}

export const ROADS: [number, number, number, number][] = [];
CONNECTIONS.forEach((c) => {
  const [px, pz] = passPoint(c.a, c.b);
  for (const r of [c.a, c.b]) {
    if (r === 'celestial') continue; // bridges instead of roads
    ROADS.push([TOWNS[r].x, TOWNS[r].z, px, pz]);
  }
});

export const RIVERS: { pts: [number, number][]; width: number; kind: 'water' | 'lava'; level: number }[] = [
  { kind: 'water', width: 6, level: 1.1, pts: [[-148, -55], [-80, -45], [-40, -32], [-32, 20], [-18, 75], [20, 105], [30, 148]] },
  { kind: 'lava', width: 6, level: 3.6, pts: [[196, -125], [240, -60], [252, 20], [268, 80], [232, 135]] },
  { kind: 'lava', width: 7, level: 3.6, pts: [[448, -140], [424, -40], [428, 40], [448, 110]] },
];
export const LAKE = { x: 40, z: -350, r: 30 };

const FLATS: { x: number; z: number; r: number; h: number }[] = [];
for (const id of REGION_IDS) {
  if (id === 'celestial') continue;
  FLATS.push({ x: TOWNS[id].x, z: TOWNS[id].z, r: 28, h: REGIONS[id].base });
}
for (const b of Object.values(BOSSES)) {
  if (b.region === 'celestial') continue;
  FLATS.push({ x: b.arena[0], z: b.arena[1], r: 27, h: b.id === 'leviathan' ? -0.7 : REGIONS[b.region].base });
}

function blendAxis(v: number, wide: boolean): [number, number][] {
  const n = Math.round(v / RS);
  const off = v - n * RS;
  const half = wide ? 60 : 36;
  const edge = RS / 2 - half;
  if (off > edge) { const t = smooth((off - edge) / (half * 2)); return [[n, 1 - t], [n + 1, t]]; }
  if (off < -edge) { const t = smooth((-off - edge) / (half * 2)); return [[n, 1 - t], [n - 1, t]]; }
  return [[n, 1]];
}

/** Terrain (without platforms). Continuous across region borders except at sky cliffs. */
export function terrainHeight(x: number, z: number): number {
  if (x > ARENA_ORIGIN / 2) return 0;
  const here = cellRegion(x, z);
  const n = fbm(x, z);
  if (here === 'celestial') return REGIONS.celestial.base + n * 3;
  const nearAbyss = x > 60 && z > 60;
  let h = 0, road = 0;
  for (const [i, wi] of blendAxis(x, nearAbyss)) {
    for (const [j, wj] of blendAxis(z, nearAbyss)) {
      const w = wi * wj;
      let id = cellMap.get(`${i},${j}`);
      if (id === 'celestial') id = here ?? 'verdant';
      let base = 14, rough = 10;
      if (id) { base = REGIONS[id].base; rough = REGIONS[id].rough; }
      else if (i === -1) { base = -9; rough = 1; }
      h += w * (base + rough * n);
      road += w * base;
    }
  }

  // Tidemark sea and islets
  if (x < -340 && z > -160 && z < 160) {
    const sea = smooth((-345 - x) / 35);
    h = lerp(h, -9 + n * 3, sea);
    for (const [ix, iz, r, top] of [[-420, -60, 14, 1.6], [-396, -42, 11, 1.2], [-430, 85, 16, 2.4]] as const) {
      const d = Math.hypot(x - ix, z - iz);
      if (d < r + 8) h = lerp(h, top, smooth((r + 8 - d) / 10));
    }
  }

  for (const f of FLATS) {
    const d = Math.abs(x - f.x) < 45 && Math.abs(z - f.z) < 45 ? Math.hypot(x - f.x, z - f.z) : 99;
    if (d < f.r + 14) h = lerp(h, f.h, smooth((f.r + 14 - d) / 14));
  }

  for (const rv of RIVERS) {
    let d = 1e9;
    for (let i = 0; i < rv.pts.length - 1; i++) {
      const a = rv.pts[i], b = rv.pts[i + 1];
      d = Math.min(d, segDist(x, z, a[0], a[1], b[0], b[1]).d);
    }
    if (d < rv.width + 4) h = lerp(h, rv.level - 2.2, smooth((rv.width + 4 - d) / 6));
  }

  if (here === 'frost') {
    const d = Math.hypot(x - LAKE.x, z - LAKE.z);
    if (d < LAKE.r + 10) h = lerp(h, REGIONS.frost.base - 0.4, smooth((LAKE.r + 10 - d) / 10));
  }

  // Border mountain ridges with passes at geographic connections
  let ridge = 0;
  const ex = Math.round((x - RS / 2) / RS) * RS + RS / 2;
  const ez = Math.round((z - RS / 2) / RS) * RS + RS / 2;
  const ridgeAt = (dist: number, ax: number, az: number, bx: number, bz: number, along: number) => {
    if (dist > 20) return;
    const a = cellRegion(ax, az), b = cellRegion(bx, bz);
    if (!a && !b) return;
    if (a === 'celestial' || b === 'celestial') return;
    const open = a && b && CONNECTIONS.some((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a));
    const center = Math.round(along / RS) * RS;
    const gap = open ? smooth((Math.abs(along - center) - 9) / 12) : 1;
    ridge = Math.max(ridge, smooth(1 - dist / 20) * gap * (20 + noise(x * 0.08, z * 0.08) * 9));
  };
  ridgeAt(Math.abs(x - ex), ex - 1, z, ex + 1, z, z);
  // Verdant / Shadowfall border is a chasm crossed by Mourner's Bridge
  if (Math.abs(x) < 62 && Math.abs(z - 150) < 20) h = lerp(h, -16, smooth((18 - Math.abs(z - 150)) / 7) * smooth((62 - Math.abs(x)) / 14));
  else ridgeAt(Math.abs(z - ez), x, ez - 1, x, ez + 1, x);
  h += ridge;

  // Roads cut smooth paths
  if (!(Math.abs(x) < 8 && Math.abs(z - 150) < 22)) {
    let rd = 1e9;
    for (const [ax, az, bx, bz] of ROADS) rd = Math.min(rd, segDist(x, z, ax, az, bx, bz).d);
    if (rd < 11) h = lerp(h, road, smooth((11 - rd) / 7));
  }
  return h;
}

export const roadDistance = (x: number, z: number) => {
  let rd = 1e9;
  for (const [ax, az, bx, bz] of ROADS) rd = Math.min(rd, segDist(x, z, ax, az, bx, bz).d);
  return rd;
};

export const DECKS: { a: [number, number, number]; b: [number, number, number]; w: number; stone?: boolean }[] = [
  // bridge data is authored as [x, z, height]
  ...BRIDGES.map((b) => ({ a: [b.a[0], b.a[2], b.a[1]] as [number, number, number], b: [b.b[0], b.b[2], b.b[1]] as [number, number, number], w: b.w, stone: true })),
  { a: [0, 2, 127], b: [0, 1, 173], w: 4.2, stone: true }, // Mourner's Bridge
  { a: [-344, 1.4, 4], b: [-374, 0.8, 4], w: 3 }, // Saltmere pier
];

/** Highest walkable surface not above `y + step`. */
export function groundHeight(x: number, z: number, y = 1e9, step = 0.8): number {
  let h = terrainHeight(x, z);
  if (x > ARENA_ORIGIN / 2) return 0;
  for (const i of ISLANDS) {
    if (i.y > h && i.y <= y + step && (x - i.x) ** 2 + (z - i.z) ** 2 < i.r * i.r) h = i.y;
  }
  for (const c of CLIMBS) {
    if (c.top > h && c.top <= y + step && (x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r) h = c.top;
  }
  for (const d of DECKS) {
    const s = segDist(x, z, d.a[0], d.a[2], d.b[0], d.b[2]);
    if (s.d < d.w) {
      const top = lerp(d.a[1], d.b[1], s.t);
      if (top > h && top <= y + step) h = top;
    }
  }
  return h;
}

export type Liquid = { level: number; kind: 'water' | 'lava' } | null;
export function liquidAt(x: number, z: number): Liquid {
  if (x > ARENA_ORIGIN / 2) return null;
  const r = cellRegion(x, z);
  if (r === 'tidemark' || (!r && x < -150)) return { level: 0, kind: 'water' };
  if (r === 'verdant' || r === 'ashen') {
    for (const rv of RIVERS) {
      if ((rv.kind === 'water') !== (r === 'verdant')) continue;
      for (let i = 0; i < rv.pts.length - 1; i++) {
        const a = rv.pts[i], b = rv.pts[i + 1];
        if (segDist(x, z, a[0], a[1], b[0], b[1]).d < rv.width + 4) return { level: rv.level, kind: rv.kind };
      }
    }
  }
  return null;
}

export const onIce = (x: number, z: number) => Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r;
export const inWorld = (x: number, z: number) => x > ARENA_ORIGIN / 2 || cellRegion(x, z) !== null;
