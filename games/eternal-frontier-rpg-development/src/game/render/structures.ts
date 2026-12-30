import * as THREE from "three";
import { hashString, makeRng } from "../core/random";
import type { WorldLocation } from "../world/locations";
import type { SkyIsland } from "../world/terrain";
import { ball, box, cone, cyl, flat, merge, toon, uniforms, type Part, windMaterial } from "./geo";
import { farmPlots, LIGHTHOUSE_DOOR, settlementTier, type Animal, type FarmPlot } from "../world/plan";
import { floraGeometry } from "./flora";

export interface Collider { x: number; z: number; r: number; hw?: number; hd?: number; rot?: number }
export type ServiceType = "merchant" | "blacksmith" | "inn" | "guild" | "stable" | "harbor" | "waystone";
export interface Service { type: ServiceType; x: number; z: number }
export interface House { x: number; z: number; rot: number; w: number; d: number }
/** Unique city plans. Most towns use the market plan. */
export type LayoutStyle = "market" | "harbour" | "oasis" | "citadel" | "floating" | "forest";

/** Named cities that get a unique plan. Positions stay the same, so existing saves still load. */
const CITY_STYLE: Record<string, LayoutStyle> = {
  "city-port-helix": "harbour",
  "city-tidewatch": "harbour",
  "city-solene-dome": "oasis",
  "city-icerail-station": "citadel",
  "city-skyrest-platform": "floating",
  "city-greenmoor-depot": "forest",
};
export interface Layout { houses: House[]; services: Service[]; farms: FarmPlot[]; tier: "developed" | "developing"; style: LayoutStyle }

/** Shops are walk-in buildings; the waystone and the harbour stay outdoors. */
export const SHOP_TYPES: ServiceType[] = ["merchant", "blacksmith", "inn", "guild", "stable"];

const layoutCache = new Map<string, Layout>();

export function settlementLayout(loc: WorldLocation): Layout {
  const cached = layoutCache.get(loc.id);
  if (cached) return cached;
  const rng = makeRng(hashString(loc.id));
  const city = loc.kind === "city";
  const tier = settlementTier(loc);
  const developed = tier === "developed";
  const R = loc.radius;
  const services: Service[] = [
    { type: "waystone", x: 0, z: 0 },
    { type: "merchant", x: -15, z: -9 },
    { type: "blacksmith", x: 15, z: -9 },
    { type: "inn", x: -15, z: 13 },
    { type: "guild", x: 13, z: 13 },
  ];
  if (city || loc.id === "hearthvale") services.push({ type: "stable", x: -24, z: -24 });
  if (loc.port) services.push({ type: "harbor", x: -22, z: 0 });
  const houses: House[] = [];
  const rings = developed ? [34, 55, 78, 100] : city ? [34, 52] : [33, 49];
  for (const ring of rings) {
    const count = Math.floor((Math.PI * 2 * ring) / (developed ? 21 : 23));
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.12 + ring;
      const x = Math.cos(a) * ring + (rng() - 0.5) * 4;
      const z = Math.sin(a) * ring + (rng() - 0.5) * 4;
      // keep the two main roads clear, and leave room around every shop
      if (Math.abs(x) < 8 || Math.abs(z) < 8 || Math.hypot(x, z) > R - 6) continue;
      if (rng() < 0.12) continue;
      if (services.some((s) => Math.hypot(s.x - x, s.z - z) < 9)) continue;
      houses.push({ x, z, rot: Math.atan2(-x, -z), w: 6 + rng() * 3, d: 5 + rng() * 2 });
    }
  }
  const style: LayoutStyle = CITY_STYLE[loc.id] ?? (loc.kind === "village" && loc.biome === "solara" ? "oasis" : "market");
  const layout: Layout = { houses, services, farms: farmPlots(loc), tier, style };
  layoutCache.set(loc.id, layout);
  return layout;
}

/** Local position of a point given a building's origin and facing (+z points to the plaza). */
export function localPoint(origin: { x: number; z: number; rot: number }, lx: number, lz: number): [number, number] {
  return [origin.x + Math.cos(origin.rot) * lx + Math.sin(origin.rot) * lz, origin.z - Math.sin(origin.rot) * lx + Math.cos(origin.rot) * lz];
}

/** Where a house's front door is, in settlement-local coordinates. */
export function houseDoor(h: House): [number, number] {
  return localPoint(h, 0, h.d / 2 + 0.9);
}

/** Where a shop's door is, in settlement-local coordinates (the plaza side). */
export function shopDoor(s: Service): [number, number] {
  return localPoint({ x: s.x, z: s.z, rot: Math.atan2(-s.x, -s.z) }, 0, 3.1);
}

const STYLE: Record<string, { wall: number[]; roof: number[]; flatRoof?: boolean }> = {
  verdant: { wall: [0xf6ead0, 0xefdcb8], roof: [0xc8573f, 0x3f7fa8, 0x6a9b4e] },
  frost: { wall: [0x9a7658, 0xb08a66], roof: [0xeef5ff, 0xdce8f8] },
  solara: { wall: [0xe9c58c, 0xdcae72], roof: [0xc98f55, 0x3da7a0], flatRoof: true },
  azure: { wall: [0xfbfbf6, 0xeef4f8], roof: [0x2f7fd6, 0xe0705a] },
  ember: { wall: [0x5a4648, 0x4a3a3f], roof: [0x9c3b2e, 0x2e2a30] },
  crystal: { wall: [0xb9b2dd, 0xa79fd0], roof: [0x6a4fc4, 0x3f9fc4] },
  celestial: { wall: [0xfdf7ea, 0xf1ecff], roof: [0xe9b84a, 0x8fb7ff] },
  ancient: { wall: [0x8a7a5c, 0x776a50], roof: [0x4e6b3d, 0x7a5232] },
};

export const windowMaterial = new THREE.MeshBasicMaterial({ color: 0x5b7799 });
const solid = toon({ vertexColors: true });

function finish(parts: Part[], windows: Part[], group: THREE.Group) {
  if (parts.length) {
    const m = new THREE.Mesh(merge(parts), solid);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  if (windows.length) group.add(new THREE.Mesh(merge(windows), windowMaterial));
}

export interface Structure { group: THREE.Group; colliders: Collider[]; animated: ((t: number) => void)[] }

/** A point at height y, relative to a building's origin and facing. */
const at = (h: { x: number; z: number; rot: number }, lx: number, y: number, lz: number): [number, number, number] => [
  h.x + Math.cos(h.rot) * lx + Math.sin(h.rot) * lz, y, h.z - Math.sin(h.rot) * lx + Math.cos(h.rot) * lz,
];

interface Ctx { group: THREE.Group; parts: Part[]; windows: Part[]; colliders: Collider[]; animated: ((t: number) => void)[] }

const CROP_COLORS = [0xd9b54a, 0x6fae4a, 0xa77ac0];
const FENCE = 0x6e4c34;

/** A small farm animal, built from primitives and facing +z. */
function makeAnimal(kind: Animal): THREE.Group {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(geo, flat(color));
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = true;
    g.add(m);
  };
  if (kind === "cow") {
    add(new THREE.BoxGeometry(1.2, 0.9, 2.0), 0xf4efe6, 0, 1.0, 0);
    add(new THREE.BoxGeometry(0.7, 0.3, 0.6), 0x3a2a22, 0.1, 1.2, 0.2);
    add(new THREE.BoxGeometry(0.7, 0.7, 0.7), 0xf4efe6, 0, 1.25, 1.25);
    add(new THREE.BoxGeometry(0.34, 0.2, 0.26), 0xd9a0a0, 0, 1.08, 1.66);
    for (const [x, z] of [[-0.4, -0.7], [0.4, -0.7], [-0.4, 0.7], [0.4, 0.7]]) add(new THREE.BoxGeometry(0.2, 0.9, 0.2), 0x3a2a22, x, 0.45, z);
  } else if (kind === "sheep") {
    add(new THREE.SphereGeometry(0.6, 10, 8), 0xf5f5f0, 0, 0.8, 0, 1, 0.85, 1.25);
    add(new THREE.SphereGeometry(0.25, 8, 6), 0x3a3a40, 0, 0.95, 0.85);
    for (const [x, z] of [[-0.25, -0.45], [0.25, -0.45], [-0.25, 0.45], [0.25, 0.45]]) add(new THREE.BoxGeometry(0.14, 0.5, 0.14), 0x3a3a40, x, 0.25, z);
  } else {
    add(new THREE.SphereGeometry(0.24, 10, 8), 0xfaf7ef, 0, 0.36, 0, 1, 0.9, 1.25);
    add(new THREE.SphereGeometry(0.13, 8, 6), 0xfaf7ef, 0, 0.6, 0.2);
    add(new THREE.BoxGeometry(0.04, 0.08, 0.1), 0xd63a3a, 0, 0.74, 0.2);
    add(new THREE.ConeGeometry(0.05, 0.12, 4), 0xf0b030, 0, 0.58, 0.36);
    for (const x of [-0.08, 0.08]) add(new THREE.BoxGeometry(0.04, 0.2, 0.04), 0xf0b030, x, 0.1, 0);
  }
  return g;
}

/** One farm: a planted field, a fenced pen with livestock, a barn and a silo. */
function buildFarm(f: FarmPlot, ctx: Ctx) {
  const fh = { x: f.x, z: f.z, rot: f.rot };
  const r: [number, number, number] = [0, f.rot, 0];
  const { parts } = ctx;
  parts.push({ geo: box(f.w, 0.12, f.d), color: 0x7a5a3a, pos: at(fh, 0, 0.06, 0), rot: r });
  for (let i = 0; i < 5; i++) {
    const lz = -f.d / 2 + 1.4 + (i * (f.d - 2.8)) / 4;
    parts.push({ geo: box(f.w - 1.6, 0.45, 0.6), color: CROP_COLORS[f.crop], pos: at(fh, 0, 0.3, lz), rot: r });
  }
  for (const sz of [-1, 1]) parts.push({ geo: box(f.w + 0.4, 0.12, 0.12), color: FENCE, pos: at(fh, 0, 0.7, sz * (f.d / 2 + 0.2)), rot: r });
  for (const sx of [-1, 1]) parts.push({ geo: box(0.12, 0.12, f.d + 0.4), color: FENCE, pos: at(fh, sx * (f.w / 2 + 0.2), 0.7, 0), rot: r });

  // barn and silo on the east side
  const bx = f.w / 2 + 4.4;
  parts.push({ geo: box(5.2, 3.4, 6.4), color: 0x9a4a3a, pos: at(fh, bx, 1.9, 0), rot: r });
  const roof = cyl(3, 3, 6.6, 10);
  roof.rotateX(Math.PI / 2);
  parts.push({ geo: roof, color: 0x5a5f68, pos: at(fh, bx, 3.4, 0), rot: r });
  parts.push({ geo: box(1.8, 2.4, 0.15), color: 0x5a2e22, pos: at(fh, bx, 1.2, 3.25), rot: r });
  parts.push({ geo: cyl(1.2, 1.2, 6, 10), color: 0xd8d4c8, pos: at(fh, bx + 4, 3, -2), rot: r });
  parts.push({ geo: cone(1.3, 1.4, 10), color: 0x7a7f88, pos: at(fh, bx + 4, 6.7, -2), rot: r });

  // a fenced pen on the west side with hay bales
  const [px, pz] = localPoint(fh, -f.w / 2 - 5.2, 0);
  const pen = 3.1;
  for (const sz of [-1, 1]) parts.push({ geo: box(pen * 2 + 0.2, 0.1, 0.12), color: FENCE, pos: [px, 0.6, pz + sz * pen], rot: r });
  for (const sx of [-1, 1]) parts.push({ geo: box(0.12, 0.1, pen * 2 + 0.2), color: FENCE, pos: [px + sx * pen, 0.6, pz], rot: r });
  for (const [lx, lz] of [[-5.5, -2.4], [-5.5, 2.4]]) parts.push({ geo: ball(0.9), color: 0xe6c35a, pos: at(fh, lx - f.w / 2 + 2, 0.7, lz), rot: r });

  // livestock wander inside the pen
  const herd: Animal[] = [];
  if (f.animal === "cow") herd.push("cow", "cow");
  else if (f.animal === "sheep") herd.push("sheep", "sheep", "sheep");
  else herd.push("chicken", "chicken", "chicken", "chicken");
  herd.forEach((kind, i) => {
    const animal = makeAnimal(kind);
    const phase = i * 2.1 + f.x * 0.01;
    const speed = kind === "chicken" ? 0.5 : kind === "cow" ? 0.12 : 0.2;
    const reach = pen - 1.1;
    ctx.group.add(animal);
    ctx.animated.push((t) => {
      const a = t * speed + phase;
      const x = px + Math.cos(a) * reach, z = pz + Math.sin(a * 0.7) * reach * 0.6;
      const vx = -Math.sin(a) * reach * speed, vz = Math.cos(a * 0.7) * reach * 0.6 * 0.7 * speed;
      animal.position.set(x, kind === "chicken" ? Math.abs(Math.sin(t * 5 + phase)) * 0.05 : 0, z);
      if (Math.hypot(vx, vz) > 1e-4) animal.rotation.y = Math.atan2(vx, vz);
    });
  });
}

export function buildSettlement(loc: WorldLocation): Structure {
  const group = new THREE.Group();
  const colliders: Collider[] = [];
  const animated: ((t: number) => void)[] = [];
  const rng = makeRng(hashString(loc.id) + 5);
  const style = STYLE[loc.biome];
  const { houses, services, farms, tier, style: look } = settlementLayout(loc);
  const parts: Part[] = [];
  const windows: Part[] = [];
  const R = loc.radius;


  // plaza and roads
  parts.push({ geo: cyl(22, 22, 0.14, 28), color: 0xcbbd9a, pos: [0, 0.02, 0] });
  parts.push({ geo: box(6.5, 0.1, R * 2 + 16), color: 0xbfa577, pos: [0, 0.03, 0] });
  parts.push({ geo: box(R * 2 + 16, 0.1, 6.5), color: 0xbfa577, pos: [0, 0.035, 0] });

  // floating and forest towns raise their houses: stilts over the ground, or a tree-trunk platform
  const lift = look === "floating" ? 4.5 : look === "forest" ? 6 : 0;
  const houseStart = parts.length;
  const windowStart = windows.length;
  for (const h of houses) {
    const tall = rng() < (tier === "developed" ? 0.45 : 0.15);
    const height = tall ? 6.4 : 3.6;
    const wall = style.wall[Math.floor(rng() * style.wall.length)];
    const roof = style.roof[Math.floor(rng() * style.roof.length)];
    const rot: [number, number, number] = [0, h.rot, 0];
    parts.push({ geo: box(h.w + 0.3, 0.5, h.d + 0.3), color: 0x8d857a, pos: [h.x, 0.25, h.z], rot });
    parts.push({ geo: box(h.w, height, h.d), color: wall, pos: [h.x, height / 2 + 0.3, h.z], rot });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push({ geo: box(0.24, height, 0.24), color: 0x6e4c34, pos: at(h, (sx * h.w) / 2, height / 2 + 0.3, (sz * h.d) / 2), rot });
    parts.push({ geo: box(1.2, 2.2, 0.12), color: 0x6b4128, pos: at(h, 0, 1.35, h.d / 2 + 0.04), rot });
    for (const wx of [-h.w * 0.3, h.w * 0.3]) {
      for (let floor = 0; floor < (tall ? 2 : 1); floor++) {
        parts.push({ geo: box(1.15, 1.15, 0.08), color: 0x6e4c34, pos: at(h, wx, 2.1 + floor * 2.8, h.d / 2 + 0.02), rot });
        windows.push({ geo: box(0.9, 0.9, 0.12), color: 0xffffff, pos: at(h, wx, 2.1 + floor * 2.8, h.d / 2 + 0.04), rot });
      }
    }
    if (style.flatRoof) {
      parts.push({ geo: box(h.w + 0.5, 0.5, h.d + 0.5), color: roof, pos: [h.x, height + 0.5, h.z], rot });
      if (rng() < 0.5) parts.push({ geo: new THREE.SphereGeometry(h.d * 0.33, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), color: roof, pos: [h.x, height + 0.7, h.z] });
    } else {
      const rh = h.d * 0.55;
      const slope = Math.atan2(rh, h.d / 2);
      const len = Math.hypot(rh, h.d / 2) + 0.6;
      for (const s of [-1, 1]) {
        const p = at(h, 0, height + 0.35 + rh / 2, (s * h.d) / 4);
        const g = box(h.w + 0.8, 0.28, len);
        g.rotateX(s * slope);
        parts.push({ geo: g, color: roof, pos: p, rot });
      }
      const gable = cyl(1, 1, h.w - 0.05, 3);
      gable.rotateZ(Math.PI / 2);
      gable.rotateX(-Math.PI / 2);
      gable.scale(1, rh / 1.5, h.d / 1.732);
      parts.push({ geo: gable, color: wall, pos: [h.x, height + 0.3 + rh / 3, h.z], rot });
      if (rng() < 0.5) parts.push({ geo: box(0.7, 1.8, 0.7), color: 0x8d857a, pos: at(h, h.w * 0.3, height + rh, 0), rot });
    }
    colliders.push({ x: h.x, z: h.z, r: Math.hypot(h.w, h.d) / 2, hw: h.w / 2 + 0.2, hd: h.d / 2 + 0.2, rot: h.rot });
  }

  if (lift > 0) {
    for (let i = houseStart; i < parts.length; i++) {
      const pos = parts[i].pos;
      if (pos) pos[1] += lift;
    }
    for (let i = windowStart; i < windows.length; i++) {
      const pos = windows[i].pos;
      if (pos) pos[1] += lift;
    }
    for (const h of houses) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const [x, , z] = at(h, (sx * h.w) / 2 * 0.8, 0, (sz * h.d) / 2 * 0.8);
        if (look === "forest") {
          parts.push({ geo: cyl(0.45, 0.7, lift + 0.5, 6), color: 0x6b4a2e, pos: [x, lift / 2, z] });
        } else {
          parts.push({ geo: cyl(0.22, 0.26, lift, 6), color: 0x8a6a48, pos: [x, lift / 2, z] });
        }
      }
    }
    if (look === "forest") {
      for (const h of houses) {
        parts.push({ geo: ball(2.4, 1), color: 0x3f7a3a, pos: [h.x, lift + 4.5, h.z], scale: [1, 0.6, 1] });
      }
    }
    // rope bridges and planks between nearby houses
    const bridgeRng = makeRng(hashString(loc.id) + 17);
    for (let i = 0; i < houses.length; i++) {
      for (let j = i + 1; j < houses.length; j++) {
        const a = houses[i], b = houses[j];
        const dx = b.x - a.x, dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len > 16 || len < 6 || bridgeRng() < 0.5) continue;
        parts.push({ geo: box(len, 0.25, 1.1), color: 0x8a6a48, pos: [(a.x + b.x) / 2, lift + 1.2, (a.z + b.z) / 2], rot: [0, -Math.atan2(dz, dx), 0] });
      }
    }
  }

  // citadel: an inner curtain wall with four gates and corner towers around the plaza
  if (look === "citadel") {
    const cr = 26;
    const segments = 40;
    const len = (Math.PI * 2 * cr) / segments + 0.3;
    for (let i = 0; i < segments; i++) {
      const a = ((i + 0.5) / segments) * Math.PI * 2;
      const x = Math.cos(a) * cr, z = Math.sin(a) * cr;
      const onGate = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].some((g) => Math.abs(((a - g + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.22);
      if (onGate) continue;
      const rot = -a - Math.PI / 2;
      parts.push({ geo: box(len, 7, 1.8), color: 0xa39a8a, pos: [x, 3.5, z], rot: [0, rot, 0] });
      colliders.push({ x, z, r: len / 2, hw: len / 2, hd: 0.9, rot });
    }
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const x = Math.cos(a) * cr, z = Math.sin(a) * cr;
      const tall = k % 2 === 0;
      parts.push({ geo: cyl(2.4, 2.9, tall ? 16 : 11, 8), color: 0xb3aa98, pos: [x, tall ? 8 : 5.5, z] });
      parts.push({ geo: cone(3, 4.5, 8), color: 0x5a4a6a, pos: [x, tall ? 18.2 : 13.2, z] });
      colliders.push({ x, z, r: 2.9 });
    }
  }

  // service buildings: shops are walk-in houses; the waystone and the harbour stay outdoors
  const awnings: Record<string, number> = { merchant: 0xe8604c, blacksmith: 0x55606e, inn: 0x4d8fcb, guild: 0x8456b8, stable: 0x9a7240, harbor: 0x2f9c9a };
  for (const s of services) {
    if (s.type === "waystone") {
      parts.push({ geo: cyl(3.2, 3.6, 0.6, 10), color: 0xa9a294, pos: [s.x, 0.3, s.z] });
      parts.push({ geo: cyl(0.5, 0.9, 4, 6), color: 0x8d879a, pos: [s.x, 2.4, s.z] });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.9), toon({ color: 0x8ff0ff, emissive: 0x3fc8ff, emissiveIntensity: 0.8 }));
      crystal.position.set(s.x, 5.6, s.z);
      group.add(crystal);
      animated.push((t) => { crystal.rotation.y = t; crystal.position.y = 5.6 + Math.sin(t * 2) * 0.25; });
      colliders.push({ x: s.x, z: s.z, r: 1.3 });
      continue;
    }
    const rot = Math.atan2(-s.x, -s.z);
    const h = { x: s.x, z: s.z, rot };
    const r: [number, number, number] = [0, rot, 0];
    if (s.type === "harbor") {
      parts.push({ geo: box(4.6, 1.1, 1), color: 0x8a5f3b, pos: at(h, 0, 0.55, 0), rot: r });
      for (const sx of [-2.2, 2.2]) for (const sz of [-1.7, 0.5]) parts.push({ geo: cyl(0.12, 0.12, 3.3), color: 0x6e4c34, pos: at(h, sx, 1.65, sz) });
      for (let i = 0; i < 5; i++) parts.push({ geo: box(1, 0.18, 3), color: i % 2 ? 0xfbf3df : awnings.harbor, pos: at(h, i - 2, 3.35, -0.55), rot: r });
      parts.push({ geo: box(3, 0.3, 18), color: 0x8a6a48, pos: at(h, 0, 0.3, -11), rot: r });
      colliders.push({ x: s.x, z: s.z, r: 3, hw: 2.4, hd: 0.7, rot });
      continue;
    }
    // a walk-in shop: stone footing, timber walls, a sign over the plaza-side door
    const bw = 6, bd = 5, bh = 4;
    const roof = awnings[s.type];
    parts.push({ geo: box(bw + 0.4, 0.4, bd + 0.4), color: 0x8d857a, pos: at(h, 0, 0.2, 0), rot: r });
    parts.push({ geo: box(bw, bh, bd), color: style.wall[0], pos: at(h, 0, bh / 2 + 0.4, 0), rot: r });
    parts.push({ geo: box(bw + 0.8, 0.5, bd + 0.8), color: roof, pos: at(h, 0, bh + 0.6, 0), rot: r });
    parts.push({ geo: box(1.5, 2.4, 0.15), color: 0x6b4128, pos: at(h, 0, 1.6, bd / 2 + 0.05), rot: r });
    for (const wx of [-1.9, 1.9]) windows.push({ geo: box(1, 1, 0.1), color: 0xffffff, pos: at(h, wx, 2.5, bd / 2 + 0.06), rot: r });
    parts.push({ geo: box(3.4, 0.7, 0.2), color: roof, pos: at(h, 0, 3.6, bd / 2 + 0.12), rot: r });
    if (s.type === "merchant") for (let i = 0; i < 5; i++) parts.push({ geo: box(1, 0.2, 1.2), color: i % 2 ? 0xfbf3df : roof, pos: at(h, i - 2, bh - 0.2, bd / 2 + 0.6), rot: r });
    if (s.type === "blacksmith") parts.push({ geo: cyl(0.4, 0.5, 3.4, 8), color: 0x4a4a52, pos: at(h, -1.8, bh + 1.8, -1), rot: r });
    if (s.type === "inn") for (const sx of [-2.2, 2.2]) parts.push({ geo: cyl(0.35, 0.35, 1.4, 8), color: 0x7d5232, pos: at(h, sx, 0.9, bd / 2 + 1.2), rot: r });
    if (s.type === "guild") parts.push({ geo: box(2.2, 1.6, 0.15), color: 0xd9b778, pos: at(h, -3.6, 1.6, bd / 2 + 0.1), rot: r });
    if (s.type === "stable") {
      parts.push({ geo: box(3.2, 0.6, 0.8), color: 0x7a5232, pos: at(h, 4.2, 0.3, bd / 2 + 1.1), rot: r });
      for (const sx of [2.8, 5.6]) parts.push({ geo: cyl(0.1, 0.1, 1.6), color: 0x6e4c34, pos: at(h, sx, 0.8, bd / 2 + 1.1), rot: r });
    }
    colliders.push({ x: s.x, z: s.z, r: 4, hw: bw / 2 + 0.2, hd: bd / 2 + 0.2, rot });
  }

  // banners, lamps and greenery
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * 20.5, z = Math.sin(a) * 20.5;
    parts.push({ geo: cyl(0.1, 0.14, 3.4), color: 0x4a4038, pos: [x, 1.7, z] });
    windows.push({ geo: ball(0.32, 0), color: 0xffffff, pos: [x, 3.55, z] });
    colliders.push({ x, z, r: 0.25 });
  }

  // oasis towns: palms and a pool at the edge of the plaza
  if (look === "oasis") {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const x = Math.cos(a) * 22, z = Math.sin(a) * 22;
      const palm = new THREE.Mesh(floraGeometry("palm", i % 3), windMaterial());
      palm.position.set(x, 0, z);
      palm.scale.setScalar(1.25);
      group.add(palm);
      colliders.push({ x, z, r: 0.8 });
    }
    parts.push({ geo: cyl(6.5, 6.8, 0.2, 18), color: 0x4fc6d8, pos: [-24, 0.1, 22] });
  }

  // farms: fields with crop rows, a barn or silo, and livestock grazing behind a fence
  for (const f of farms) buildFarm(f, { group, parts, windows, colliders, animated });

  if (tier === "developed" && loc.kind === "city") {
    const wr = R + 6;
    const segments = 56;
    const len = (Math.PI * 2 * wr) / segments + 0.4;
    for (let i = 0; i < segments; i++) {
      const a = ((i + 0.5) / segments) * Math.PI * 2;
      const x = Math.cos(a) * wr, z = Math.sin(a) * wr;
      if (Math.abs(x) < 9 || Math.abs(z) < 9) continue;
      const rot = -a - Math.PI / 2;
      parts.push({ geo: box(len, 6, 2.2), color: 0xb4ab9b, pos: [x, 3, z], rot: [0, rot, 0] });
      for (let k = -1; k <= 1; k++) parts.push({ geo: box(1.6, 1, 2.4), color: 0xc6beac, pos: [x + Math.cos(rot) * k * 3.6, 6.5, z - Math.sin(rot) * k * 3.6], rot: [0, rot, 0] });
      colliders.push({ x, z, r: len / 2 + 1, hw: len / 2, hd: 1.3, rot });
    }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (const s of [-1, 1]) {
        const x = dx * wr + dz * s * 10, z = dz * wr + dx * s * 10;
        parts.push({ geo: cyl(3, 3.4, 11, 10), color: 0xbdb5a4, pos: [x, 5.5, z] });
        parts.push({ geo: cone(4, 4.5, 10), color: style.roof[0], pos: [x, 13.2, z] });
        colliders.push({ x, z, r: 3.3 });
      }
    }
    // keep
    const kz = -R * 0.55;
    parts.push({ geo: box(16, 14, 12), color: style.wall[0], pos: [-R * 0.42, 7, kz] });
    parts.push({ geo: cone(11, 9, 4), color: style.roof[0], pos: [-R * 0.42, 18.5, kz], rot: [0, Math.PI / 4, 0] });
    for (const sx of [-9, 9]) {
      parts.push({ geo: cyl(2.4, 2.8, 22, 10), color: style.wall[1], pos: [-R * 0.42 + sx, 11, kz + 5] });
      parts.push({ geo: cone(3.4, 6, 10), color: style.roof[0], pos: [-R * 0.42 + sx, 25, kz + 5] });
    }
    colliders.push({ x: -R * 0.42, z: kz, r: 12, hw: 11, hd: 8, rot: 0 });
  }
  finish(parts, windows, group);
  return { group, colliders, animated };
}

const waterfallMaterial = new THREE.ShaderMaterial({
  transparent: true,
  side: THREE.DoubleSide,
  uniforms: { uTime: uniforms.time },
  vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
  fragmentShader: `varying vec2 vUv; uniform float uTime;
    void main(){ float s=sin(vUv.x*38.0+sin(vUv.x*11.0)*3.0); float f=fract(vUv.y*3.0+uTime*1.1+s*0.23);
      vec3 c=mix(vec3(0.35,0.7,0.95),vec3(1.0),smoothstep(0.35,1.0,f)+smoothstep(0.2,0.0,vUv.y));
      gl_FragColor=vec4(c, 0.86*smoothstep(0.0,0.08,vUv.x)*smoothstep(1.0,0.92,vUv.x)); }`,
});

export function buildLandmark(loc: WorldLocation): Structure {
  const group = new THREE.Group();
  const colliders: Collider[] = [];
  const animated: ((t: number) => void)[] = [];
  const rng = makeRng(hashString(loc.id));
  const parts: Part[] = [];
  const windows: Part[] = [];
  const stone = 0xa8a49a, dark = 0x6f6a78;
  switch (loc.landmark) {
    case "elderwood": {
      const tree = new THREE.Mesh(floraGeometry("giant", Math.floor(rng() * 3)), windMaterial());
      tree.scale.setScalar(5.5);
      tree.castShadow = true;
      group.add(tree);
      colliders.push({ x: 0, z: 0, r: 11 });
      break;
    }
    case "waterfall": {
      for (let i = 0; i < 26; i++) {
        const x = (i % 9) * 5.4 - 22 + rng() * 2;
        const y = Math.floor(i / 9) * 11 + 4;
        parts.push({ geo: ball(7 + rng() * 3, 0), color: i % 3 ? 0x8a867c : 0x757268, pos: [x, y, -10 - rng() * 4 - Math.abs(x) * 0.12], rot: [rng(), rng(), rng()] });
      }
      parts.push({ geo: box(16, 2, 8), color: 0x6fa850, pos: [0, 33, -13] });
      const fall = new THREE.Mesh(new THREE.PlaneGeometry(9, 33, 1, 1), waterfallMaterial);
      fall.position.set(0, 17, -3.4);
      group.add(fall);
      const pool = new THREE.Mesh(new THREE.CircleGeometry(11, 26), toon({ color: 0x3fb4e0, transparent: true, opacity: 0.8 }));
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(0, 0.12, 4);
      group.add(pool);
      const foam: THREE.Mesh[] = [];
      for (let i = 0; i < 14; i++) {
        const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }));
        group.add(f);
        foam.push(f);
      }
      animated.push((t) => foam.forEach((f, i) => {
        const k = (t * 0.6 + i / foam.length) % 1;
        f.position.set(((i % 7) - 3) * 1.4, k * 3, -2.6 + k * 3);
        f.scale.setScalar(0.4 + k * 1.6);
        (f.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - k);
      }));
      colliders.push({ x: 0, z: -13, r: 26, hw: 25, hd: 9, rot: 0 });
      break;
    }
    case "lighthouse": {
      const whiteC = 0xf3f1ea, redC = 0xc0392b, stoneC = 0x8f8a80;
      parts.push({ geo: cyl(8.4, 9.2, 1.4, 14), color: stoneC, pos: [0, 0.7, 0] });
      parts.push({ geo: cyl(6.2, 7.5, 16, 14), color: whiteC, pos: [0, 9.4, 0] });
      for (const y of [5.5, 11.5]) parts.push({ geo: cyl(6.55, 6.95, 1.5, 14), color: redC, pos: [0, y, 0] });
      parts.push({ geo: cyl(8.2, 8.2, 0.7, 14), color: 0x5a5f68, pos: [0, 17.6, 0] });
      parts.push({ geo: cyl(8.1, 8.1, 1.1, 14), color: 0x9aa0a8, pos: [0, 18.5, 0] });
      windows.push({ geo: cyl(3.4, 3.4, 3.2, 10), color: 0xffffff, pos: [0, 20.65, 0] });
      parts.push({ geo: cone(4.2, 2.6, 10), color: 0x7a2a22, pos: [0, 23.55, 0] });
      // entrance on the south face, with a step
      parts.push({ geo: box(1.8, 2.6, 0.5), color: 0x5a3a24, pos: [LIGHTHOUSE_DOOR.x, 2.3, 7.6] });
      parts.push({ geo: box(3, 0.3, 1.6), color: stoneC, pos: [LIGHTHOUSE_DOOR.x, 0.15, 8.4] });
      colliders.push({ x: 0, z: 0, r: 7.6 });
      // the lamp, and a beam that sweeps around the coast
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8), toon({ color: 0xfff3b0, emissive: 0xffd36a, emissiveIntensity: 1.4 }));
      lamp.position.set(0, 20.6, 0);
      group.add(lamp);
      const beam = new THREE.Mesh(new THREE.ConeGeometry(2.8, 46, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      beam.rotation.z = -Math.PI / 2;
      beam.position.set(23, 0, 0);
      const sweep = new THREE.Group();
      sweep.position.set(0, 20.6, 0);
      sweep.add(beam);
      group.add(sweep);
      animated.push((t) => { sweep.rotation.y = t * 0.7; });
      break;
    }
    case "obelisk":
      parts.push({ geo: box(7, 1.4, 7), color: stone, pos: [0, 0.7, 0] });
      parts.push({ geo: cyl(1.2, 2.2, 30, 4), color: dark, pos: [0, 16, 0] });
      parts.push({ geo: cone(1.7, 4, 4), color: 0xf2c75c, pos: [0, 33, 0] });
      for (let i = 0; i < 8; i++) windows.push({ geo: box(0.4, 1.2, 0.4), color: 0xffffff, pos: [0, 4 + i * 3, 2.05 - i * 0.12] });
      colliders.push({ x: 0, z: 0, r: 3.6 });
      break;
    case "shrine": {
      for (const x of [-3.4, 3.4]) {
        parts.push({ geo: cyl(0.4, 0.5, 6), color: 0xd4483c, pos: [x, 3, 6] });
        colliders.push({ x, z: 6, r: 0.6 });
      }
      parts.push({ geo: box(10, 0.6, 1), color: 0xd4483c, pos: [0, 6.2, 6] });
      parts.push({ geo: box(8.4, 0.35, 0.6), color: 0xd4483c, pos: [0, 5.1, 6] });
      parts.push({ geo: box(6, 1, 6), color: stone, pos: [0, 0.5, -3] });
      parts.push({ geo: box(3, 3, 3), color: 0xf2e3c4, pos: [0, 2.5, -3] });
      parts.push({ geo: cone(3.6, 2.4, 4), color: 0x3f6f8f, pos: [0, 5.2, -3], rot: [0, Math.PI / 4, 0] });
      windows.push({ geo: ball(0.5, 0), color: 0xffffff, pos: [0, 2.6, -1.3] });
      colliders.push({ x: 0, z: -3, r: 3.5 });
      break;
    }
    case "arch":
      for (const x of [-8, 8]) {
        parts.push({ geo: box(3.6, 18, 3.6), color: stone, pos: [x, 9, 0] });
        colliders.push({ x, z: 0, r: 2.4 });
      }
      parts.push({ geo: new THREE.TorusGeometry(8, 1.8, 5, 14, Math.PI), color: stone, pos: [0, 18, 0] });
      parts.push({ geo: box(2, 3, 4), color: 0xf2c75c, pos: [0, 27, 0] });
      break;
    case "tower":
      parts.push({ geo: cyl(4, 5.4, 26, 10), color: stone, pos: [0, 13, 0] });
      parts.push({ geo: cyl(5.4, 4.4, 3, 10), color: dark, pos: [0, 27, 0] });
      parts.push({ geo: cone(6, 8, 10), color: 0x9c4a3e, pos: [0, 34, 0] });
      for (let i = 0; i < 5; i++) windows.push({ geo: box(0.8, 1.4, 0.6), color: 0xffffff, pos: [Math.sin(i * 1.4) * 4.6, 6 + i * 4.4, Math.cos(i * 1.4) * 4.6], rot: [0, i * 1.4, 0] });
      colliders.push({ x: 0, z: 0, r: 5.5 });
      break;
    case "statue":
      parts.push({ geo: box(10, 3, 10), color: dark, pos: [0, 1.5, 0] });
      for (const x of [-2, 2]) parts.push({ geo: cyl(1.3, 1.6, 8), color: stone, pos: [x, 7, 0] });
      parts.push({ geo: box(8, 9, 4), color: stone, pos: [0, 15, 0] });
      parts.push({ geo: ball(2.4, 1), color: stone, pos: [0, 22, 0] });
      for (const x of [-5.4, 5.4]) parts.push({ geo: cyl(1, 1.2, 9), color: stone, pos: [x, 14.5, 0.6], rot: [0, 0, x * 0.02] });
      parts.push({ geo: box(0.8, 22, 1.6), color: 0xc8cdd4, pos: [0, 13, 3.4] });
      parts.push({ geo: box(5, 0.9, 1.8), color: 0xf2c75c, pos: [0, 19, 3.4] });
      colliders.push({ x: 0, z: 0, r: 6.5 });
      break;
    case "crystalspire":
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9, d = i ? 4 + rng() * 5 : 0, h = i ? 6 + rng() * 10 : 36;
        parts.push({ geo: cyl(0.3, i ? 1.3 : 3.6, h, 6), color: [0x8fe9ff, 0xc59bff, 0x78a8ff][i % 3], pos: [Math.cos(a) * d, h / 2, Math.sin(a) * d], rot: [Math.sin(a) * d * 0.04, 0, -Math.cos(a) * d * 0.04] });
      }
      colliders.push({ x: 0, z: 0, r: 4.5 });
      break;
    case "ribcage":
      for (let i = 0; i < 7; i++) {
        const r = 11 - Math.abs(i - 3) * 1.6;
        parts.push({ geo: new THREE.TorusGeometry(r, 0.65, 5, 12, Math.PI * 0.82), color: 0xefe6cf, pos: [0, 0.2, -18 + i * 6], rot: [0, 0, 0.28] });
        colliders.push({ x: -r, z: -18 + i * 6, r: 0.9 });
      }
      parts.push({ geo: ball(4.5, 1), color: 0xefe6cf, pos: [0, 2.5, 27], scale: [1, 0.8, 1.5] });
      parts.push({ geo: cyl(0.8, 0.8, 44, 6), color: 0xe6dcc2, pos: [0, 0.6, 0], rot: [Math.PI / 2, 0, 0] });
      colliders.push({ x: 0, z: 27, r: 5 });
      break;
    case "stones":
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2, x = Math.cos(a) * 9, z = Math.sin(a) * 9;
        parts.push({ geo: box(1.8, 5 + rng() * 2, 1), color: stone, pos: [x, 2.8, z], rot: [0, -a, rng() * 0.12 - 0.06] });
        windows.push({ geo: ball(0.18, 0), color: 0xffffff, pos: [x * 0.92, 3.4, z * 0.92] });
        colliders.push({ x, z, r: 1.1 });
      }
      parts.push({ geo: cyl(2, 2.4, 1, 8), color: dark, pos: [0, 0.5, 0] });
      break;
  }
  finish(parts, windows, group);
  return { group, colliders, animated };
}

export function buildDungeonEntrance(loc: WorldLocation): Structure {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const windows: Part[] = [];
  const rng = makeRng(hashString(loc.id));
  const stone = loc.dungeonType === "temple" ? 0xd9b57a : loc.dungeonType === "arcane" ? 0x9a8fd0 : loc.dungeonType === "nest" ? 0x6d5b48 : 0x8e8a82;
  for (const x of [-3.2, 3.2]) parts.push({ geo: box(1.8, 6, 2), color: stone, pos: [x, 3, 0] });
  parts.push({ geo: box(9, 1.6, 2.4), color: stone, pos: [0, 6.6, 0] });
  parts.push({ geo: box(4.6, 5.8, 0.4), color: 0x14101c, pos: [0, 2.9, -0.6] });
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2, d = 6 + rng() * 9;
    const x = Math.cos(a) * d, z = Math.sin(a) * d - 3;
    if (z > 0 && Math.abs(x) < 5) continue;
    parts.push({ geo: i % 2 ? box(1.4, 1 + rng() * 3, 1.4) : ball(1 + rng(), 0), color: stone, pos: [x, 0.6, z], rot: [rng() * 0.3, rng() * 3, rng() * 0.3] });
  }
  for (const x of [-5, 5]) {
    parts.push({ geo: cyl(0.2, 0.3, 2.6), color: 0x544438, pos: [x, 1.3, 2.4] });
    windows.push({ geo: ball(0.45, 0), color: 0xffffff, pos: [x, 3, 2.4] });
  }
  finish(parts, windows, group);
  return { group, colliders: [{ x: -3.2, z: 0, r: 1.3 }, { x: 3.2, z: 0, r: 1.3 }, { x: 0, z: -1.4, r: 2.3 }], animated: [] };
}

export function buildArena(loc: WorldLocation): Structure {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const colliders: Collider[] = [];
  const rng = makeRng(hashString(loc.id));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.2;
    const x = Math.cos(a) * loc.radius, z = Math.sin(a) * loc.radius;
    const h = 4 + rng() * 9;
    parts.push({ geo: cyl(0.6, 1.7, h, 5), color: 0x5d566b, pos: [x, h / 2, z], rot: [Math.sin(a) * 0.12, rng(), -Math.cos(a) * 0.12] });
    colliders.push({ x, z, r: 1.5 });
  }
  finish(parts, [], group);
  return { group, colliders, animated: [] };
}

export function buildSkyIsland(island: SkyIsland): THREE.Group {
  const group = new THREE.Group();
  const rng = makeRng(Math.floor(island.x * 7 + island.z));
  const r = island.r;
  const parts: Part[] = [
    { geo: cyl(r, r * 0.94, 3, 14), color: 0x8ee0a8, pos: [0, -1.5, 0] },
    { geo: cyl(r * 0.94, r * 0.5, r * 0.45, 11), color: 0x9d8f9f, pos: [0, -3 - r * 0.22, 0] },
    { geo: cone(r * 0.5, r * 0.8, 9), color: 0x7f7388, pos: [0, -3 - r * 0.45 - r * 0.4, 0], rot: [Math.PI, 0, 0] },
  ];
  for (let i = 0; i < 6; i++) {
    const a = rng() * Math.PI * 2, d = rng() * r * 0.75;
    parts.push({ geo: cyl(0.3, 0.5, 4), color: 0x6b4a40, pos: [Math.cos(a) * d, 2, Math.sin(a) * d] });
    parts.push({ geo: ball(2.3, 1), color: i % 2 ? 0xffb3d1 : 0x9be38a, pos: [Math.cos(a) * d, 5, Math.sin(a) * d], scale: [1, 0.75, 1] });
  }
  for (let i = 0; i < 4; i++) parts.push({ geo: new THREE.OctahedronGeometry(1 + rng() * 2), color: 0x8fe9ff, pos: [(rng() - 0.5) * r, -r * 0.5 - rng() * 8, (rng() - 0.5) * r] });
  finish(parts, [], group);
  return group;
}
