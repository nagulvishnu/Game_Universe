import * as THREE from 'three';
import { Geo, sharedGlow, toonMat } from '../models/toon';
import { ISLANDS, OBJECTS, TOWNS, CONNECTIONS, passPoint, REGIONS, type ObjDef } from '../data/world';
import { BOSSES } from '../data/bosses';
import { CLIMBS } from '../data/climbs';
import { groundHeight, terrainHeight, cellRegion, DECKS, LAKE, hash } from './terrain';
import type { Physics, Obstacle } from './physics';
import type { RegionId } from '../types';

export interface Built { group: THREE.Group; obstacles: Obstacle[]; objects: Map<string, THREE.Group> }

interface Kit { g: Geo; glow: Geo; phys: Physics; obs: Obstacle[] }

function house(k: Kit, x: number, z: number, rot: number, wall: number, roof: number, w = 6, d = 5) {
  const y = terrainHeight(x, z);
  const m = new THREE.Matrix4().makeRotationY(rot);
  const at = (lx: number, ly: number, lz: number): [number, number, number] => {
    const v = new THREE.Vector3(lx, 0, lz).applyMatrix4(m);
    return [x + v.x, y + ly, z + v.z];
  };
  const r: [number, number, number] = [0, rot, 0];
  k.g.box(wall, w, 3.2, d, { p: at(0, 1.5, 0), r })
    .box(0x6b5342, w + 0.3, 0.3, d + 0.3, { p: at(0, 0.1, 0), r })
    .add(new THREE.CylinderGeometry(0.1, d * 0.72, 2.4, 4), roof, { p: at(0, 4.3, 0), r: [0, rot + Math.PI / 4, 0], s: [(w / d) * 1.05, 1, 1.05] })
    .box(0x4a3426, 1.2, 2.1, 0.15, { p: at(0, 1.05, d / 2 + 0.02), r })
    .box(0x6b5342, 0.25, 3.2, 0.25, { p: at(-w / 2, 1.5, d / 2), r }).box(0x6b5342, 0.25, 3.2, 0.25, { p: at(w / 2, 1.5, d / 2), r })
    .box(0x7a6a60, 0.6, 1.6, 0.6, { p: at(w * 0.28, 4.4, -0.6), r });
  for (const sx of [-1, 1]) k.glow.box(0xffd98a, 0.9, 0.8, 0.1, { p: at(sx * w * 0.3, 1.8, d / 2 + 0.04), r });
  k.obs.push(k.phys.box(x, y, z, w, 4, d, rot));
}

function column(k: Kit, x: number, z: number, h: number, color: number, broken = false) {
  const y = groundHeight(x, z);
  const hh = broken ? h * (0.3 + hash(x, z) * 0.5) : h;
  k.g.cyl(color, 0.55, 0.65, hh, { p: [x, y + hh / 2, z] }, 10).box(color, 1.6, 0.35, 1.6, { p: [x, y + 0.15, z] });
  if (!broken) k.g.box(color, 1.5, 0.4, 1.5, { p: [x, y + hh + 0.15, z] });
  k.obs.push(k.phys.cylinder(x, y, z, 0.65, hh));
}

function ruins(k: Kit, cx: number, cz: number, color: number, r = 9) {
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    if (i === 2) continue; // entrance
    column(k, cx + Math.cos(a) * r, cz + Math.sin(a) * r, 5, color, hash(i, cx) > 0.55);
  }
  const y = groundHeight(cx, cz);
  k.g.cyl(color, r * 0.75, r * 0.8, 0.12, { p: [cx, y + 0.03, cz] }, 24);
  k.glow.torus(0x7ff6ff, r * 0.45, 0.05, { p: [cx, y + 0.12, cz], r: [Math.PI / 2, 0, 0] });
}

function lamp(k: Kit, x: number, z: number, color = 0xffd58a) {
  const y = terrainHeight(x, z);
  k.g.cyl(0x3b3040, 0.08, 0.12, 2.6, { p: [x, y + 1.3, z] });
  k.glow.gem(color, 0.24, { p: [x, y + 2.8, z], s: [1, 1.4, 1] });
  k.obs.push(k.phys.cylinder(x, y, z, 0.18, 3));
}

const TOWN_STYLE: Record<RegionId, [number, number]> = {
  verdant: [0xeadcc0, 0xa84f3f], tidemark: [0xe9efe9, 0x2f7d99], ashen: [0x8a6b60, 0x3a2a2a], shadow: [0x77707f, 0x342a45],
  celestial: [0xf6efd9, 0x5c7fd6], frost: [0xb59a82, 0xdfeefa], abyss: [0x4a5478, 0x1f8f8a],
};

function town(k: Kit, id: RegionId) {
  const t = TOWNS[id];
  const [wall, roof] = TOWN_STYLE[id];
  const spots: [number, number, number][] = id === 'celestial'
    ? [[-20, -14, 0.7], [20, -14, -0.7], [-20, 16, 2.3]]
    : [[-19, -16, 0.6], [18, -18, -0.6], [-22, 14, 2.2], [20, 17, -2.2], [1, -23, 0]];
  spots.forEach(([dx, dz, r], i) => house(k, t.x + dx, t.z + dz, r, wall, roof, i === 4 ? 8 : 6, 5));
  const y = groundHeight(t.x, t.z, 40, 40);
  // market stalls, anvil, well
  for (const [dx, dz, c] of [[-13, 3, 0xd2694c], [13, 6, 0x4a7fbf]] as const) {
    for (const sx of [-1.3, 1.3]) for (const sz of [-0.9, 0.9]) k.g.cyl(0x6b4a30, 0.07, 0.07, 2.4, { p: [t.x + dx + sx, y + 1.2, t.z + dz + sz] });
    k.g.box(c, 3.2, 0.12, 2.4, { p: [t.x + dx, y + 2.45, t.z + dz], r: [0.12, 0, 0] }).box(0x8a6440, 2.8, 0.9, 0.7, { p: [t.x + dx, y + 0.45, t.z + dz + 0.9] });
    k.obs.push(k.phys.box(t.x + dx, y, t.z + dz + 0.9, 2.8, 1.2, 0.7));
  }
  k.g.box(0x35353f, 1, 0.35, 0.45, { p: [t.x + 12.6, y + 0.75, t.z + 8.5] }).box(0x35353f, 0.45, 0.6, 0.35, { p: [t.x + 12.6, y + 0.3, t.z + 8.5] });
  k.glow.box(0xff7a2a, 0.9, 0.5, 0.9, { p: [t.x + 14.6, y + 0.45, t.z + 8.5] });
  if (id !== 'celestial') {
    k.g.cyl(0x8a8580, 1.1, 1.2, 0.8, { p: [t.x - 4, y + 0.4, t.z - 16] }, 14).cyl(0x6b4a30, 0.07, 0.07, 2, { p: [t.x - 5, y + 1.6, t.z - 16] }).cyl(0x6b4a30, 0.07, 0.07, 2, { p: [t.x - 3, y + 1.6, t.z - 16] }).cone(roof, 1.5, 0.9, { p: [t.x - 4, y + 2.9, t.z - 16] }, 8);
    k.obs.push(k.phys.cylinder(t.x - 4, y, t.z - 16, 1.2, 2));
  }
  for (const [dx, dz] of [[-6, -2], [6, 3], [-6, 18], [9, -16]] as const) lamp(k, t.x + dx, t.z + dz);
}

function passArch(k: Kit, x: number, z: number, along: 'x' | 'z', color: number, tunnel: boolean) {
  const y = terrainHeight(x, z);
  const off = (s: number): [number, number] => (along === 'x' ? [x, z + s] : [x + s, z]);
  for (const s of [-8, 8]) {
    const [px, pz] = off(s);
    k.g.box(color, 2, 9, 2, { p: [px, y + 4, pz] }).cone(color, 1.5, 2, { p: [px, y + 9.5, pz] }, 4);
    k.glow.gem(0x7ff6ff, 0.45, { p: [px, y + 11, pz] });
    k.obs.push(k.phys.box(px, y, pz, 2, 8, 2));
  }
  if (tunnel) {
    k.g.box(color, along === 'x' ? 6 : 18, 2.4, along === 'x' ? 18 : 6, { p: [x, y + 9, z] });
    for (let i = 0; i < 7; i++) { const [px, pz] = off(-9 + i * 3); k.g.rock(0x3a3440, 1.8, { p: [px, y + 10.5, pz] }); }
  } else k.g.box(color, along === 'x' ? 0.8 : 17, 0.8, along === 'x' ? 17 : 0.8, { p: [x, y + 8, z] });
}

function deckMesh(k: Kit, d: (typeof DECKS)[number]) {
  const a = new THREE.Vector3(...d.a), b = new THREE.Vector3(...d.b);
  const dir = b.clone().sub(a);
  const len = dir.length(), yaw = Math.atan2(dir.x, dir.z), pitch = -Math.atan2(dir.y, Math.hypot(dir.x, dir.z));
  const n = Math.ceil(len / 2.2);
  const color = d.stone ? 0xbdb6a6 : 0x8a6440;
  for (let i = 0; i < n; i++) {
    const p = a.clone().lerp(b, (i + 0.5) / n);
    const q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitch)));
    const r: [number, number, number] = [q.x, q.y, q.z];
    k.g.box(i % 2 ? color : color - 0x0a0a0a, d.w * 2, 0.4, len / n - 0.08, { p: [p.x, p.y - 0.22, p.z], r });
    if (i % 3 === 0) for (const s of [-1, 1]) {
      const ox = Math.cos(yaw) * s * (d.w - 0.15), oz = -Math.sin(yaw) * s * (d.w - 0.15);
      k.g.box(color, 0.3, 1.2, 0.3, { p: [p.x + ox, p.y + 0.5, p.z + oz] });
      k.glow.gem(d.stone ? 0x9fd8ff : 0xffd58a, 0.17, { p: [p.x + ox, p.y + 1.3, p.z + oz] });
    }
  }
}

export function objectModel(o: ObjDef): { group: THREE.Group; radius: number } {
  const group = new THREE.Group();
  const g = new Geo(), gl = new Geo();
  let radius = 0;
  switch (o.kind) {
    case 'waystone':
      g.cyl(0x8d8a99, 1.2, 1.5, 0.4, { p: [0, 0.2, 0] }, 8).box(0x6f6c80, 0.7, 2.4, 0.7, { p: [0, 1.5, 0], r: [0, 0.78, 0] }).cone(0x6f6c80, 0.5, 0.8, { p: [0, 3.1, 0] }, 4);
      gl.gem(0x66f0ff, 0.35, { p: [0, 4.1, 0], s: [1, 1.6, 1] });
      radius = 0.7;
      break;
    case 'chest':
      g.box(0x8a5a2f, 1.2, 0.65, 0.8, { p: [0, 0.33, 0] }).add(new THREE.CylinderGeometry(0.4, 0.4, 1.2, 10, 1, false, 0, Math.PI), 0xa36b36, { p: [0, 0.66, 0], r: [0, 0, Math.PI / 2] })
        .box(0xd9a93f, 0.12, 0.75, 0.86, { p: [-0.4, 0.4, 0] }).box(0xd9a93f, 0.12, 0.75, 0.86, { p: [0.4, 0.4, 0] });
      gl.box(0xffe27a, 0.18, 0.22, 0.05, { p: [0, 0.55, 0.43] });
      radius = 0.6;
      break;
    case 'ore':
      g.rock(0x6f6a72, 0.75, { p: [0, 0.35, 0] }).rock(0x5d5862, 0.45, { p: [0.55, 0.2, 0.2] });
      for (let i = 0; i < 4; i++) gl.gem(o.loot?.[0][0] === 'voidglass' ? 0xc06bff : o.loot?.[0][0] === 'starmetal' ? 0x8fe8ff : 0xffb060, 0.17, { p: [Math.cos(i * 1.7) * 0.45, 0.55 + (i % 2) * 0.2, Math.sin(i * 1.7) * 0.45], s: [0.7, 1.5, 0.7] });
      radius = 0.7;
      break;
    case 'herb':
      for (let i = 0; i < 6; i++) g.cone(0x3fae5a, 0.1, 0.6, { p: [Math.cos(i) * 0.2, 0.3, Math.sin(i) * 0.2], r: [Math.sin(i) * 0.5, 0, -Math.cos(i) * 0.5] }, 4);
      gl.gem(0xaaffcc, 0.14, { p: [0, 0.7, 0] }).gem(0xff9ad5, 0.09, { p: [0.25, 0.55, 0.1] });
      break;
    case 'fishing':
      g.cyl(0x6b4a30, 0.1, 0.1, 1.2, { p: [0, 0.6, 0] });
      gl.torus(0x9fe8ff, 0.8, 0.05, { p: [1.2, 0.2, 0], r: [Math.PI / 2, 0, 0] }).gem(0x9fe8ff, 0.16, { p: [0, 1.4, 0] });
      break;
    case 'record':
      g.box(0x8d8a99, 1.4, 2.2, 0.35, { p: [0, 1.1, 0] }).box(0x6f6c80, 1.8, 0.3, 0.8, { p: [0, 0.15, 0] });
      for (let i = 0; i < 5; i++) gl.box(0xffe79a, 0.9 - (i % 2) * 0.25, 0.07, 0.03, { p: [0, 1.8 - i * 0.28, 0.19] });
      radius = 0.8;
      break;
    case 'rune':
      g.cyl(0x77738a, 0.55, 0.7, 1.3, { p: [0, 0.65, 0] }, 6);
      gl.gem(0x8894aa, 0.3, { p: [0, 1.75, 0] });
      radius = 0.65;
      break;
    case 'campfire':
      for (let i = 0; i < 5; i++) g.cyl(0x5a3a26, 0.09, 0.09, 1, { p: [0, 0.15, 0], r: [Math.PI / 2, i * 0.63, 0] });
      for (let i = 0; i < 8; i++) g.rock(0x77727a, 0.18, { p: [Math.cos(i * 0.785) * 0.75, 0.08, Math.sin(i * 0.785) * 0.75] });
      gl.cone(0xff8a2a, 0.3, 0.8, { p: [0, 0.6, 0] }, 7).cone(0xffe06a, 0.17, 0.5, { p: [0, 0.5, 0] }, 7);
      radius = 0.7;
      break;
    case 'board':
      g.box(0x6b4a30, 0.18, 2.4, 0.18, { p: [-1, 1.2, 0] }).box(0x6b4a30, 0.18, 2.4, 0.18, { p: [1, 1.2, 0] }).box(0x8a6440, 2.3, 1.3, 0.12, { p: [0, 1.6, 0] });
      for (let i = 0; i < 4; i++) g.box(0xf4ead0, 0.4, 0.5, 0.03, { p: [-0.75 + i * 0.5, 1.6 + (i % 2) * 0.15, 0.08], r: [0, 0, (i - 2) * 0.06] });
      radius = 0.6;
      break;
    case 'storage':
      g.box(0x5a6a8a, 1.6, 0.9, 1, { p: [0, 0.45, 0] }).box(0xd9a93f, 1.65, 0.12, 1.05, { p: [0, 0.9, 0] });
      radius = 0.8;
      break;
    case 'dungeon':
      g.box(0x5d5866, 1.1, 4.4, 1.2, { p: [-2, 2.2, 0] }).box(0x5d5866, 1.1, 4.4, 1.2, { p: [2, 2.2, 0] }).box(0x6d6878, 5.6, 0.9, 1.4, { p: [0, 4.7, 0] }).cone(0x6d6878, 1.1, 1.2, { p: [0, 5.7, 0] }, 4).box(0x44404d, 5.8, 0.25, 2.2, { p: [0, 0.1, 0] });
      gl.add(new THREE.CircleGeometry(1.45, 24), 0x7a3df0, { p: [0, 2.3, 0], s: [1, 1.45, 1] }).add(new THREE.CircleGeometry(1.45, 24), 0x7a3df0, { p: [0, 2.3, -0.02], r: [0, Math.PI, 0], s: [1, 1.45, 1] }).torus(0xc9a2ff, 1.45, 0.08, { p: [0, 2.3, 0.03], s: [1, 1.45, 1] });
      break;
    case 'brazier':
      g.cyl(0x55505c, 0.25, 0.4, 1.3, { p: [0, 0.65, 0] }).cyl(0x77707f, 0.75, 0.35, 0.5, { p: [0, 1.45, 0] }, 10);
      gl.cone(0xff9a2a, 0.45, 1.1, { p: [0, 2.2, 0] }, 8).cone(0xffe06a, 0.25, 0.7, { p: [0, 2.05, 0] }, 8).torus(0xffb04a, 6, 0.05, { p: [0, 0.15, 0], r: [Math.PI / 2, 0, 0] });
      radius = 0.6;
      break;
    case 'thorns':
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2;
        g.cone(i % 3 ? 0x5a3d2a : 0x6d2f4a, 0.3, 2.1 + hash(i, 1), { p: [Math.cos(a) * 2.6, 1, Math.sin(a) * 2.6], r: [hash(i, 2) - 0.5, 0, hash(i, 3) - 0.5] }, 4).torus(0x4a3322, 0.55, 0.09, { p: [Math.cos(a) * 2.6, 0.7 + hash(i, 4), Math.sin(a) * 2.6], r: [hash(i, 5) * 3, a, 0] });
      }
      radius = 2.9;
      break;
    case 'relic':
      g.cyl(0x77738a, 0.9, 1.1, 0.35, { p: [0, 0.17, 0] }, 8);
      gl.gem(o.id === 'gate' ? 0xff3d81 : o.id === 'seal1' ? 0x7cff8a : 0x7ff6ff, 0.45, { p: [0, 1.3, 0], s: [1, 1.7, 1] }).torus(0xffffff, 0.8, 0.025, { p: [0, 1.3, 0], r: [1.3, 0, 0] });
      break;
  }
  if (!g.empty) group.add(g.mesh(toonMat()));
  if (!gl.empty) group.add(gl.mesh(sharedGlow, false));
  return { group, radius };
}

/** Builds everything hand-placed for one region. Disposed again when the player is far away. */
export function buildRegion(id: RegionId, phys: Physics, opened: Set<string>): Built {
  const k: Kit = { g: new Geo(), glow: new Geo(), phys, obs: [] };
  const group = new THREE.Group();
  const objects = new Map<string, THREE.Group>();
  const R = REGIONS[id];
  town(k, id);

  for (const b of Object.values(BOSSES)) {
    if (b.region !== id) continue;
    const [ax, az] = b.arena;
    const y = groundHeight(ax, az, 60, 60);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.26;
      const x = ax + Math.cos(a) * 27, z = az + Math.sin(a) * 27;
      if (id === 'tidemark' || id === 'celestial') { k.g.cone(R.rock, 0.9, 3, { p: [x, groundHeight(x, z, 60, 60) + 1, z] }, 5); continue; }
      k.g.cone(R.rock, 1.1, 4 + hash(i, ax) * 3, { p: [x, y + 2, z] }, 5);
      k.glow.gem(b.accent, 0.22, { p: [x, y + 5, z] });
    }
    k.glow.torus(b.accent, 24, 0.08, { p: [ax, Math.max(y, id === 'tidemark' ? 0.05 : -99) + 0.1, az], r: [Math.PI / 2, 0, 0] });
  }

  for (const c of CONNECTIONS) {
    if (c.a !== id || c.kind === 'skybridge' || c.kind === 'bridge') continue;
    const [px, pz] = passPoint(c.a, c.b);
    passArch(k, px, pz, REGIONS[c.a].cx !== REGIONS[c.b].cx ? 'x' : 'z', R.rock, c.kind === 'tunnel');
  }

  if (id === 'verdant') {
    ruins(k, -78, -72, 0xa9a592, 14);
    ruins(k, -90, -90, 0x9a9a88, 7);
    deckMesh(k, DECKS.find((d) => d.a[2] === 127)!);
    // forest village outskirts and waterfall cliff
    house(k, 40, 30, -1.2, 0xd9c9a6, 0x5d7a3a, 5, 4);
    k.g.rock(R.rock, 8, { p: [-142, 6, -66], s: [1, 1.6, 1.2] });
    k.glow.box(0x8fd8ff, 0.3, 14, 5, { p: [-136, 7, -55], r: [0, 0, 0.12] });
    // cave mouth
    for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI; k.g.rock(R.rock, 2.2, { p: [96 + Math.cos(a) * 5, terrainHeight(96, 58) + Math.sin(a) * 4.5, 58] }); }
    k.glow.gem(0x7ff6ff, 0.6, { p: [96, terrainHeight(96, 57) + 1, 57] });
  }
  if (id === 'tidemark') {
    deckMesh(k, DECKS.find((d) => d.a[0] === -344)!);
    for (const [x, z, r] of [[-422, -68, 0.6], [-388, 58, -0.9], [-432, 92, 2]] as const) {
      const y = Math.max(groundHeight(x, z), -2.5);
      k.g.add(new THREE.CylinderGeometry(3, 2, 12, 8, 1, true, 0, Math.PI), 0x6b4a30, { p: [x, y + 1, z], r: [Math.PI / 2, 0.2, r] }).cyl(0x5a3a26, 0.2, 0.28, 9, { p: [x, y + 5, z], r: [0.25, 0, 0.3] }).box(0xd9d2c0, 4, 2.6, 0.1, { p: [x - 0.6, y + 6, z + 1], r: [0.25, 0, 0.3] });
      k.obs.push(phys.cylinder(x, y, z, 2, 6));
    }
    for (let i = 0; i < 14; i++) { const x = -408 + Math.cos(i) * (6 + (i % 4) * 4), z = 20 + Math.sin(i) * (6 + (i % 4) * 4); k.g.cyl(0x6f9a95, 0.6, 0.8, 3 + (i % 3) * 2, { p: [x, -7.5, z], r: [hash(i, 1) * 0.4, 0, hash(i, 2) * 0.4] }); k.glow.gem(0x49ffd8, 0.25, { p: [x, -5 + (i % 3), z] }); }
    const ly = terrainHeight(-300, -70);
    k.g.cyl(0xf4f0e6, 1.8, 2.8, 14, { p: [-300, ly + 7, -70] }, 12).cyl(0xc0483b, 2.1, 2.2, 2, { p: [-300, ly + 10, -70] }, 12).cone(0xc0483b, 2.6, 2.4, { p: [-300, ly + 17.4, -70] }, 12);
    k.glow.cyl(0xfff0a0, 1.5, 1.5, 2, { p: [-300, ly + 15.2, -70] }, 12);
    k.obs.push(phys.cylinder(-300, ly, -70, 2.8, 12));
  }
  if (id === 'ashen') {
    for (const [x, z, s] of [[412, 120, 1.4], [190, -96, 0.9], [420, -138, 1.1]] as const) {
      const y = terrainHeight(x, z);
      k.g.cyl(0x2e2729, 4 * s, 18 * s, 30 * s, { p: [x, y + 10 * s, z] }, 12);
      k.glow.cyl(0xff6a1a, 3.8 * s, 3.8 * s, 0.5, { p: [x, y + 25 * s, z] }, 12);
    }
    for (const [x, z] of [[350, 46], [392, -12]] as const) { // abandoned fortresses
      const y = terrainHeight(x, z);
      for (const sx of [-9, 9]) for (const sz of [-9, 9]) { k.g.cyl(0x55464a, 1.6, 2, 9, { p: [x + sx, y + 4, z + sz] }, 8).cone(0x3a2a2a, 2, 2.4, { p: [x + sx, y + 9.6, z + sz] }, 8); k.obs.push(phys.cylinder(x + sx, y, z + sz, 1.9, 8)); }
      k.g.box(0x55464a, 17, 4, 1.2, { p: [x, y + 1.8, z - 9] }).box(0x55464a, 1.2, 4, 17, { p: [x + 9, y + 1.8, z] });
      k.obs.push(phys.box(x, y, z - 9, 17, 4, 1.2), phys.box(x + 9, y, z, 1.2, 4, 17));
    }
  }
  if (id === 'shadow') {
    for (let i = 0; i < 48; i++) {
      const x = -68 + (i % 8) * 4.2 + hash(i, 3), z = 335 + Math.floor(i / 8) * 4.6 + hash(i, 5);
      if (Math.hypot(x + 40, z - 360) < 5 || Math.hypot(x + 55, z - 345) < 3) continue;
      const y = terrainHeight(x, z);
      if (i % 3) k.g.box(0x8a8894, 0.9, 1.3, 0.25, { p: [x, y + 0.55, z], r: [hash(i, 1) * 0.3 - 0.15, 0, hash(i, 2) * 0.3 - 0.15] });
      else k.g.box(0x8a8894, 0.25, 1.7, 0.25, { p: [x, y + 0.8, z] }).box(0x8a8894, 1, 0.25, 0.25, { p: [x, y + 1.2, z] });
    }
    const y = terrainHeight(92, 412); // abandoned castle keep
    k.g.box(0x3f3a4e, 26, 14, 10, { p: [92, y + 6, 414] }).box(0x1a1526, 4, 6, 0.4, { p: [92, y + 2.8, 408.9] });
    for (const sx of [-15, -5, 5, 15]) { k.g.cyl(0x46405a, 2.4, 2.8, 20 + Math.abs(sx) * 0.4, { p: [92 + sx, y + 9, 415] }, 8).cone(0x2a2040, 3, 5, { p: [92 + sx, y + 22 + Math.abs(sx) * 0.2, 415] }, 8); k.glow.box(0xb04bff, 0.7, 1.4, 0.2, { p: [92 + sx, y + 14, 412] }); }
    k.obs.push(phys.box(92, y, 414, 30, 12, 10));
    for (const [x, z] of [[55, 330], [-95, 290], [70, 258]] as const) {
      const py = terrainHeight(x, z);
      k.glow.torus(0x9d4bff, 2, 0.18, { p: [x, py + 2.4, z] }).add(new THREE.CircleGeometry(1.8, 20), 0x220a3a, { p: [x, py + 2.4, z] });
    }
    ruins(k, -40, 360, 0x6d6880, 8);
  }
  if (id === 'celestial') {
    for (const i of ISLANDS) {
      k.g.cyl(0x9fd58a, i.r, i.r * 0.98, 0.8, { p: [i.x, i.y - 0.41, i.z] }, 28).cone(0xcfc7b2, i.r * 0.97, i.r * 1.15 + 4, { p: [i.x, i.y - 0.8 - (i.r * 1.15 + 4) / 2, i.z], r: [Math.PI, 0, 0] }, 12);
      k.glow.gem(0x8fe8ff, Math.max(0.8, i.r * 0.08), { p: [i.x, i.y - i.r * 1.2 - 6, i.z], s: [1, 2.4, 1] });
      // gardens: blossom trees around the rim, tufts and flowers across the island
      for (let t = 0; t < Math.floor(i.r / 2.2); t++) {
        const a = t * 2.4 + i.x, rr = i.r * (0.68 + hash(t, i.x) * 0.24);
        const x = i.x + Math.cos(a) * rr, z = i.z + Math.sin(a) * rr;
        const clear = DECKS.every((d) => Math.hypot(x - d.a[0], z - d.a[2]) > 9 && Math.hypot(x - d.b[0], z - d.b[2]) > 9)
          && OBJECTS.every((o) => Math.hypot(x - o.x, z - o.z) > 5) && groundHeight(x, z, 100, 100) === i.y
          && Object.values(BOSSES).every((b) => Math.hypot(x - b.arena[0], z - b.arena[1]) > 24) && Math.hypot(x - 300, z + 300) > 31;
        if (!clear) continue;
        const s = 0.7 + hash(t, i.z) * 0.5;
        k.g.cyl(0x8a6f66, 0.14 * s, 0.26 * s, 2.2 * s, { p: [x, i.y + 1.1 * s, z] }, 6)
          .add(new THREE.IcosahedronGeometry(1.35 * s, 1), t % 3 ? 0xffb7d5 : 0xcdb6ff, { p: [x, i.y + 2.8 * s, z], s: [1.2, 0.75, 1.2] })
          .add(new THREE.IcosahedronGeometry(0.85 * s, 1), 0xffd8ea, { p: [x + 0.8 * s, i.y + 2.4 * s, z + 0.3] });
        k.obs.push(phys.cylinder(x, i.y, z, 0.3 * s, 3));
      }
      for (let t = 0; t < i.r * 5; t++) {
        const a = hash(t, i.z) * 6.28, rr = Math.sqrt(hash(i.x, t)) * i.r * 0.94;
        const x = i.x + Math.cos(a) * rr, z = i.z + Math.sin(a) * rr;
        if (t % 5 === 0) k.g.gem([0xffffff, 0xffa8d0, 0xffe070, 0xa8c8ff][t % 4], 0.11, { p: [x, i.y + 0.22, z], s: [1.2, 0.6, 1.2] });
        else k.g.cone(t % 2 ? 0x6fbf6a : 0x8ad48a, 0.09, 0.45, { p: [x, i.y + 0.18, z], r: [hash(t, 3) - 0.5, 0, hash(t, 5) - 0.5] }, 3);
      }
      k.glow.torus(0xbfe4ff, i.r * 0.5, 0.05, { p: [i.x, i.y + 0.03, i.z], r: [Math.PI / 2, 0, 0] });
      if (i.r > 25) k.glow.box(0xbfeaff, 3, 24, 0.3, { p: [i.x + i.r * 0.98, i.y - 12.5, i.z], r: [0, Math.PI / 2, 0] });
    }
    for (const d of DECKS.filter((d) => d.a[1] >= 4 && d.stone)) deckMesh(k, d);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; column(k, 300 + Math.cos(a) * 29, -300 + Math.sin(a) * 29, 7, 0xf6efd9, i % 3 === 0); }
    k.glow.torus(0xffd35a, 9, 0.2, { p: [300, 24, -300], r: [Math.PI / 2, 0, 0] });
    ruins(k, 222, -227, 0xe9e1c9, 8);
  }
  if (id === 'frost') {
    const y = R.base - 0.3;
    k.glow.add(new THREE.CircleGeometry(LAKE.r, 40), 0xa8dcff, { p: [LAKE.x, y + 0.02, LAKE.z], r: [-Math.PI / 2, 0, 0] });
    for (let i = 0; i < 16; i++) {
      const x = -110 + hash(i, 9) * 210, z = -420 + hash(i, 4) * 80;
      if (Math.hypot(x + 86, z + 388) < 32 || Math.hypot(x - 92, z + 392) < 30) continue;
      const py = terrainHeight(x, z);
      k.glow.cone(0x9fd8ff, 0.8, 4 + hash(i, 2) * 4, { p: [x, py + 2, z], r: [hash(i, 6) * 0.4 - 0.2, 0, hash(i, 7) * 0.4 - 0.2] }, 5);
      k.obs.push(phys.cylinder(x, py, z, 0.7, 4));
    }
    ruins(k, -48, -360, 0xb9cde0, 8);
    for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI; k.g.rock(0xbfd8ee, 2.6, { p: [95 + Math.cos(a) * 5.5, terrainHeight(95, -262) + Math.sin(a) * 5, -262] }); }
  }
  if (id === 'abyss') {
    for (let i = 0; i < 70; i++) {
      const x = 165 + hash(i, 1) * 270, z = 165 + hash(i, 2) * 270;
      k.g.cone(0x343a55, 1.5 + hash(i, 3) * 3, 6 + hash(i, 4) * 12, { p: [x, 16 + hash(i, 5) * 8, z], r: [Math.PI, 0, 0] }, 6);
      if (i % 3 === 0) k.glow.gem(i % 2 ? 0x3ff0d0 : 0xb981ff, 0.6, { p: [x, 9 + hash(i, 5) * 6, z], s: [0.6, 1.8, 0.6] });
    }
    for (let i = 0; i < 26; i++) { // lost city
      const x = 215 + (i % 6) * 13 + hash(i, 7) * 5, z = 215 + Math.floor(i / 6) * 11 + hash(i, 8) * 4;
      if (Math.hypot(x - 300, z - 300) < 34 || Math.hypot(x - 340, z - 340) < 9 || Math.hypot(x - 225, z - 260) < 5) continue;
      if (i % 2) column(k, x, z, 9, 0x4a5478, hash(i, 2) > 0.4);
      else { const y = terrainHeight(x, z); const h = 4 + hash(i, 4) * 7; k.g.box(0x39415f, 5, h, 5, { p: [x, y + h / 2 - 0.3, z] }); k.glow.box(0x55ffe1, 0.6, 0.9, 0.1, { p: [x, y + h * 0.6, z + 2.55] }); k.obs.push(phys.box(x, y, z, 5, h, 5)); }
    }
  }

  // vine-covered climbing towers
  for (const c of CLIMBS) {
    if (cellRegion(c.x, c.z) !== id) continue;
    const y = terrainHeight(c.x, c.z), h = c.top - y;
    k.g.cyl(R.rock, c.r, c.r * 1.12, h + 0.5, { p: [c.x, y + h / 2 - 0.3, c.z] }, 12).cyl(R.ground, c.r + 0.15, c.r, 0.35, { p: [c.x, c.top - 0.17, c.z] }, 12);
    for (let i = 0; i < 70; i++) {
      const a = hash(i, c.x) * 6.28, vy = y + hash(c.z, i) * h;
      k.g.gem(i % 3 ? 0x4f9a48 : 0x76bb55, 0.3, { p: [c.x + Math.cos(a) * (c.r + 0.1), vy, c.z + Math.sin(a) * (c.r + 0.1)], s: [0.7, 1.6, 0.7] });
    }
    k.glow.gem(0xffd76a, 0.35, { p: [c.x, c.top + 1.2, c.z], s: [1, 1.5, 1] });
    k.obs.push(phys.cylinder(c.x, y, c.z, c.r, h));
  }

  if (!k.g.empty) group.add(k.g.mesh(toonMat()));
  if (!k.glow.empty) group.add(k.glow.mesh(sharedGlow, false));

  for (const o of OBJECTS) {
    if (o.region !== id) continue;
    if (o.kind === 'thorns' && opened.has(o.id)) continue;
    const { group: m, radius } = objectModel(o);
    const y = groundHeight(o.x, o.z, o.id === 'chest_c1' || o.id === 'rec5' ? 100 : 40, 40);
    m.position.set(o.x, y, o.z);
    if (o.kind === 'chest' && opened.has(o.id)) m.scale.y = 0.45;
    group.add(m);
    objects.set(o.id, m);
    if (radius && o.kind !== 'thorns') k.obs.push(phys.cylinder(o.x, y, o.z, radius, 2));
    if (o.kind === 'thorns') k.obs.push(phys.cylinder(o.x + 0.01, y, o.z, radius, 4));
  }
  return { group, obstacles: k.obs, objects };
}
