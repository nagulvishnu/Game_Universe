import { CAMPS, VILLAGES, ARENAS, HIDDEN, domePos, SANCT_DOMES, DOME_R, REGION_BY_ID } from '../data/world.ts';

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Bld { id: string; x: number; z: number; hw: number; hd: number; h: number; kind: 'house' | 'care' | 'shop' | 'tower' | 'bldg' | 'lab' | 'citadel' | 'hut' | 'lighthouse'; color: string; roof: string; village?: string }
export interface Prop { x: number; z: number; r: number; h: number; kind: 'tent' | 'cage' | 'pillar' | 'crate' | 'banner' | 'pylon' | 'arch' | 'lampost' | 'stone' | 'root'; color?: string; id?: string }

export const CITY_C = REGION_BY_ID.metropolis.c;
export const CITY_GRID = 38;
export const PLAZA = { x: CITY_C[0], z: CITY_C[1] + CITY_GRID };
export const FACILITY = { x: CITY_C[0] + CITY_GRID * 2, z: CITY_C[1] + CITY_GRID * 2.6 };
export const CITADEL = { x: CITY_C[0] - CITY_GRID * 2, z: CITY_C[1] - CITY_GRID * 2 };

export const BUILDINGS: Bld[] = [];
export const PROPS: Prop[] = [];
const WALL = ['#f0d8b0', '#e8c8a0', '#d8e8d0', '#f0e0e8', '#c8d8f0', '#f8e8c0'];
const ROOF = ['#c85a3a', '#4a78b8', '#5a9a5a', '#8a5a9a', '#d89a3a'];

(function build() {
  const rng = mulberry32(777);
  // villages
  for (const v of VILLAGES) {
    if (v.kind === 'city') continue;
    for (let i = 0; i < v.houses; i++) {
      const a = (i / v.houses) * Math.PI * 2 + rng() * 0.4;
      const d = v.r * (0.45 + rng() * 0.25);
      const kind: Bld['kind'] = i === 0 && v.kind !== 'nest' ? 'care' : i === 1 && v.kind === 'port' ? 'shop' : 'house';
      BUILDINGS.push({
        id: `${v.id}_${i}`, x: v.x + Math.cos(a) * d, z: v.z + Math.sin(a) * d, hw: 3.4, hd: 3.4, h: 4.6, kind,
        color: kind === 'care' ? '#fff0f0' : kind === 'shop' ? '#e0f0ff' : WALL[Math.floor(rng() * WALL.length)],
        roof: kind === 'care' ? '#e8405a' : kind === 'shop' ? '#3a78e8' : ROOF[Math.floor(rng() * ROOF.length)], village: v.id,
      });
    }
    if (v.kind === 'port') BUILDINGS.push({ id: 'lighthouse', x: v.x + 30, z: v.z + 28, hw: 2.4, hd: 2.4, h: 20, kind: 'lighthouse', color: '#f4f4f4', roof: '#d84a3a', village: v.id });
    // lamp posts + well
    PROPS.push({ x: v.x, z: v.z, r: 1.2, h: 1.2, kind: 'stone', color: '#9a9aa8' });
  }
  // city grid
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    const x = CITY_C[0] + i * CITY_GRID, z = CITY_C[1] + j * CITY_GRID;
    if (i === 0 && j === 1) continue; // plaza
    if (i === 2 && j === 2) continue; // facility
    let kind: Bld['kind'] = 'bldg';
    let h = 12 + rng() * 30;
    let hw = 9 + rng() * 3, hd = 9 + rng() * 3;
    if (i === -1 && j === 0) { kind = 'care'; h = 9; hw = 10; hd = 10; }
    else if (i === 1 && j === 0) { kind = 'shop'; h = 9; hw = 10; hd = 10; }
    else if (i === 0 && j === -1) { kind = 'lab'; h = 16; hw = 12; hd = 12; }
    else if (i === -2 && j === -2) { kind = 'citadel'; h = 55; hw = 12; hd = 12; }
    else if (i === 0 && j === 0) { // park: trees only
      PROPS.push({ x, z, r: 3, h: 1.2, kind: 'stone', color: '#7a8a9a' });
      continue;
    }
    BUILDINGS.push({ id: `b_${i}_${j}`, x, z, hw, hd, h, kind, color: kind === 'citadel' ? '#2a2a38' : WALL[(i + j + 8) % WALL.length], roof: kind === 'care' ? '#e8405a' : kind === 'shop' ? '#3a78e8' : kind === 'lab' ? '#e0e8f0' : '#707888', village: 'metro' });
  }
  // camps
  for (const c of CAMPS) {
    const tents = 2 + c.tier;
    for (let i = 0; i < tents; i++) {
      const a = (i / tents) * Math.PI * 2 + 0.6;
      PROPS.push({ x: c.x + Math.cos(a) * 10, z: c.z + Math.sin(a) * 10, r: 2.4, h: 3, kind: 'tent', color: c.boss ? '#3a2a4a' : '#4a4a58' });
    }
    PROPS.push({ x: c.x + 6, z: c.z - 6, r: 1, h: 1.6, kind: 'crate' }, { x: c.x - 5, z: c.z + 7, r: 1, h: 1.6, kind: 'crate' });
    PROPS.push({ x: c.x, z: c.z - 13, r: 0.4, h: 7, kind: 'banner' });
    if (c.captive) PROPS.push({ x: c.x, z: c.z, r: 1.7, h: 2.6, kind: 'cage', id: c.id });
    if (c.boss && c.id !== 'c_silva') BUILDINGS.push({ id: `${c.id}_tower`, x: c.x + 15, z: c.z + 12, hw: 2.5, hd: 2.5, h: 11, kind: 'tower', color: '#3a3a4a', roof: '#6a2a4a' });
  }
  BUILDINGS.push({ id: 'facility', x: FACILITY.x, z: FACILITY.z + 24, hw: 14, hd: 11, h: 14, kind: 'lab', color: '#3a3a4a', roof: '#6a2a4a', village: 'metro' });
  // ruins
  const ruin = (cx: number, cz: number, n: number, r: number, h: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      PROPS.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, r: 0.9, h: h * (0.5 + rng() * 0.6), kind: 'pillar', color: '#a8a898' });
    }
  };
  for (const h of HIDDEN) if (h.kind === 'ruin' && !h.y) ruin(h.x, h.z, 8, 10, 7);
  ruin(-130, -100, 6, 20, 6);
  for (const a of ARENAS) {
    if (a.y) continue;
    const n = 10;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      PROPS.push({ x: a.x + Math.cos(ang) * (a.r + 3), z: a.z + Math.sin(ang) * (a.r + 3), r: 1.1, h: 5 + rng() * 3, kind: 'stone', color: a.mech === 'lava' ? '#3a2a2a' : a.mech === 'storm' ? '#7a7a98' : '#8a9a88' });
    }
  }
  // gate
  PROPS.push({ x: -3.2, z: 20, r: 0.9, h: 7, kind: 'pillar', color: '#b8b8c8' }, { x: 3.2, z: 20, r: 0.9, h: 7, kind: 'pillar', color: '#b8b8c8' });
  // sanctuary hub + domes: only small pillars for gates (shell is intangible glass)
  for (let i = 0; i < SANCT_DOMES.length; i++) {
    const [dx, dz] = domePos(i);
    PROPS.push({ x: dx, z: dz, r: 0.8, h: 2, kind: 'stone', color: SANCT_DOMES[i].color });
    void DOME_R;
  }
})();

/** Updraft columns in the Skylands: [x, z, r, top] */
export const UPDRAFTS: [number, number, number, number][] = [
  [-20, -420, 13, 160], [60, -470, 12, 170], [-100, -470, 12, 185], [-20, -520, 14, 250], [30, -600, 12, 210],
  [-220, -675, 13, 212], [160, -670, 13, 232], [-300, -430, 12, 187], [200, -400, 12, 175],
];

export function roadAt(x: number, z: number): boolean {
  const dx = x - CITY_C[0], dz = z - CITY_C[1];
  if (Math.abs(dx) > CITY_GRID * 2.9 || Math.abs(dz) > CITY_GRID * 2.9) return false;
  const u = ((dx % CITY_GRID) + CITY_GRID) % CITY_GRID, v = ((dz % CITY_GRID) + CITY_GRID) % CITY_GRID;
  return Math.abs(u - CITY_GRID / 2) < 4.6 || Math.abs(v - CITY_GRID / 2) < 4.6;
}
