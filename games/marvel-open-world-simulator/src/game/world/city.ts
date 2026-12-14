// Open-world city: districts, instanced buildings, collision, destruction, traffic, civilians, collectibles, underground
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CELL, GRID, HALF, ROAD, COAST_Z, UG, districtAtCell, districtAt, type DistrictId } from '../config';
import type { FX } from '../core/fx';
import type { AudioSys } from '../core/audio';
import type { Preset } from '../config';

export interface Box { minX: number; maxX: number; minZ: number; maxZ: number; minY: number; maxY: number; b?: Building }
export interface Building {
  box: Box; x: number; z: number; w: number; d: number; baseH: number; h: number; targetH: number; hp: number; maxHp: number;
  mesh: THREE.InstancedMesh; idx: number; color: THREE.Color; collapsed: boolean; sections: number; chunk: number; district: DistrictId; details: number[]; cyl: boolean;
}
export interface Prop { type: number; x: number; y: number; z: number; r: number; hp: number; alive: boolean; idx: number; rot: number; explosive: boolean }
export type CarMode = 'drive' | 'tumble' | 'wreck' | 'held';
export type CarKind = 'car' | 'taxi' | 'sports' | 'bus' | 'truck' | 'moto' | 'police';
export const CAR_KINDS: CarKind[] = ['car', 'taxi', 'sports', 'bus', 'truck', 'moto', 'police'];
export interface Car {
  pos: THREE.Vector3; vel: THREE.Vector3; yaw: number; spin: number; mode: CarMode; hp: number; maxHp: number;
  axis: 0 | 1; dir: number; lane: number; speed: number; base: number; idx: number; color: THREE.Color; thrown: boolean; timer: number; exploded: boolean; hitCool: number;
  kind: CarKind; size: number; gx?: number; gz?: number;
}
export interface Collectible { id: string; pos: THREE.Vector3; got: boolean; idx: number }
export interface Hatch { id: string; pos: THREE.Vector3; dest: THREE.Vector3; label: string; ring: THREE.Mesh }
export interface SpawnPoint { id: string; x: number; z: number; y: number; comp: string[]; district: DistrictId; patrol: boolean }
export interface Landmark { id: string; name: string; x: number; z: number; district: DistrictId }

function rngFn(seed: number) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Object.assign(f, { r: (lo: number, hi: number) => lo + f() * (hi - lo), pick: <T,>(a: T[]) => a[Math.floor(f() * a.length)], c: (p: number) => f() < p });
}
const cellX = (gx: number) => -HALF + gx * CELL;
export const blockCenter = (gx: number, gz: number): [number, number] => [cellX(gx) + ROAD + (CELL - ROAD) / 2, cellX(gz) + ROAD + (CELL - ROAD) / 2];
export const roadCenter = (i: number) => cellX(i) + ROAD / 2;

const PAL: Record<string, number[]> = {
  downtown: [0x6b8fb8, 0x7d9cc4, 0x8aa0b8, 0x587aa0, 0x9ab4cc, 0x4a6890, 0xb8a8c8],
  financial: [0x3a5f88, 0x4a7098, 0x2f4a68, 0x4c7ea0, 0x2a4058, 0xd2aa50, 0x5a88a8],
  residential: [0xf0cfa0, 0xe0a890, 0xd0dca8, 0xbcd0e4, 0xe8bcb4, 0xf8e8c0, 0xa8c4b0],
  industrial: [0x9a9a9a, 0xa88468, 0x7a8a98, 0xb8a888, 0x8a7a6a, 0xc07050],
  military: [0x66744e, 0x727d5a, 0x56644e, 0x82826a],
  waterfront: [0xc8603c, 0x5078a0, 0xd2aa50, 0x6a9a88, 0xe0d8c8],
};

const CELLG = 30;
const ck = (ix: number, iz: number) => (ix + 300) * 1000 + (iz + 300);
const CAR_HIT_R2 = 5.5;
const CAR_HIT_R = Math.sqrt(CAR_HIT_R2);

export class City {
  group = new THREE.Group();
  boxes: Box[] = [];
  grid = new Map<number, Box[]>();
  buildings: Building[] = [];
  chunks: { boxes: THREE.InstancedMesh; cyls: THREE.InstancedMesh; detail: THREE.InstancedMesh; cx: number; cz: number; center: THREE.Vector3 }[] = [];
  props: Prop[] = []; propGrid = new Map<number, Prop[]>(); propMeshes: THREE.InstancedMesh[][] = []; propTypes: PropType[] = [];
  cars: Car[] = []; carGrid = new Map<number, Car[]>(); carMeshes!: { body: THREE.InstancedMesh; cabin: THREE.InstancedMesh; lights: THREE.InstancedMesh };
  civs: { x: number; z: number; axis: number; dir: number; base: number; speed: number; flee: number; fx: number; fz: number; hp: number; dead: boolean; deathT: number; lastEvent: number }[] = [];
  private damageEvent = 0;
  /** Unique token for one logical damage event; all overlapping calls must share it. */
  nextEvent() { return ++this.damageEvent; }
  onCivilianHurt: ((pos: THREE.Vector3, killed: boolean) => void) | null = null;
  civMeshes!: { body: THREE.InstancedMesh; head: THREE.InstancedMesh };
  collectibles: Collectible[] = []; collMesh!: THREE.InstancedMesh;
  hatches: Hatch[] = [];
  planes: { g: THREE.Group; a: number; r: number; y: number; sp: number; lights: THREE.MeshBasicMaterial[] }[] = [];
  nightGlow: { mat: THREE.MeshBasicMaterial; base: THREE.Color }[] = [];
  spawns: SpawnPoint[] = [];
  landmarks: Landmark[] = [];
  animating: Building[] = [];
  uNight = { value: 0 };
  water!: THREE.Mesh; waterTex!: THREE.CanvasTexture;
  lampHeads!: THREE.MeshBasicMaterial;
  blockers: THREE.Vector3[] = [];
  onDestroy: ((kind: string, pos: THREE.Vector3) => void) | null = null;
  fx!: FX; audio!: AudioSys;
  preset!: Preset;
  tmpM = new THREE.Matrix4(); tmpQ = new THREE.Quaternion(); tmpV = new THREE.Vector3(); tmpS = new THREE.Vector3(); tmpE = new THREE.Euler();
  colCol = new THREE.Color();
  time = 0;
  ugBoxes: THREE.Mesh[] = [];
  private res = { ground: false, gy: 0, wall: false, nx: 0, nz: 0, ceil: false };
  private chainDepth = 0;

  constructor(fx: FX, audio: AudioSys, preset: Preset) { this.fx = fx; this.audio = audio; this.preset = preset; fx.floorFn = (x, y, z) => { const g = this.groundAt(x, z, y + 1); return isFinite(g) ? g : 0; }; }

  // ------------------------------------------------------------ grid
  private addBox(b: Box) {
    this.boxes.push(b);
    const x0 = Math.floor(b.minX / CELLG), x1 = Math.floor(b.maxX / CELLG), z0 = Math.floor(b.minZ / CELLG), z1 = Math.floor(b.maxZ / CELLG);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) { const k = ck(ix, iz); let a = this.grid.get(k); if (!a) { a = []; this.grid.set(k, a); } a.push(b); }
  }
  private near(x: number, z: number, r: number, out: Box[]) {
    out.length = 0;
    const x0 = Math.floor((x - r) / CELLG), x1 = Math.floor((x + r) / CELLG), z0 = Math.floor((z - r) / CELLG), z1 = Math.floor((z + r) / CELLG);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) { const a = this.grid.get(ck(ix, iz)); if (a) for (const b of a) if (!out.includes(b)) out.push(b); }
    return out;
  }
  private _nb: Box[] = [];
  /** Keep one grid cell per car; move membership only when the car crosses a cell boundary. */
  private indexCar(c: Car) {
    const gx = Math.floor(c.pos.x / CELLG), gz = Math.floor(c.pos.z / CELLG);
    if (c.gx === gx && c.gz === gz) return;
    if (c.gx !== undefined && c.gz !== undefined) {
      const old = this.carGrid.get(ck(c.gx, c.gz));
      if (old) { const i = old.indexOf(c); if (i >= 0) old.splice(i, 1); }
    }
    const key = ck(gx, gz);
    let bucket = this.carGrid.get(key);
    if (!bucket) { bucket = []; this.carGrid.set(key, bucket); }
    bucket.push(c);
    c.gx = gx; c.gz = gz;
  }
  boxesNear(x: number, z: number, r: number): Box[] { return this.near(x, z, r, []).slice(); }

  baseGround(x: number, z: number): number {
    if (x > 800) return -Infinity;
    if (z > COAST_Z) return -0.6;
    return 0;
  }
  groundAt(x: number, z: number, yRef: number): number {
    let g = this.baseGround(x, z);
    for (const b of this.near(x, z, 0.5, this._nb)) {
      if (x >= b.minX - 0.25 && x <= b.maxX + 0.25 && z >= b.minZ - 0.25 && z <= b.maxZ + 0.25 && b.maxY <= yRef && b.maxY > g) g = b.maxY;
    }
    return g;
  }
  /** Resolve a vertical capsule against world boxes. Mutates p. */
  resolve(p: THREE.Vector3, r: number, h: number, vy: number) {
    const R = this.res; R.ground = false; R.wall = false; R.ceil = false; R.nx = 0; R.nz = 0;
    for (const b of this.near(p.x, p.z, r + 0.5, this._nb)) {
      if (p.y >= b.maxY - 0.4) continue;
      if (p.y + h <= b.minY + 0.05) continue;
      const cx = Math.max(b.minX, Math.min(b.maxX, p.x)), cz = Math.max(b.minZ, Math.min(b.maxZ, p.z));
      const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
      // ceiling hit from below
      if (vy > 0 && b.minY > p.y + h * 0.4 && d2 < r * r * 0.5 && p.y + h > b.minY) { p.y = b.minY - h - 0.01; R.ceil = true; continue; }
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), push = r - d; p.x += (dx / d) * push; p.z += (dz / d) * push; R.nx = dx / d; R.nz = dz / d; }
      else {
        const l = p.x - b.minX, rr = b.maxX - p.x, t = p.z - b.minZ, bt = b.maxZ - p.z, m = Math.min(l, rr, t, bt);
        if (m === l) { p.x = b.minX - r; R.nx = -1; R.nz = 0; } else if (m === rr) { p.x = b.maxX + r; R.nx = 1; R.nz = 0; } else if (m === t) { p.z = b.minZ - r; R.nx = 0; R.nz = -1; } else { p.z = b.maxZ + r; R.nx = 0; R.nz = 1; }
      }
      R.wall = true;
    }
    const gy = this.groundAt(p.x, p.z, p.y + 0.55);
    R.gy = gy;
    if (vy <= 0.01 && p.y <= gy + 0.03) { p.y = gy; R.ground = true; }
    return R;
  }
  inBox(x: number, y: number, z: number): Box | null {
    for (const b of this.near(x, z, 0.1, this._nb)) if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && y >= b.minY && y <= b.maxY) return b;
    return null;
  }
  /** Fraction of the segment that is free of boxes (for camera collision) */
  clearFraction(a: THREE.Vector3, b: THREE.Vector3): number {
    const d = a.distanceTo(b); const n = Math.max(2, Math.ceil(d / 0.8));
    for (let i = 1; i <= n; i++) {
      const t = i / n; const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t;
      if (this.inBox(x, y, z) || (y < this.baseGround(x, z) + 0.25 && isFinite(this.baseGround(x, z)))) return Math.max(0, (i - 1) / n);
    }
    return 1;
  }
  raycast(o: THREE.Vector3, dir: THREE.Vector3, maxD: number, step = 1.0): { dist: number; kind: string; box?: Box; prop?: Prop; car?: Car; point: THREE.Vector3; normal: THREE.Vector3 } | null {
    const p = this.tmpV;
    let prev = 0;
    for (let t = step; t <= maxD; t += step) {
      p.copy(o).addScaledVector(dir, t);
      const bx = this.inBox(p.x, p.y, p.z);
      if (bx) {
        const pt = o.clone().addScaledVector(dir, (t + prev) / 2);
        const n = new THREE.Vector3();
        const dl = [pt.x - bx.minX, bx.maxX - pt.x, pt.z - bx.minZ, bx.maxZ - pt.z, bx.maxY - pt.y];
        const m = Math.min(...dl); const i = dl.indexOf(m);
        if (i === 0) n.set(-1, 0, 0); else if (i === 1) n.set(1, 0, 0); else if (i === 2) n.set(0, 0, -1); else if (i === 3) n.set(0, 0, 1); else n.set(0, 1, 0);
        return { dist: t, kind: 'building', box: bx, point: pt, normal: n };
      }
      const gy = this.baseGround(p.x, p.z);
      if (isFinite(gy) && p.y <= gy) return { dist: t, kind: 'ground', point: o.clone().addScaledVector(dir, t - step * 0.5).setY(Math.max(gy, 0.02)), normal: new THREE.Vector3(0, 1, 0) };
      const pr = this.propAt(p, 0.6); if (pr) return { dist: t, kind: 'prop', prop: pr, point: p.clone(), normal: new THREE.Vector3(0, 1, 0) };
      const cx0 = Math.floor((p.x - CAR_HIT_R) / CELLG), cx1 = Math.floor((p.x + CAR_HIT_R) / CELLG);
      const cz0 = Math.floor((p.z - CAR_HIT_R) / CELLG), cz1 = Math.floor((p.z + CAR_HIT_R) / CELLG);
      for (let ax = cx0; ax <= cx1; ax++) for (let az = cz0; az <= cz1; az++) {
        const bucket = this.carGrid.get(ck(ax, az));
        if (!bucket) continue;
        for (const c of bucket) if (c.idx < this.preset.traffic && c.mode !== 'held' && c.pos.distanceToSquared(p) < CAR_HIT_R2) return { dist: t, kind: 'car', car: c, point: p.clone(), normal: new THREE.Vector3(0, 1, 0) };
      }
      prev = t;
    }
    return null;
  }
  propAt(p: THREE.Vector3, pad: number): Prop | null {
    const a = this.propGrid.get(ck(Math.floor(p.x / CELLG), Math.floor(p.z / CELLG)));
    if (a) for (const pr of a) if (pr.alive && Math.abs(p.x - pr.x) < pr.r + pad && Math.abs(p.z - pr.z) < pr.r + pad && p.y > pr.y - 0.2 && p.y < pr.y + 7) return pr;
    return null;
  }

  // ------------------------------------------------------------ build
  build(onProgress?: (f: number) => void) {
    const rng = rngFn(1337);
    this.buildGround();
    onProgress?.(0.1);
    // raw buildings
    type Raw = { x: number; z: number; w: number; d: number; h: number; color: number; district: DistrictId; cyl: boolean; roof: boolean; antenna: boolean; solid: boolean };
    const raws: Raw[] = [];
    const trees: { x: number; z: number; s: number }[] = [];
    const pads: { x: number; z: number; color: number; w: number; d: number }[] = [];
    const propReq: { type: number; x: number; z: number; y: number }[] = [];
    const walls: Box[] = [];
    const wallVis: { x: number; z: number; w: number; d: number; h: number; color: number }[] = [];
    const add = (x: number, z: number, w: number, d: number, h: number, district: DistrictId, o: Partial<Raw> = {}) =>
      raws.push({ x, z, w, d, h, color: o.color ?? rng.pick(PAL[district] || PAL.downtown), district, cyl: !!o.cyl, roof: o.roof ?? true, antenna: o.antenna ?? false, solid: true });
    const wallAdd = (x: number, z: number, w: number, d: number, h: number, color = 0x777a6e) => { wallVis.push({ x, z, w, d, h, color }); walls.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, minY: 0, maxY: h }); };

    for (let gz = 0; gz < GRID; gz++) {
      for (let gx = 0; gx < GRID; gx++) {
        if (gz >= 14) continue;
        const dist = districtAtCell(gx, gz);
        const [cx, cz] = blockCenter(gx, gz);
        const x0 = cx - 33, z0 = cz - 33; // usable 66x66
        const center = Math.hypot(gx - 8, gz - 5.5);
        const r = rngFn(gx * 977 + gz * 131 + 7);
        if (dist === 'downtown') {
          pads.push({ x: cx, z: cz, color: 0x9a9ca6, w: 72, d: 72 });
          const mode = r();
          const tall = Math.max(0.3, 1.2 - center * 0.12);
          if (mode < 0.35) add(cx, cz, r.r(40, 54), r.r(40, 54), r.r(60, 150) * tall + 20, dist, { antenna: r.c(0.5) });
          else if (mode < 0.8) { for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) if (r.c(0.9)) add(x0 + 17 + i * 33, z0 + 17 + j * 33, r.r(20, 28), r.r(20, 28), r.r(26, 100) * tall + 10, dist, { antenna: r.c(0.25) }); }
          else { add(cx - 16, cz, r.r(22, 28), r.r(40, 56), r.r(40, 110) * tall + 14, dist); trees.push({ x: cx + 20, z: cz - 10, s: 1 }, { x: cx + 24, z: cz + 14, s: 1.2 }); propReq.push({ type: 1, x: cx + 18, z: cz, y: 0 }, { type: 1, x: cx + 22, z: cz + 8, y: 0 }); }
        } else if (dist === 'financial') {
          pads.push({ x: cx, z: cz, color: 0x8a8e9a, w: 72, d: 72 });
          const m = r();
          if (m < 0.55) add(cx, cz, r.r(34, 48), r.r(34, 48), r.r(110, 220), dist, { antenna: true });
          else if (m < 0.85) { add(cx - 16, cz - 16, 26, 26, r.r(70, 150), dist, { antenna: r.c(0.4) }); add(cx + 17, cz + 15, 28, 30, r.r(60, 130), dist); }
          else { trees.push({ x: cx - 14, z: cz, s: 1.3 }, { x: cx + 14, z: cz, s: 1.3 }, { x: cx, z: cz + 14, s: 1.2 }); add(cx, cz - 22, 56, 16, 30, dist); propReq.push({ type: 1, x: cx, z: cz + 4, y: 0 }); }
        } else if (dist === 'residential') {
          const park = r.c(0.22) || (gz < 2);
          pads.push({ x: cx, z: cz, color: park ? 0x58b455 : 0xa5a79a, w: 72, d: 72 });
          if (park) {
            for (let i = 0; i < 9; i++) trees.push({ x: cx + r.r(-30, 30), z: cz + r.r(-30, 30), s: r.r(0.8, 1.5) });
            for (let i = 0; i < 3; i++) propReq.push({ type: 1, x: cx + r.r(-20, 20), z: cz + r.r(-20, 20), y: 0 });
            if (r.c(0.4)) add(cx, cz, 10, 10, 4, dist, { color: 0xd8d0c0, roof: false });
          } else if (r.c(0.3)) {
            add(cx - 17, cz, 26, 30, r.r(20, 36), dist); add(cx + 18, cz, 22, 26, r.r(14, 28), dist);
          } else {
            for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { if (r.c(0.9)) add(x0 + 16 + i * 33, z0 + 16 + j * 33, r.r(14, 20), r.r(14, 20), r.r(6, 11), dist); if (r.c(0.5)) trees.push({ x: x0 + 16 + i * 33 + r.r(-9, 9), z: z0 + 28 + j * 33, s: 1 }); }
          }
        } else if (dist === 'industrial') {
          pads.push({ x: cx, z: cz, color: 0x7d7f84, w: 72, d: 72 });
          const m = r();
          if (m < 0.4) { add(cx - 8, cz - 14, r.r(46, 58), r.r(26, 32), r.r(11, 16), dist); add(cx, cz + 20, r.r(40, 52), r.r(18, 24), r.r(9, 13), dist); }
          else if (m < 0.7) { add(cx - 16, cz - 12, 30, 30, 15, dist); add(cx - 22, cz + 22, 6, 6, r.r(38, 56), dist, { cyl: true, color: 0x8a6a5a, roof: false }); add(cx - 10, cz + 22, 6, 6, r.r(32, 48), dist, { cyl: true, color: 0x8a6a5a, roof: false }); add(cx + 16, cz + 10, 16, 16, 12, dist, { cyl: true, color: 0xb0b4b8, roof: false }); add(cx + 22, cz - 18, 14, 14, 10, dist, { cyl: true, color: 0xc8b090, roof: false }); }
          else { add(cx, cz, 44, 40, 20, dist, { color: 0x6a7480 }); add(cx + 27, cz + 24, 8, 8, 24, dist, { cyl: true, color: 0xb0b4b8, roof: false }); }
          for (let i = 0; i < 4; i++) propReq.push({ type: rng() < 0.5 ? 3 : 4, x: x0 + r.r(2, 64), z: z0 + 66 + r.r(-2, 1), y: 0 });
        } else if (dist === 'military') {
          pads.push({ x: cx, z: cz, color: 0x6a7258, w: 72, d: 72 });
          const base = (gx + gz) % 2 === 0;
          if (base) {
            const W = 33; const gap = 7;
            wallAdd(cx, cz - W, 66, 2, 5); wallAdd(cx, cz + W, 66, 2, 5);
            wallAdd(cx - W, cz - (W + gap) / 2 - 1, 2, W - gap, 5); wallAdd(cx - W, cz + (W + gap) / 2 + 1, 2, W - gap, 5);
            wallAdd(cx + W, cz - (W + gap) / 2 - 1, 2, W - gap, 5); wallAdd(cx + W, cz + (W + gap) / 2 + 1, 2, W - gap, 5);
            add(cx - 14, cz - 12, 22, 16, 9, dist); add(cx + 14, cz + 12, 18, 18, 8, dist, { color: 0x56644e });
            add(cx + 24, cz - 24, 5, 5, 16, dist, { color: 0x8a8a7a });
            add(cx - 24, cz + 24, 5, 5, 16, dist, { color: 0x8a8a7a });
            propReq.push({ type: 3, x: cx - 22, z: cz + 6, y: 0 }, { type: 4, x: cx + 4, z: cz - 6, y: 0 }, { type: 3, x: cx + 8, z: cz + 28, y: 0 });
            this.spawns.push({ id: `sp-mb${gx}-${gz}`, x: cx, z: cz + 3, y: 0, comp: ['soldier', 'soldier', 'soldier', 'heavy'], district: dist, patrol: false });
          } else {
            add(cx, cz - 16, 52, 24, 12, dist, { color: 0x727d5a });
            propReq.push({ type: 3, x: cx - 20, z: cz + 14, y: 0 }, { type: 3, x: cx - 17, z: cz + 14, y: 0 }, { type: 4, x: cx + 10, z: cz + 22, y: 0 }, { type: 3, x: cx + 22, z: cz + 12, y: 0 });
          }
        } else if (dist === 'waterfront') {
          pads.push({ x: cx, z: cz - 20, color: 0x8a8c8e, w: 72, d: 30 });
          add(cx - 18, 478, r.r(22, 30), 20, r.r(8, 13), dist); if (r.c(0.8)) add(cx + 18, 478, r.r(18, 28), 20, r.r(7, 12), dist);
          for (let i = 0; i < 4; i++) propReq.push({ type: i % 2 ? 3 : 5, x: cx + r.r(-30, 30), z: 493 + r.r(-3, 0), y: 0 });
          // piers
          if (gx % 2 === 0 && gx > 0) {
            const px = cx; const pier: Box = { minX: px - 4, maxX: px + 4, minZ: COAST_Z - 4, maxZ: COAST_Z + 70, minY: -3, maxY: 0.35 };
            walls.push(pier); wallVis.push({ x: px, z: COAST_Z + 33, w: 8, d: 74, h: 0.35, color: 0x8a6a48 });
            if (gx % 4 === 0) { // crane
              add(px + 9, COAST_Z + 6, 4, 4, 34, dist, { color: 0xd04a2a, roof: false });
              wallAdd(px + 9, COAST_Z + 20, 3, 34, 0.1, 0xd04a2a); walls.pop(); wallVis.pop();
            }
            for (let k = 0; k < 3; k++) propReq.push({ type: 3, x: px + r.r(-2, 2), z: COAST_Z + 10 + k * 18, y: 0.35 });
          }
        }
      }
    }
    // harbor causeway and bridge
    for (let i = 0; i < 10; i++) { const bx: Box = { minX: -6, maxX: 6, minZ: COAST_Z + i * 3, maxZ: COAST_Z + i * 3 + 3, minY: -3, maxY: 0.5 * (i + 1) }; walls.push(bx); wallVis.push({ x: 0, z: bx.minZ + 1.5, w: 12, d: 3, h: bx.maxY, color: 0x9a9a9e }); }
    walls.push({ minX: -6, maxX: 6, minZ: COAST_Z + 30, maxZ: 640, minY: -3, maxY: 5 }); wallVis.push({ x: 0, z: (COAST_Z + 30 + 640) / 2, w: 12, d: 640 - COAST_Z - 30, h: 5, color: 0x8a8e96 });
    walls.push({ minX: -700, maxX: 700, minZ: 622, maxZ: 636, minY: 3.5, maxY: 5.2 }); wallVis.push({ x: 0, z: 629, w: 1400, d: 14, h: 5.2, color: 0x9a9ea8 });
    for (let x = -650; x <= 650; x += 130) { walls.push({ minX: x - 3, maxX: x + 3, minZ: 624, maxZ: 634, minY: -3, maxY: 46 }); wallVis.push({ x, z: 629, w: 6, d: 10, h: 46, color: 0xc84a3a }); }

    // ---------------- instantiate buildings by chunk
    const CH = 8, chunkSize = (CELL * GRID) / CH;
    const chunkKey = (x: number, z: number) => Math.max(0, Math.min(CH - 1, Math.floor((x + HALF) / chunkSize))) + Math.max(0, Math.min(CH - 1, Math.floor((z + HALF) / chunkSize))) * CH;
    const buckets: Raw[][] = Array.from({ length: CH * CH }, () => []);
    for (const rw of raws) buckets[chunkKey(rw.x, rw.z)].push(rw);
    const bGeo = new THREE.BoxGeometry(1, 1, 1); bGeo.translate(0, 0.5, 0);
    const cGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 14); cGeo.translate(0, 0.5, 0);
    const bMat = this.buildingMaterial();
    const cMat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.2 });
    const dMat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
    const m4 = this.tmpM, q = this.tmpQ, v = this.tmpV, s = this.tmpS;
    buckets.forEach((list, ci) => {
      const nb = list.filter((x) => !x.cyl).length, nc = list.length - nb;
      const boxes = new THREE.InstancedMesh(bGeo, bMat, Math.max(1, nb)); boxes.count = nb;
      const cyls = new THREE.InstancedMesh(cGeo, cMat, Math.max(1, nc)); cyls.count = nc;
      const detCount = list.length * 5 + 1;
      const detail = new THREE.InstancedMesh(bGeo, dMat, detCount); let dn = 0;
      let ib = 0, ic = 0;
      const rr = rngFn(ci * 31 + 5);
      for (const rw of list) {
        const mesh = rw.cyl ? cyls : boxes; const idx = rw.cyl ? ic++ : ib++;
        const col = new THREE.Color(rw.color); col.offsetHSL(rr.r(-0.01, 0.01), 0, rr.r(-0.05, 0.05));
        m4.compose(v.set(rw.x, 0, rw.z), q.identity(), s.set(rw.w, rw.h, rw.d)); mesh.setMatrixAt(idx, m4); mesh.setColorAt(idx, col);
        const box: Box = { minX: rw.x - rw.w / 2, maxX: rw.x + rw.w / 2, minZ: rw.z - rw.d / 2, maxZ: rw.z + rw.d / 2, minY: 0, maxY: rw.h };
        const hpv = 500 + rw.w * rw.d * 0.6 + rw.h * 14;
        const b: Building = { box, x: rw.x, z: rw.z, w: rw.w, d: rw.d, baseH: rw.h, h: rw.h, targetH: rw.h, hp: hpv, maxHp: hpv, mesh, idx, color: col, collapsed: false, sections: 0, chunk: ci, district: rw.district, details: [], cyl: rw.cyl };
        box.b = b; this.addBox(box); this.buildings.push(b);
        const addDetail = (x: number, y: number, z: number, w: number, h: number, d: number, c: number) => {
          if (dn >= detCount) return; m4.compose(v.set(x, y, z), q.identity(), s.set(w, h, d)); detail.setMatrixAt(dn, m4); detail.setColorAt(dn, this.colCol.setHex(c)); b.details.push(dn); dn++;
        };
        if (rw.roof && !rw.cyl) {
          if (rw.district === 'residential' && rw.h < 14) { addDetail(rw.x, rw.h, rw.z, rw.w + 1.4, 0.8, rw.d + 1.4, 0x8a4a3a); addDetail(rw.x + rw.w * 0.25, rw.h + 0.8, rw.z, rw.w * 0.5, 1.6, rw.d * 0.9, 0x9a5a44); addDetail(rw.x - rw.w * 0.3, rw.h + 0.8, rw.z + rw.d * 0.2, 1.2, 3, 1.2, 0x6a4a3a); }
          else {
            const n = 1 + Math.floor(rr() * 3);
            for (let k = 0; k < n; k++) addDetail(rw.x + rr.r(-rw.w, rw.w) * 0.3, rw.h, rw.z + rr.r(-rw.d, rw.d) * 0.3, rr.r(2, 4.5), rr.r(1.2, 2.6), rr.r(2, 4.5), 0x8a8f98);
            if (rw.antenna) { addDetail(rw.x, rw.h, rw.z, 0.5, rr.r(8, 20), 0.5, 0xcfd4dc); addDetail(rw.x, rw.h + 8, rw.z, 1.0, 0.8, 1.0, 0xff3030); }
          }
        }
      }
      boxes.instanceMatrix.needsUpdate = true; cyls.instanceMatrix.needsUpdate = true; detail.count = dn; detail.instanceMatrix.needsUpdate = true;
      if (boxes.instanceColor) boxes.instanceColor.needsUpdate = true;
      for (const m of [boxes, cyls, detail]) { m.castShadow = true; m.receiveShadow = true; m.computeBoundingSphere?.(); }
      const cx = ci % CH, cz = Math.floor(ci / CH);
      this.chunks.push({ boxes, cyls, detail, cx, cz, center: new THREE.Vector3(-HALF + (cx + 0.5) * chunkSize, 0, -HALF + (cz + 0.5) * chunkSize) });
      this.group.add(boxes, cyls, detail);
    });
    // walls / piers
    walls.forEach((w) => this.addBox(w));
    const wg = bGeo; const wm = new THREE.InstancedMesh(wg, new THREE.MeshStandardMaterial({ roughness: 0.85 }), wallVis.length + 1);
    wallVis.forEach((w, i) => { m4.compose(v.set(w.x, w.h < 1 ? -0.3 : 0, w.z), q.identity(), s.set(w.w, w.h < 1 ? w.h + 0.3 : w.h, w.d)); wm.setMatrixAt(i, m4); wm.setColorAt(i, this.colCol.setHex(w.color)); });
    wm.castShadow = true; wm.receiveShadow = true; this.group.add(wm);
    onProgress?.(0.4);

    // pads
    const padMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 1 }), pads.length);
    pads.forEach((p, i) => { m4.compose(v.set(p.x, 0.03, p.z), q.identity(), s.set(p.w, 1, p.d)); padMesh.setMatrixAt(i, m4); padMesh.setColorAt(i, this.colCol.setHex(p.color)); });
    padMesh.receiveShadow = true; this.group.add(padMesh);

    this.buildProps(rng, propReq, trees);
    this.buildLandmarksAndSpawns(rng);
    this.buildAttractions();
    this.buildAirTraffic();
    onProgress?.(0.6);
    this.buildTraffic(rng);
    this.buildCollectibles(rng);
    this.buildUnderground(rng);
    this.buildScenery();
    onProgress?.(1);
  }

  private buildingMaterial() {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.15 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uNight = this.uNight;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          mat4 imx = modelMatrix * instanceMatrix; vWP = (imx * vec4(position,1.0)).xyz; vWN = normalize(mat3(imx) * normal);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vWP; varying vec3 vWN; uniform float uNight;
          float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if (abs(vWN.y) < 0.5) {
            float u = abs(vWN.x) > 0.5 ? vWP.z : vWP.x;
            vec2 cell = vec2(u / 3.4, vWP.y / 3.8); vec2 f = fract(cell); vec2 id = floor(cell);
            float win = step(0.16, f.x) * step(f.x, 0.84) * step(0.22, f.y) * step(f.y, 0.8) * step(2.0, vWP.y);
            float lit = step(0.5, h21(id + floor(vWP.xz * 0.01)));
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.35 + vec3(0.12, 0.2, 0.3) * 0.55, win);
            totalEmissiveRadiance += win * lit * uNight * vec3(1.0, 0.86, 0.55) * 2.6;
            float strip = step(0.96, fract(vWP.y / 6.0)) * step(1.5, vWP.y) * (1.0 - step(0.5, abs(vWN.y)));
            totalEmissiveRadiance += strip * uNight * vec3(1.0, 0.45, 0.2) * 0.85;
          }`);
    };
    return mat;
  }

  private buildGround() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const c = cv.getContext('2d')!;
    const k = 512 / CELL; const rw = ROAD * k;
    c.fillStyle = '#8f9199'; c.fillRect(0, 0, 512, 512);
    c.fillStyle = '#2b2e36'; c.fillRect(0, 0, rw, 512); c.fillRect(0, 0, 512, rw);
    c.fillStyle = '#b4b6bd'; // curb
    c.fillRect(rw, 0, 5, 512); c.fillRect(0, rw, 512, 5);
    c.fillStyle = '#e8c53a';
    for (let y = rw + 10; y < 512; y += 28) c.fillRect(rw / 2 - 1.5, y, 3, 14);
    for (let x = rw + 10; x < 512; x += 28) c.fillRect(x, rw / 2 - 1.5, 14, 3);
    c.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 6; i++) { c.fillRect(4 + i * 16, rw + 2, 8, 12); c.fillRect(rw + 2, 4 + i * 16, 12, 8); }
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(0, rw / 2 - 20, rw, 1); c.fillRect(0, 0, 2, 512);
    const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4; tex.colorSpace = THREE.SRGBColorSpace;
    const depth = COAST_Z + HALF; const rv = depth / CELL;
    tex.repeat.set(GRID, rv); tex.offset.set(0, Math.ceil(rv) - rv);
    const g = new THREE.Mesh(new THREE.PlaneGeometry(CELL * GRID, depth), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
    g.rotation.x = -Math.PI / 2; g.position.set(0, 0, -HALF + depth / 2); g.receiveShadow = true; this.group.add(g);
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ color: 0x4a7a4a, roughness: 1 }));
    outer.rotation.x = -Math.PI / 2; outer.position.set(0, -0.12, 0); outer.receiveShadow = true; this.group.add(outer);
    // water
    const wc = document.createElement('canvas'); wc.width = wc.height = 256; const w = wc.getContext('2d')!;
    w.fillStyle = '#1a6fa8'; w.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 80; i++) { w.strokeStyle = `rgba(255,255,255,${0.04 + Math.random() * 0.1})`; w.lineWidth = 1 + Math.random() * 2; w.beginPath(); const y = Math.random() * 256, x = Math.random() * 256; w.moveTo(x, y); w.bezierCurveTo(x + 20, y - 6, x + 40, y + 6, x + 70, y); w.stroke(); }
    this.waterTex = new THREE.CanvasTexture(wc); this.waterTex.wrapS = this.waterTex.wrapT = THREE.RepeatWrapping; this.waterTex.repeat.set(60, 40); this.waterTex.colorSpace = THREE.SRGBColorSpace;
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(6000, 3000), new THREE.MeshStandardMaterial({ map: this.waterTex, roughness: 0.18, metalness: 0.35, color: 0xaadcff }));
    this.water.rotation.x = -Math.PI / 2; this.water.position.set(0, -0.6, COAST_Z + 1500); this.water.receiveShadow = true; this.group.add(this.water);
    const coast = new THREE.Mesh(new THREE.BoxGeometry(CELL * GRID + 40, 1.2, 3), new THREE.MeshStandardMaterial({ color: 0x777a80 })); coast.position.set(0, -0.2, COAST_Z + 0.5); this.group.add(coast);
  }

  private buildScenery() {
    const g = new THREE.ConeGeometry(1, 1, 7); const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x3a5a48, roughness: 1, flatShading: true }), 26);
    const r = rngFn(99);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2; if (Math.sin(a) > 0.55) { this.tmpM.makeScale(0, 0, 0); m.setMatrixAt(i, this.tmpM); continue; }
      const R = r.r(1150, 1450), s = r.r(180, 420);
      this.tmpM.compose(this.tmpV.set(Math.cos(a) * R, s * 0.35, Math.sin(a) * R), this.tmpQ.identity(), this.tmpS.set(s * 1.4, s, s * 1.4)); m.setMatrixAt(i, this.tmpM);
    }
    m.frustumCulled = false; this.group.add(m);
  }

  // ------------------------------------------------------------ props
  private buildProps(rng: ReturnType<typeof rngFn>, req: { type: number; x: number; z: number; y: number }[], trees: { x: number; z: number; s: number }[]) {
    const mat = (c: number, e = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, emissive: e });
    const cyl = (r: number, h: number, y = 0, seg = 8) => new THREE.CylinderGeometry(r, r, h, seg).translate(0, y + h / 2, 0);
    const box = (w: number, h: number, d: number, y = 0) => new THREE.BoxGeometry(w, h, d).translate(0, y + h / 2, 0);
    this.lampHeads = new THREE.MeshBasicMaterial({ color: 0xfff0b0 });
    this.propTypes = [
      { name: 'lamp', hp: 25, r: 0.5, parts: [{ geo: mergeGeometries([cyl(0.14, 7.2), box(0.2, 0.2, 1.6, 7)])!, mat: mat(0x3a3e48) }, { geo: box(0.5, 0.25, 0.9, 6.9).translate(0, 0, 0.9), mat: this.lampHeads }] },
      { name: 'bench', hp: 20, r: 1, parts: [{ geo: mergeGeometries([box(2, 0.12, 0.6, 0.5), box(2, 0.5, 0.1, 0.6).translate(0, 0, -0.3), box(0.1, 0.5, 0.5).translate(-0.9, 0, 0), box(0.1, 0.5, 0.5).translate(0.9, 0, 0)])!, mat: mat(0x8a5a32) }] },
      { name: 'hydrant', hp: 18, r: 0.4, parts: [{ geo: mergeGeometries([cyl(0.22, 0.8), cyl(0.3, 0.15, 0.55)])!, mat: mat(0xd82a2a) }] },
      { name: 'crate', hp: 30, r: 0.9, parts: [{ geo: box(1.5, 1.5, 1.5), mat: mat(0xa8793a) }] },
      { name: 'barrel', hp: 22, r: 0.55, explosive: true, parts: [{ geo: cyl(0.5, 1.2), mat: mat(0xc82a1c, 0x200404) }, { geo: cyl(0.52, 0.12, 0.5), mat: mat(0xffd23a) }] },
      { name: 'container', hp: 70, r: 2.3, parts: [{ geo: box(5.6, 2.6, 2.4), mat: mat(0x3a6ea8) }] },
      { name: 'bin', hp: 15, r: 0.5, parts: [{ geo: cyl(0.4, 0.95), mat: mat(0x3a7a52) }] },
    ];
    const types = this.propTypes;
    // lamps
    for (let i = 0; i < GRID; i++) {
      const rc = roadCenter(i);
      for (let t = -HALF + 20; t < COAST_Z - 10; t += 45) {
        req.push({ type: 0, x: rc + 10.5, z: t + (i % 3) * 7, y: 0 });
        if (t > -HALF + 20 && i <= 13) req.push({ type: 0, x: t + (i % 3) * 7, z: rc + 10.5, y: 0 });
      }
    }
    for (let i = 0; i < 120; i++) { // hydrants & bins on sidewalks
      const gi = Math.floor(rng() * GRID), t = rng.r(-HALF + 20, COAST_Z - 20);
      req.push({ type: rng() < 0.5 ? 2 : 6, x: roadCenter(gi) + 10.8, z: t, y: 0 });
    }
    const counts = types.map(() => 0);
    for (const q of req) counts[q.type]++;
    const meshes: THREE.InstancedMesh[][] = types.map((t, ti) => t.parts.map((p) => { const m = new THREE.InstancedMesh(p.geo, p.mat, Math.max(1, counts[ti]) + 80); m.castShadow = ti !== 0 || true; m.count = counts[ti]; m.frustumCulled = false; this.group.add(m); return m; }));
    this.propMeshes = meshes;
    const ci = types.map(() => 0);
    const m4 = this.tmpM;
    for (const q of req) {
      const t = types[q.type]; const idx = ci[q.type]++;
      const pr: Prop = { type: q.type, x: q.x, y: q.y, z: q.z, r: t.r, hp: t.hp, alive: true, idx, rot: rng.r(0, 6.28), explosive: !!t.explosive };
      this.props.push(pr);
      const k = ck(Math.floor(q.x / CELLG), Math.floor(q.z / CELLG)); let a = this.propGrid.get(k); if (!a) { a = []; this.propGrid.set(k, a); } a.push(pr);
      m4.compose(this.tmpV.set(q.x, q.y, q.z), this.tmpQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), q.type === 0 ? (Math.abs(q.x) % 2 < 1 ? Math.PI / 2 : 0) + (q.x > 0 ? 0 : Math.PI) : pr.rot), this.tmpS.set(1, 1, 1));
      for (const m of meshes[q.type]) { m.setMatrixAt(idx, m4); }
    }
    for (const arr of meshes) for (const m of arr) m.instanceMatrix.needsUpdate = true;
    // trees (static, decorative)
    const tg = mergeGeometries([cyl(0.35, 3, 0, 6), new THREE.ConeGeometry(2.2, 4, 7).translate(0, 5, 0), new THREE.ConeGeometry(1.7, 3.4, 7).translate(0, 7.2, 0)].map((g, i) => { const gg = g.toNonIndexed(); const n = gg.attributes.position.count; const c = new Float32Array(n * 3); const col = new THREE.Color(i === 0 ? 0x6a4a2a : i === 1 ? 0x2f9a4a : 0x3cb85a); for (let k = 0; k < n; k++) { c[k * 3] = col.r; c[k * 3 + 1] = col.g; c[k * 3 + 2] = col.b; } gg.setAttribute('color', new THREE.BufferAttribute(c, 3)); return gg; }))!;
    const tm = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), trees.length + 1);
    trees.forEach((t, i) => { m4.compose(this.tmpV.set(t.x, 0, t.z), this.tmpQ.identity(), this.tmpS.set(t.s, t.s * rng.r(0.9, 1.3), t.s)); tm.setMatrixAt(i, m4); });
    tm.count = trees.length; tm.castShadow = true; this.group.add(tm);
  }

  damageProp(pr: Prop, dmg: number, src = '') {
    if (!pr.alive) return;
    pr.hp -= dmg; if (pr.hp > 0) { this.fx.sparks(this.tmpV.set(pr.x, pr.y + 1, pr.z), 0xffdd88, 4, 5); return; }
    pr.alive = false;
    this.tmpM.makeScale(0, 0, 0); for (const m of this.propMeshes[pr.type]) { m.setMatrixAt(pr.idx, this.tmpM); m.instanceMatrix.needsUpdate = true; }
    const p = new THREE.Vector3(pr.x, pr.y + 0.6, pr.z);
    this.fx.debrisBurst(p, 6, pr.explosive ? 0xc82a1c : 0x8a6a3a, 6, 0.3, 3); this.fx.sparks(p, 0xffcc66, 8, 8);
    this.audio.play('hit', p, 0.8);
    this.onDestroy?.('prop', p);
    if (pr.explosive && this.chainDepth < 4) {
      this.chainDepth++; this.fx.explosion(p, 6); this.audio.play('explosion', p, 1);
      this.damageArea(p, 8, 90, { kind: 'explosive', force: 14, struct: 160, src });
      this.chainDepth--;
    }
  }

  // ------------------------------------------------------------ damage API
  damageArea(c: THREE.Vector3, radius: number, dmg: number, o: { kind?: string; force?: number; src?: string; struct?: number; event?: number } = {}): number {
    const ev = o.event ?? this.nextEvent();
    let n = 0;
    const struct = o.struct ?? dmg;
    // props
    const x0 = Math.floor((c.x - radius) / CELLG), x1 = Math.floor((c.x + radius) / CELLG), z0 = Math.floor((c.z - radius) / CELLG), z1 = Math.floor((c.z + radius) / CELLG);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const a = this.propGrid.get(ck(ix, iz)); if (!a) continue;
      for (const pr of a) { if (!pr.alive) continue; const d = Math.hypot(pr.x - c.x, pr.y - c.y, pr.z - c.z); if (d < radius + pr.r) { this.damageProp(pr, dmg * (1 - d / (radius + pr.r)) + 10, o.src); n++; } }
    }
    // cars
    for (const car of this.cars) {
      if (car.mode === 'held') continue;
      const d = car.pos.distanceTo(c); if (d > radius + 2.5) continue;
      const dir = this.tmpV.copy(car.pos).sub(c).setY(0.4).normalize();
      this.hurtCar(car, dmg * (1 - d / (radius + 3)) + 5, dir.clone(), (o.force ?? 0) * (1 - d / (radius + 3)), o.src); n++;
    }
    // buildings
    if (struct > 0) {
      for (const b of this.near(c.x, c.z, radius + 2, this._nb)) {
        if (!b.b || b.b.collapsed) continue;
        const cx = Math.max(b.minX, Math.min(b.maxX, c.x)), cz = Math.max(b.minZ, Math.min(b.maxZ, c.z)), cy = Math.max(b.minY, Math.min(b.maxY, c.y));
        const d = Math.hypot(cx - c.x, cy - c.y, cz - c.z);
        if (d > radius) continue;
        this.damageBuilding(b.b, struct * (1 - d / (radius + 0.01) * 0.6), this.tmpV.set(cx, cy, cz).clone());
        n++;
      }
    }
    // civilians panic and take damage from the blast
    this.scare(c, radius * 2.5 + 12);
    if (dmg > 0) this.hurtCivilians(c, radius + 1, Math.max(8, dmg * 0.55), o.src, ev);
    return n;
  }
  damageBuilding(b: Building, dmg: number, p?: THREE.Vector3) {
    if (b.collapsed) return;
    b.hp -= dmg;
    if (p && dmg > 8) { this.fx.glass(p, Math.min(14, 4 + dmg / 20)); if (dmg > 60) this.fx.debrisBurst(p, 4, b.color.getHex(), 6, 0.5, 3); this.audio.play('glass', p, 0.7); }
    const lost = Math.floor((b.maxHp - b.hp) / (b.maxHp * 0.2));
    while (b.sections < lost && !b.collapsed) { b.sections++; this.loseSection(b); }
  }
  private loseSection(b: Building) {
    const drop = Math.max(3.5, b.baseH * 0.2);
    let nh = b.h - drop; const minH = Math.max(2.5, b.baseH * 0.1);
    const top = new THREE.Vector3(b.x, Math.max(b.h, 1), b.z);
    if (nh <= Math.max(minH, b.baseH * 0.12)) { nh = minH; b.collapsed = true; }
    b.targetH = nh; b.box.maxY = Math.max(nh, minH);
    if (!this.animating.includes(b)) this.animating.push(b);
    for (const di of b.details) { this.tmpM.makeScale(0, 0, 0); this.chunks[b.chunk].detail.setMatrixAt(di, this.tmpM); }
    this.chunks[b.chunk].detail.instanceMatrix.needsUpdate = true;
    const dim = 1 - b.sections * 0.12; b.mesh.setColorAt(b.idx, this.colCol.copy(b.color).multiplyScalar(Math.max(0.35, dim))); if (b.mesh.instanceColor) b.mesh.instanceColor.needsUpdate = true;
    for (let i = 0; i < 3; i++) this.fx.debrisBurst(top.clone().add(new THREE.Vector3((Math.random() - 0.5) * b.w, 0, (Math.random() - 0.5) * b.d)), 6, b.color.getHex(), 9, 0.9, 3);
    this.fx.dust(top.clone().setY(Math.min(top.y, b.h * 0.7)), 10, Math.min(8, b.w * 0.25));
    this.fx.shakeAt(top, b.collapsed ? 0.8 : 0.4); this.audio.play('smash', top, b.collapsed ? 1.2 : 0.8);
    this.fx.explosion(top.clone().setY(Math.min(top.y, 30)).add(new THREE.Vector3(b.w * 0.3, 0, 0)), 3, 0xff9a40);
    this.onDestroy?.(b.collapsed ? 'collapse' : 'building', top);
    if (b.collapsed) { this.scare(top, 120); this.fx.groundRing(new THREE.Vector3(b.x, 0.2, b.z), Math.max(b.w, b.d) * 1.2, 0xbba88a, 1.0); }
  }

  // ------------------------------------------------------------ traffic
  // ------------------------------------------------------------ attractions & skyline landmarks
  private glow(color: number, strength = 1) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false });
    this.nightGlow.push({ mat, base: new THREE.Color(color).multiplyScalar(strength) });
    return mat;
  }
  private addBlock(x: number, y: number, z: number, w: number, h: number, d: number, color: number, glowColor?: number) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glowColor !== undefined ? this.glow(glowColor) : new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.15 }));
    m.position.set(x, y, z); m.castShadow = glowColor === undefined; m.receiveShadow = glowColor === undefined; this.group.add(m); return m;
  }
  private buildAttractions() {
    const P = (id: string, name: string, x: number, z: number, district: DistrictId) => this.landmarks.push({ id, name, x, z, district });
    const [mx, mz] = blockCenter(7, 6); P('mall', 'Grand Plaza Mall', mx, mz, 'downtown');
    const [cx, cz] = blockCenter(9, 4); P('concert', 'Neon Concert Arena', cx, cz, 'downtown');
    const [sx, sz] = blockCenter(3, 3); P('stadium', 'Metro Football Stadium', sx, sz, 'residential');
    const [schx, schz] = blockCenter(4, 6); P('school', 'Central High School', schx, schz, 'residential');
    const [px, pz] = blockCenter(5, 2); P('grandpark', 'Grand City Park', px, pz, 'residential');
    P('airport', 'Skyport International', 0, 690, 'waterfront');
    P('river', 'Silver River', -790, -100, 'residential');
    P('riverbridge', 'Silver River Bridge', -790, -100, 'residential');
    // --- mall: wide low complex with a glowing atrium
    this.addBlock(mx, 11, mz, 62, 22, 48, 0xc9b48c);
    this.addBlock(mx, 23, mz, 40, 4, 30, 0xe8ddc4);
    this.addBlock(mx, 15, mz + 24.2, 30, 6, 0.4, 0, 0xffcc55);
    for (let i = -2; i <= 2; i++) this.addBlock(mx + i * 11, 6, mz + 24.4, 1.2, 9, 0.5, 0, 0xffee99);
    // --- concert arena: circular bowl with glowing crown
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(30, 33, 19, 36, 1, true), new THREE.MeshStandardMaterial({ color: 0x38304e, roughness: 0.6, side: THREE.DoubleSide }));
    bowl.position.set(cx, 9.5, cz); bowl.scale.z = 0.82; this.group.add(bowl);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(30, 0.7, 8, 48), this.glow(0xff50c0, 1.4));
    crown.rotation.x = Math.PI / 2; crown.position.set(cx, 19, cz); crown.scale.y = 0.82; this.group.add(crown);
    this.addBlock(cx, 0.3, cz, 46, 0.6, 36, 0x3a7a4a);
    // --- football stadium: oval stands, floodlights and a pitch
    const stands = new THREE.Mesh(new THREE.CylinderGeometry(38, 42, 14, 40, 1, true), new THREE.MeshStandardMaterial({ color: 0x8a8f98, roughness: 0.8, side: THREE.DoubleSide }));
    stands.position.set(sx, 7, sz); stands.scale.z = 0.7; this.group.add(stands);
    this.addBlock(sx, 0.4, sz, 58, 0.8, 38, 0x3f8f4f);
    for (const a of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const lx = sx + a[0] * 42, lz = sz + a[1] * 30;
      this.addBlock(lx, 14, lz, 1, 28, 1, 0x9aa0aa); this.addBlock(lx, 28, lz, 5, 3, 2, 0, 0xffffcc);
    }
    // --- school
    this.addBlock(schx, 9, schz, 52, 18, 34, 0xd8c8a8);
    this.addBlock(schx, 19, schz, 14, 3, 10, 0xb8a888);
    for (let f = 0; f < 3; f++) for (let i = -3; i <= 3; i++) this.addBlock(schx + i * 7, 5 + f * 5, schz + 17.2, 3.4, 2.4, 0.4, 0, 0xffdd88);
    // --- park fountain and paths
    this.addBlock(px, 0.5, pz, 9, 1, 9, 0xb8b0a0);
    const fountain = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4, 1.2, 16), new THREE.MeshStandardMaterial({ color: 0x8ab8d8, roughness: 0.2, metalness: 0.3 }));
    fountain.position.set(px, 1.1, pz); this.group.add(fountain);
    // --- airport on the water: runway, terminal, hangars, tower
    this.addBlock(0, 0.4, 690, 560, 0.8, 64, 0x2a2e36);
    for (let i = -9; i <= 9; i++) this.addBlock(i * 28, 0.85, 690, 12, 0.1, 1.2, 0, 0xfff4cc);
    this.addBlock(0, 0.9, 690, 2, 0.12, 56, 0, 0xffffff);
    this.addBlock(190, 10, 740, 90, 20, 42, 0xc8d0d8);
    this.addBlock(190, 21, 740, 60, 3, 30, 0xe8eef4);
    this.addBlock(190, 12, 718.8, 70, 5, 0.5, 0, 0x9fe8ff);
    for (let i = 0; i < 3; i++) this.addBlock(-180 + i * 46, 8, 738, 38, 16, 34, 0x9aa4b0);
    this.addBlock(-110, 22, 726, 5, 44, 5, 0xb8c0cc);
    this.addBlock(-110, 45, 726, 9, 5, 9, 0, 0xff6633);
    // --- river and bridges on the western edge
    const river = new THREE.Mesh(new THREE.PlaneGeometry(90, 1500), new THREE.MeshStandardMaterial({ color: 0x3b86b8, roughness: 0.18, metalness: 0.35, transparent: true, opacity: 0.92 }));
    river.rotation.x = -Math.PI / 2; river.position.set(-790, -0.2, -100); this.group.add(river);
    for (const z of [-420, -100, 220]) {
      this.addBlock(-790, 5, z, 130, 2, 16, 0x8a9098);
      this.addBlock(-790, 2.4, z, 130, 0.8, 17, 0, 0xffeeaa);
      this.addBlock(-790, 5.8, z - 7, 130, 0.8, 0.6, 0x9aa0aa);
      this.addBlock(-790, 5.8, z + 7, 130, 0.8, 0.6, 0x9aa0aa);
    }
  }
  private buildAirTraffic() {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xdde6f2, metalness: 0.55, roughness: 0.35 });
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x9fb0c8, metalness: 0.6, roughness: 0.35 });
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group();
      const fus = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 11, 10), bodyMat); fus.rotation.x = Math.PI / 2; g.add(fus);
      const wings = new THREE.Mesh(new THREE.BoxGeometry(17, 0.35, 3), wingMat); wings.position.y = -0.1; g.add(wings);
      const tailW = new THREE.Mesh(new THREE.BoxGeometry(6, 0.3, 1.6), wingMat); tailW.position.z = 4.4; g.add(tailW);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.4, 2), wingMat); fin.position.set(0, 1.5, 4.6); g.add(fin);
      const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), this.glow(0x9fe8ff, 1.2)); cockpit.position.set(0, 0.4, 4.2); cockpit.scale.z = 1.6; g.add(cockpit);
      const lights: THREE.MeshBasicMaterial[] = [];
      for (const [x, c] of [[-8.6, 0xff4444], [8.6, 0x44ff66]] as const) {
        const m = this.glow(c, 1.6); lights.push(m);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), m); bulb.position.set(x, 0, 0); g.add(bulb);
      }
      this.group.add(g);
      this.planes.push({ g, a: (i / 8) * Math.PI * 2, r: 470 + i * 42, y: 115 + (i % 3) * 26, sp: 0.055 + (i % 4) * 0.008, lights });
    }
  }
  private updatePlanes(dt: number) {
    for (const p of this.planes) {
      p.a += p.sp * dt;
      const x = Math.cos(p.a) * p.r, z = Math.sin(p.a) * p.r;
      p.g.position.set(x, p.y + Math.sin(this.time * 0.5 + p.a) * 2, z);
      p.g.rotation.y = Math.atan2(-Math.sin(p.a), Math.cos(p.a));
      p.g.rotation.z = Math.sin(this.time * 0.7 + p.a) * 0.12;
      const blink = Math.sin(this.time * 5 + p.a * 3) > 0 ? 1 : 0.15;
      for (const m of p.lights) m.opacity = 0.35 + blink * 0.6;
    }
  }

  private buildTraffic(rng: ReturnType<typeof rngFn>) {
    const N = 210;
    const bodyGeo = new THREE.BoxGeometry(1.9, 0.75, 4.2).translate(0, 0.65, 0);
    const cabinGeo = new THREE.BoxGeometry(1.7, 0.6, 2.2).translate(0, 1.3, -0.1);
    const lightGeo = new THREE.BoxGeometry(1.7, 0.18, 4.3).translate(0, 0.62, 0);
    const mk = (g: THREE.BufferGeometry, m: THREE.Material) => { const im = new THREE.InstancedMesh(g, m, N); im.castShadow = true; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); this.group.add(im); return im; };
    this.carMeshes = {
      body: mk(bodyGeo, new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.5 })),
      cabin: mk(cabinGeo, new THREE.MeshStandardMaterial({ color: 0x223344, roughness: 0.15, metalness: 0.7 })),
      lights: mk(lightGeo, new THREE.MeshBasicMaterial({ color: 0xffeeaa })),
    };
    const cols = [0xe03a3a, 0x3a7ae0, 0xf0c030, 0xeeeeee, 0x30a060, 0x2a2a30, 0xe07a2a, 0x9a4ae0];
    for (let i = 0; i < N; i++) {
      const kind = CAR_KINDS[Math.floor(rng() * CAR_KINDS.length)];
      const color = kind === 'taxi' ? 0xf5c518 : kind === 'police' ? 0x2244aa : kind === 'bus' ? 0xc83a30 : kind === 'truck' ? 0x6a7a88 : kind === 'moto' ? 0xe03a3a : rng.pick(cols);
      const c: Car = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, spin: 0, mode: 'drive', hp: 70, maxHp: 70, axis: 0, dir: 1, lane: 0, speed: 10, base: 0, idx: i, color: new THREE.Color(color), thrown: false, timer: 0, exploded: false, hitCool: 0, kind, size: 0.9 + rng() * 0.25 };
      this.cars.push(c); this.respawnCar(c, rng, true);
    }
  }
  respawnCar(c: Car, rng: any = Math.random, anywhere = false, near?: THREE.Vector3) {
    const f = typeof rng === 'function' && rng.r ? rng : Object.assign(() => Math.random(), { r: (a: number, b: number) => a + Math.random() * (b - a) });
    c.axis = f() < 0.5 ? 0 : 1; c.dir = f() < 0.5 ? 1 : -1;
    const road = Math.floor(f() * (c.axis === 0 ? 14 : 16)); c.base = roadCenter(road);
    c.lane = c.dir * 4.5;
    const baseSpeed = c.kind === 'moto' ? 13 : c.kind === 'sports' ? 16 : c.kind === 'bus' || c.kind === 'truck' ? 6 : 9;
    c.speed = baseSpeed + f() * 7;
    const along = anywhere || !near ? f.r(-700, c.axis === 0 ? 700 : 470) : (c.axis === 0 ? near.x : near.z) + c.dir * -f.r(160, 300);
    if (c.axis === 0) { c.pos.set(along, 0, c.base + c.lane); c.yaw = c.dir > 0 ? Math.PI / 2 : -Math.PI / 2; } else { c.pos.set(c.base + c.lane, 0, along); c.yaw = c.dir > 0 ? 0 : Math.PI; }
    c.vel.set(0, 0, 0); c.mode = 'drive'; c.hp = c.maxHp; c.exploded = false; c.thrown = false; c.spin = 0;
    this.indexCar(c);
    if (c.kind === 'taxi') c.color.setHex(0xf5c518);
    if (c.kind === 'police') c.color.setHex(0x2244aa);
    if (c.kind === 'bus') c.color.setHex(0xc83a30);
    if (c.kind === 'truck') c.color.setHex(0x6a7a88);
    this.colCol.copy(c.color); this.carMeshes.body.setColorAt(c.idx, this.colCol);
    if (this.carMeshes.body.instanceColor) this.carMeshes.body.instanceColor.needsUpdate = true;
  }
  hurtCar(c: Car, dmg: number, dir: THREE.Vector3, force = 0, src = '') {
    if (c.mode === 'wreck') { if (force > 6) { c.vel.copy(dir).multiplyScalar(force * 0.5); c.mode = 'tumble'; c.timer = 2; } return; }
    c.hp -= dmg;
    if (force > 5 && c.mode !== 'held') { c.mode = 'tumble'; c.vel.copy(dir).multiplyScalar(Math.min(force, 40)); c.vel.y = Math.max(c.vel.y, force * 0.35); c.spin = (Math.random() - 0.5) * 8; c.timer = 3; c.pos.y = Math.max(c.pos.y, 0.3); }
    if (c.hp <= 0 && !c.exploded) this.explodeCar(c, src);
  }
  explodeCar(c: Car, src = '') {
    c.exploded = true; c.mode = c.mode === 'held' ? 'tumble' : 'wreck'; c.timer = 40; c.hp = 0;
    this.colCol.setHex(0x1a1a1c); this.carMeshes.body.setColorAt(c.idx, this.colCol); if (this.carMeshes.body.instanceColor) this.carMeshes.body.instanceColor.needsUpdate = true;
    const p = c.pos.clone().setY(c.pos.y + 0.8);
    this.fx.explosion(p, 5.5); this.audio.play('explosion', p, 1);
    this.onDestroy?.('vehicle', p);
    c.vel.y = 8; c.mode = 'tumble'; c.timer = 1.5; c.spin = 3; c.thrown = false;
    if (this.chainDepth < 3) { this.chainDepth++; this.damageArea(p, 7, 60, { kind: 'explosive', force: 16, struct: 120, src }); this.chainDepth--; }
  }
  nearestCar(p: THREE.Vector3, range: number): Car | null {
    let best: Car | null = null, bd = range;
    for (const c of this.cars) { if (c.mode === 'held') continue; const d = c.pos.distanceTo(p); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  scare(p: THREE.Vector3, r: number) {
    for (const c of this.civs) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < r) { c.flee = 6; c.fx = c.x - p.x; c.fz = c.z - p.z; } }
  }

  // ------------------------------------------------------------ civilians & collectibles
  private buildCivilians() {
    const N = 440; const rng = rngFn(555);
    const body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.28, 0.8, 3, 8).translate(0, 0.85, 0), new THREE.MeshStandardMaterial({ roughness: 0.8 }), N);
    const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 8, 6).translate(0, 1.75, 0), new THREE.MeshStandardMaterial({ color: 0xe8c0a0, roughness: 0.8 }), N);
    body.instanceMatrix.setUsage(THREE.DynamicDrawUsage); head.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    body.frustumCulled = head.frustumCulled = false; body.castShadow = true;
    const cols = [0xe05a5a, 0x5a8ae0, 0xe0c05a, 0x5ac08a, 0xc05ae0, 0xeeeeee, 0x4a4a55];
    for (let i = 0; i < N; i++) {
      const axis = rng() < 0.5 ? 0 : 1; const road = Math.floor(rng() * (axis === 0 ? 14 : 16));
      this.civs.push({ x: 0, z: 0, axis, dir: rng() < 0.5 ? 1 : -1, base: roadCenter(road) + (rng() < 0.5 ? -11 : 11), speed: rng.r(1.2, 2), flee: 0, fx: 0, fz: 0, hp: 30, dead: false, deathT: 0, lastEvent: -1 });
      const c = this.civs[i]; const along = rng.r(-700, axis === 0 ? 700 : 470);
      if (axis === 0) { c.x = along; c.z = c.base; } else { c.x = c.base; c.z = along; }
      body.setColorAt(i, this.colCol.setHex(rng.pick(cols)));
    }
    this.group.add(body, head); this.civMeshes = { body, head };
  }
  /** Hurt civilians in a radius — called by explosions, melee, bullets and villain attacks.
   *  A shared event token makes a civilian hit at most once per logical damage event. */
  hurtCivilians(center: THREE.Vector3, radius: number, dmg: number, _src?: string, event = this.nextEvent()): number {
    let hurt = 0, kills = 0;
    const n = Math.min(this.preset.civilians, this.civs.length);
    for (let i = 0; i < n; i++) {
      const c = this.civs[i]; if (c.dead || c.lastEvent === event) continue;
      const d = Math.hypot(c.x - center.x, c.z - center.z);
      if (d > radius + 1 || Math.abs(center.y) > 8) continue;
      c.lastEvent = event;
      c.hp -= dmg * (1 - d / (radius + 1) * 0.6);
      c.flee = 6; const l = Math.hypot(c.x - center.x, c.z - center.z) || 1;
      c.fx = (c.x - center.x) / l; c.fz = (c.z - center.z) / l;
      hurt++;
      if (c.hp <= 0) {
        c.dead = true; c.deathT = 0; kills++;
        this.fx.burst(new THREE.Vector3(c.x, 0.6, c.z), { n: 8, color: 0xcc3344, speed: 4, size: 0.35, life: 0.7, grav: 16 });
        this.audio.play('hit', new THREE.Vector3(c.x, 1, c.z), 0.5);
        this.onCivilianHurt?.(new THREE.Vector3(c.x, 0.5, c.z), true);
      }
    }
    if (hurt && !kills) this.audio.play('hurt', center, 0.4);
    return hurt;
  }
  private buildCollectibles(rng: ReturnType<typeof rngFn>) {
    this.buildCivilians();
    const tall = this.buildings.filter((b) => !b.cyl && b.baseH > 24 && b.district !== 'military').sort(() => rng() - 0.5).slice(0, 26);
    const pts: THREE.Vector3[] = tall.map((b) => new THREE.Vector3(b.x, b.baseH + 1.8, b.z));
    for (let i = 0; i < 18; i++) { const gx = Math.floor(rng() * GRID), gz = Math.floor(rng() * 13); const [cx] = blockCenter(gx, gz); pts.push(new THREE.Vector3(cx + rng.r(-30, 30), 1.4, roadCenter(gz) + rng.r(-6, 6))); }
    this.collMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.7), new THREE.MeshBasicMaterial({ color: 0x7ff0ff }), pts.length);
    this.collMesh.frustumCulled = false;
    pts.forEach((p, i) => this.collectibles.push({ id: `c${i}`, pos: p, got: false, idx: i }));
    this.group.add(this.collMesh);
  }

  // ------------------------------------------------------------ landmarks & spawns
  private buildLandmarksAndSpawns(rng: ReturnType<typeof rngFn>) {
    const L = (id: string, name: string, gx: number, gz: number): void => { const [x, z] = blockCenter(gx, gz); this.landmarks.push({ id, name, x, z: z + 0, district: districtAtCell(gx, gz) }); };
    L('apex', 'Apex Tower', 7, 5); L('liberty', 'Liberty Plaza', 8, 4); L('arcade', 'Central Avenue', 8, 7); L('exchange', 'Skyline Exchange', 11, 5);
    L('goldspire', 'Gold Spire', 12, 3); L('maple', 'Maple Park', 2, 1); L('heights', 'Harmony Heights', 3, 5); L('oldtown', 'Old Town Square', 1, 7);
    L('foundry', 'Ironworks Foundry', 2, 10); L('power', 'Voltage Power Station', 5, 11); L('sentinel', 'Fort Sentinel', 10, 10); L('delta', 'Airfield Delta', 13, 11);
    L('docks', 'Harbor Docks', 4, 13); L('crane', 'Crimson Crane Pier', 8, 13); L('bridge', 'Harbor Bridge', 12, 13);
    this.landmarks.push({ id: 'subway', name: 'Subway Terminal 9', x: -330, z: 0, district: 'residential' }, { id: 'bunker', name: 'Bunker Zero', x: UG.x - 110, z: UG.z, district: 'underground' }, { id: 'omega', name: 'Black Site Omega', x: UG.x + 85, z: UG.z, district: 'underground' });
    // ambient spawn points
    const comp: Record<string, string[][]> = {
      downtown: [['gang', 'gang', 'merc'], ['merc', 'merc', 'gang'], ['robot', 'merc', 'merc']],
      financial: [['merc', 'merc', 'robot'], ['robot', 'robot', 'merc'], ['merc', 'merc', 'merc', 'elite']],
      residential: [['gang', 'gang', 'gang'], ['gang', 'gang', 'merc'], ['gang', 'gang', 'gang', 'gang']],
      industrial: [['merc', 'merc', 'robot'], ['robot', 'robot', 'heavy'], ['gang', 'merc', 'merc', 'robot']],
      military: [['soldier', 'soldier', 'soldier'], ['soldier', 'soldier', 'heavy'], ['soldier', 'robot', 'soldier', 'elite']],
      waterfront: [['merc', 'gang', 'gang'], ['merc', 'merc', 'gang', 'gang'], ['gang', 'gang', 'robot']],
    };
    for (let i = 0; i < 46; i++) {
      const gx = Math.floor(rng() * GRID), gz = Math.floor(rng() * 14); const d = districtAtCell(gx, gz); if (d === 'underground') continue;
      const x = roadCenter(gx) + rng.r(-5, 5), z = -HALF + gz * CELL + ROAD + rng.r(8, 60);
      if (z > COAST_Z - 12) continue;
      this.spawns.push({ id: `sp${i}`, x, z, y: 0, comp: rng.pick(comp[d]), district: d, patrol: rng() < 0.6 });
    }
    // underground
    const ug = (id: string, dx: number, dz: number, c: string[]) => this.spawns.push({ id, x: UG.x + dx, z: UG.z + dz, y: UG.floorY, comp: c, district: 'underground', patrol: true });
    ug('ug1', -60, 0, ['soldier', 'soldier', 'merc']); ug('ug2', -25, 15, ['robot', 'robot', 'soldier']); ug('ug3', -20, -20, ['soldier', 'heavy', 'merc']); ug('ug4', 20, 0, ['robot', 'elite', 'robot']);
  }

  // ------------------------------------------------------------ underground complex
  private buildUnderground(rng: ReturnType<typeof rngFn>) {
    const fy = UG.floorY, H = UG.height, x0 = UG.x, z0 = UG.z;
    const matW = new THREE.MeshStandardMaterial({ color: 0x3d4452, roughness: 0.85 });
    const matF = new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.7, metalness: 0.2 });
    const strip = new THREE.MeshBasicMaterial({ color: 0x8ad8ff });
    const mkb = (cx: number, cz: number, w: number, d: number, y0: number, y1: number, m: THREE.Material, solid = true) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, y1 - y0, d), m); mesh.position.set(cx, (y0 + y1) / 2, cz); mesh.receiveShadow = true; this.group.add(mesh); this.ugBoxes.push(mesh);
      if (solid) this.addBox({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, minY: y0, maxY: y1 });
    };
    // floor + ceiling slabs
    mkb(x0, z0, 300, 160, fy - 3, fy, matF); mkb(x0, z0, 300, 160, fy + H, fy + H + 3, matW);
    // outer walls
    mkb(x0, z0 - 80, 300, 4, fy, fy + H, matW); mkb(x0, z0 + 80, 300, 4, fy, fy + H, matW); mkb(x0 - 150, z0, 4, 160, fy, fy + H, matW); mkb(x0 + 150, z0, 4, 160, fy, fy + H, matW);
    // internal walls creating: entrance hall (x -150..-90), tunnel, barracks (-50..10), tunnel, boss arena (40..150)
    const wallX = (x: number, gaps: [number, number][]) => {
      let z = -80; const sorted = gaps.sort((a, b) => a[0] - b[0]);
      for (const [g0, g1] of sorted) { if (g0 > z) mkb(x0 + x, z0 + (z + g0) / 2, 4, g0 - z, fy, fy + H, matW); z = g1; }
      if (z < 80) mkb(x0 + x, z0 + (z + 80) / 2, 4, 80 - z, fy, fy + H, matW);
    };
    wallX(-90, [[-7, 7]]); wallX(-50, [[-7, 7]]); wallX(10, [[-7, 7]]); wallX(40, [[-7, 7]]);
    // barracks cover blocks
    mkb(x0 - 25, z0 - 22, 12, 6, fy, fy + 2.4, matW); mkb(x0 - 25, z0 + 22, 12, 6, fy, fy + 2.4, matW); mkb(x0 - 5, z0, 4, 14, fy, fy + 2.4, matW);
    // arena pillars
    for (const [px, pz] of [[75, -35], [75, 35], [115, -35], [115, 35], [95, 0]]) mkb(x0 + px, z0 + pz, 6, 6, fy, fy + H, matW);
    // light strips
    for (let x = -140; x <= 140; x += 20) for (const z of [-40, 0, 40]) { const m = new THREE.Mesh(new THREE.BoxGeometry(8, 0.3, 1.2), strip); m.position.set(x0 + x, fy + H - 0.2, z0 + z); this.group.add(m); }
    const red = new THREE.MeshBasicMaterial({ color: 0xff4040 });
    for (let z = -60; z <= 60; z += 20) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4, 0.4), red); m.position.set(x0 + 40.5, fy + 3, z0 + z); this.group.add(m); }
    // props
    const addP = (type: number, x: number, z: number) => this.addDynamicProp(type, x0 + x, fy, z0 + z, rng);
    for (let i = 0; i < 14; i++) { addP(3, rng.r(-140, -95), rng.r(-70, 70)); addP(4, rng.r(-45, 5), rng.r(-70, 70)); addP(3, rng.r(45, 145), rng.r(-70, 70)); }
    // hatches
    const dest = new THREE.Vector3(x0 - 135, fy, z0);
    const mkHatch = (id: string, pos: THREE.Vector3, dst: THREE.Vector3, label: string, color = 0x59f0ff) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.18, 8, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color })); ring.position.copy(pos).setY(pos.y + 0.2);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 0.1, 24), new THREE.MeshStandardMaterial({ color: 0x20262e, emissive: color, emissiveIntensity: 0.4 })); disc.position.copy(pos).setY(pos.y + 0.08);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 14, 16, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.copy(pos).setY(pos.y + 7);
      this.group.add(ring, disc, beam);
      this.hatches.push({ id, pos, dest: dst, label, ring });
    };
    mkHatch('h-sub', new THREE.Vector3(-330, 0.05, 0), dest.clone(), 'Subway Terminal 9 — descend');
    mkHatch('h-ind', new THREE.Vector3(blockCenter(5, 10)[0] + 20, 0.05, blockCenter(5, 10)[1] + 30), dest.clone(), 'Maintenance Shaft — descend');
    mkHatch('h-mil', new THREE.Vector3(blockCenter(11, 10)[0], 0.05, blockCenter(11, 10)[1] + 40), dest.clone(), 'Bunker Access — descend');
    mkHatch('h-exit', new THREE.Vector3(x0 - 143, fy + 0.05, z0 - 0), new THREE.Vector3(-330, 0.05, 14), 'Elevator — ascend to surface', 0xffc84a);
  }
  private addDynamicProp(type: number, x: number, y: number, z: number, rng: any) {
    const t = this.propTypes[type]; const meshes = this.propMeshes[type];
    const idx = meshes[0].count; if (idx >= meshes[0].instanceMatrix.count) return;
    meshes.forEach((m) => (m.count = idx + 1));
    const pr: Prop = { type, x, y, z, r: t.r, hp: t.hp, alive: true, idx, rot: rng.r(0, 6.28), explosive: !!t.explosive };
    this.props.push(pr);
    const k = ck(Math.floor(x / CELLG), Math.floor(z / CELLG)); let a = this.propGrid.get(k); if (!a) { a = []; this.propGrid.set(k, a); } a.push(pr);
    this.tmpM.compose(this.tmpV.set(x, y, z), this.tmpQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), pr.rot), this.tmpS.set(1, 1, 1));
    for (const m of meshes) { m.setMatrixAt(idx, this.tmpM); m.instanceMatrix.needsUpdate = true; }
  }

  // ------------------------------------------------------------ frame update
  update(dt: number, pp: THREE.Vector3, camPos: THREE.Vector3, night: number) {
    this.time += dt;
    this.uNight.value = night;
    for (const g of this.nightGlow) g.mat.color.copy(g.base).multiplyScalar(0.3 + night * 1.1);
    this.updatePlanes(dt);
    this.lampHeads.color.setRGB(1, 0.92, 0.62).multiplyScalar(0.65 + night * 1.7);
    if (this.carMeshes) (this.carMeshes.lights.material as THREE.MeshBasicMaterial).color.setRGB(0.75 + night * 0.25, 0.7 + night * 0.19, 0.45 + night * 0.1);
    const far = this.preset.far, det = this.preset.detail;
    for (const c of this.chunks) {
      const d = Math.hypot(c.center.x - camPos.x, c.center.z - camPos.z);
      const vis = d < far + 160; c.boxes.visible = c.cyls.visible = vis; c.detail.visible = d < det + 120;
    }
    this.waterTex.offset.x = (this.time * 0.004) % 1; this.waterTex.offset.y = (this.time * 0.002) % 1;
    // animating buildings
    for (let i = this.animating.length - 1; i >= 0; i--) {
      const b = this.animating[i]; const diff = b.h - b.targetH;
      b.h -= Math.min(diff, Math.max(diff * Math.min(1, dt * 2.2), 1.2 * dt * 10));
      this.tmpM.compose(this.tmpV.set(b.x + (Math.random() - 0.5) * 0.15 * Math.min(1, diff / 5), 0, b.z), this.tmpQ.identity(), this.tmpS.set(b.w, Math.max(0.5, b.h), b.d));
      b.mesh.setMatrixAt(b.idx, this.tmpM); b.mesh.instanceMatrix.needsUpdate = true;
      if (Math.random() < dt * 16) this.fx.dust(this.tmpV.set(b.x + (Math.random() - 0.5) * b.w, Math.min(b.h, 25), b.z + (Math.random() - 0.5) * b.d), 2, 4);
      if (diff < 0.05) { b.h = b.targetH; this.animating.splice(i, 1); this.tmpM.compose(this.tmpV.set(b.x, 0, b.z), this.tmpQ.identity(), this.tmpS.set(b.w, b.h, b.d)); b.mesh.setMatrixAt(b.idx, this.tmpM); b.mesh.instanceMatrix.needsUpdate = true; }
    }
    this.updateCars(dt, pp);
    for (const c of this.cars) this.indexCar(c);
    this.updateCivs(dt, pp);
    // collectibles
    const cm = this.collMesh; const t = this.time;
    for (const c of this.collectibles) {
      if (c.got) { this.tmpM.makeScale(0, 0, 0); } else { this.tmpM.compose(this.tmpV.set(c.pos.x, c.pos.y + Math.sin(t * 2 + c.idx) * 0.3, c.pos.z), this.tmpQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t * 2 + c.idx), this.tmpS.set(1, 1.4, 1)); }
      cm.setMatrixAt(c.idx, this.tmpM);
    }
    cm.instanceMatrix.needsUpdate = true;
    for (const h of this.hatches) h.ring.rotation.y += dt * 1.5;
  }

  private updateCars(dt: number, pp: THREE.Vector3) {
    const n = this.preset.traffic; const { body, cabin, lights } = this.carMeshes;
    const m4 = this.tmpM, q = this.tmpQ, v = this.tmpV, s = this.tmpS;
    body.count = cabin.count = lights.count = n;
    const up = new THREE.Vector3(0, 1, 0), e = this.tmpE;
    for (let i = 0; i < n; i++) {
      const c = this.cars[i];
      if (c.mode === 'drive') {
        let sp = c.speed;
        for (const b of this.blockers) { const along = c.axis === 0 ? (b.x - c.pos.x) * c.dir : (b.z - c.pos.z) * c.dir; const lat = c.axis === 0 ? Math.abs(b.z - c.pos.z) : Math.abs(b.x - c.pos.x); if (along > 0 && along < 11 && lat < 3 && Math.abs(b.y - c.pos.y) < 4) sp = 0; }
        if (c.axis === 0) { c.pos.x += c.dir * sp * dt; if (c.pos.x * c.dir > 720) c.pos.x = -720 * c.dir; } else { c.pos.z += c.dir * sp * dt; if (c.dir > 0 && c.pos.z > 485) c.pos.z = -720; else if (c.dir < 0 && c.pos.z < -720) c.pos.z = 485; }
        c.pos.y = 0;
        if (Math.abs(c.pos.x - pp.x) + Math.abs(c.pos.z - pp.z) > 900 && Math.random() < 0.002) this.respawnCar(c, undefined, false, pp);
      } else if (c.mode === 'tumble') {
        c.vel.y -= 26 * dt; c.pos.addScaledVector(c.vel, dt);
        c.yaw += c.spin * dt; c.hitCool -= dt;
        const R = this.resolve(c.pos, 1.8, 1.2, c.vel.y);
        if (R.wall) { const sp = Math.hypot(c.vel.x, c.vel.z); if (sp > 6) { c.vel.x = -c.vel.x * 0.35; c.vel.z = -c.vel.z * 0.35; if (c.thrown && !c.exploded) { this.hurtCar(c, 999, up, 0); } else if (sp > 14) this.hurtCar(c, sp * 3, up, 0); } }
        if (R.ground) { if (c.vel.y < -6) { this.fx.dust(c.pos, 5, 2.5); this.fx.shakeAt(c.pos, 0.15); this.audio.play('hammer', c.pos, 0.4); if (c.thrown && !c.exploded) { this.hurtCar(c, 999, up, 0); } } c.vel.y = Math.abs(c.vel.y) > 5 ? -c.vel.y * 0.25 : 0; c.vel.x *= 0.96; c.vel.z *= 0.96; c.spin *= 0.95; }
        c.timer -= dt; if (c.timer <= 0 && R.ground && Math.hypot(c.vel.x, c.vel.z) < 2) { c.mode = c.exploded ? 'wreck' : 'wreck'; c.timer = 30 + Math.random() * 20; c.thrown = false; }
      } else if (c.mode === 'wreck') {
        if (c.exploded && Math.random() < dt * 5) this.fx.smokePuff(v.copy(c.pos).setY(1.2), 1, 2.2);
        c.timer -= dt; if (c.timer <= 0 && c.pos.distanceTo(pp) > 80) this.respawnCar(c, undefined, false, pp);
      }
      e.set(c.mode === 'tumble' ? Math.sin(this.time * 6 + i) * Math.min(1, c.vel.length() * 0.05) : 0, c.yaw, c.mode === 'tumble' ? c.spin * 0.12 : 0);
      q.setFromEuler(e);
      const k = c.kind;
      const dims = k === 'bus' ? [1.5, 1.9, 2.3] : k === 'truck' ? [1.45, 1.7, 2.1] : k === 'moto' ? [0.55, 0.7, 0.6] : k === 'sports' ? [0.95, 0.78, 1.08] : [1, 1, 1];
      m4.compose(v.copy(c.pos), q, s.set(dims[0] * c.size, dims[1] * c.size, dims[2] * c.size));
      body.setMatrixAt(i, m4); cabin.setMatrixAt(i, m4);
      if (c.exploded) { this.tmpM.makeScale(0, 0, 0); lights.setMatrixAt(i, this.tmpM); } else lights.setMatrixAt(i, m4);
    }
    body.instanceMatrix.needsUpdate = cabin.instanceMatrix.needsUpdate = lights.instanceMatrix.needsUpdate = true;
  }

  private updateCivs(dt: number, pp: THREE.Vector3) {
    const n = this.preset.civilians; const { body, head } = this.civMeshes;
    body.count = head.count = n;
    for (let i = 0; i < n; i++) {
      const c = this.civs[i];
      if (c.dead) {
        c.deathT += dt;
        if (c.deathT > 25) {
          c.dead = false; c.hp = 30; c.flee = 0; c.deathT = 0; c.lastEvent = -1;
          const road = Math.floor(Math.random() * (c.axis === 0 ? 14 : 16));
          c.base = roadCenter(road) + (Math.random() < 0.5 ? -11 : 11);
          c.x = c.axis === 0 ? -700 + Math.random() * 1400 : c.base;
          c.z = c.axis === 0 ? c.base : -700 + Math.random() * 1170;
        } else {
          if (c.deathT < 4) {
            this.tmpQ.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
            this.tmpM.compose(this.tmpV.set(c.x, 0.28, c.z), this.tmpQ, this.tmpS.set(1, 1, 1));
          } else this.tmpM.makeScale(0, 0, 0);
          body.setMatrixAt(i, this.tmpM); head.setMatrixAt(i, this.tmpM);
          continue;
        }
      }
      if (c.flee > 0) {
        c.flee -= dt; const l = Math.hypot(c.fx, c.fz) || 1; const sp = 5.5;
        if (c.axis === 0) { c.x += Math.sign(c.fx || 1) * sp * dt; c.z += (c.fz / l) * 0.5 * dt; } else { c.z += Math.sign(c.fz || 1) * sp * dt; c.x += (c.fx / l) * 0.5 * dt; }
      } else { if (c.axis === 0) c.x += c.dir * c.speed * dt; else c.z += c.dir * c.speed * dt; }
      if (c.x > 715) c.x = -715; if (c.x < -715) c.x = 715; if (c.z > 480) c.z = -715; if (c.z < -715) c.z = 480;
      const yaw = c.axis === 0 ? (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (c.dir > 0 ? 0 : Math.PI);
      const bob = Math.abs(Math.sin(this.time * (c.flee > 0 ? 12 : 6) + i)) * 0.06;
      this.tmpQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      this.tmpM.compose(this.tmpV.set(c.x, bob, c.z), this.tmpQ, this.tmpS.set(1, 1, 1));
      body.setMatrixAt(i, this.tmpM); head.setMatrixAt(i, this.tmpM);
    }
    void pp;
    body.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = true;
  }
  collectNear(p: THREE.Vector3, r: number, got: Set<string>): Collectible[] {
    const out: Collectible[] = [];
    for (const c of this.collectibles) if (!c.got && p.distanceToSquared(c.pos) < r * r) { c.got = true; out.push(c); }
    void got;
    return out;
  }
  syncCollected(ids: string[]) { for (const c of this.collectibles) c.got = ids.includes(c.id); }
  randomStreet(rng: () => number = Math.random, near?: THREE.Vector3, minD = 60, maxD = 120): THREE.Vector3 {
    for (let tries = 0; tries < 30; tries++) {
      const a = rng() * Math.PI * 2, d = minD + rng() * (maxD - minD);
      const cx = near ? near.x + Math.cos(a) * d : (rng() - 0.5) * 1300, cz = near ? near.z + Math.sin(a) * d : (rng() - 0.5) * 900;
      // snap to nearest road line
      const gx = Math.round((cx + HALF - ROAD / 2) / CELL), gz = Math.round((cz + HALF - ROAD / 2) / CELL);
      const useX = rng() < 0.5; const x = useX ? roadCenter(Math.max(0, Math.min(15, gx))) + (rng() - 0.5) * 8 : cx; const z = useX ? cz : roadCenter(Math.max(0, Math.min(13, gz))) + (rng() - 0.5) * 8;
      if (z > COAST_Z - 15 || Math.abs(x) > 700 || z < -700) continue;
      if (this.inBox(x, 1, z)) continue;
      return new THREE.Vector3(x, 0, z);
    }
    return new THREE.Vector3(9, 0, 9);
  }
  districtAt(x: number, z: number) { return districtAt(x, z); }
  dispose() { this.carGrid.clear(); this.group.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); }); }
}

interface PropType { name: string; hp: number; r: number; explosive?: boolean; parts: { geo: THREE.BufferGeometry; mat: THREE.Material }[] }
