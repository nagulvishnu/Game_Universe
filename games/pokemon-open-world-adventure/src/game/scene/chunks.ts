import * as THREE from 'three';
import { CH, heightAt, colorAt, getContent, dropContent, type Content } from '../world/terrain';
import { buildStructures, disposeTree } from './structures';
import { useGame } from '../store';
import { ITEMS } from '../data/items';
import type { Quality } from '../store';

export const QUAL = {
  low: { near: 1, mid: 2, far: 3, segN: 30, segM: 12, segF: 6, fog: 260, grass: 0.35, pop: 14, shadow: false, particles: 0.4, ratio: 0.75 },
  med: { near: 2, mid: 3, far: 4, segN: 42, segM: 16, segF: 8, fog: 380, grass: 0.7, pop: 24, shadow: true, particles: 0.7, ratio: 1 },
  high: { near: 2, mid: 4, far: 6, segN: 56, segM: 20, segF: 10, fog: 560, grass: 1, pop: 36, shadow: true, particles: 1, ratio: 1 },
} as const;

const terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true });
export const terrainUniforms = { uTime: { value: 0 } };
terrainMat.onBeforeCompile = (sh) => {
  sh.uniforms.uTime = terrainUniforms.uTime;
  sh.vertexShader = 'attribute float glow;\nvarying float vGlow;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
  sh.fragmentShader = 'varying float vGlow;\nuniform float uTime;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0,0.42,0.08) * vGlow * (1.3 + 0.35*sin(uTime*2.0 + vGlow*40.0));');
};

const sh = <T extends THREE.BufferGeometry>(g: T) => { g.userData.shared = true; return g; };
const trunkG = sh(new THREE.CylinderGeometry(0.7, 1, 1, 6).translate(0, 0.5, 0));
const coneG = sh(new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0));
const sphereG = sh(new THREE.IcosahedronGeometry(1, 1));
const rockG = sh(new THREE.DodecahedronGeometry(1, 0));
const grassG = sh(new THREE.ConeGeometry(0.16, 0.7, 4).translate(0, 0.35, 0));
const flowerG = sh(new THREE.SphereGeometry(0.16, 6, 4));
const pickG = sh(new THREE.OctahedronGeometry(0.45, 0));
const vegMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
const rockMat = new THREE.MeshLambertMaterial({ color: '#8a8880', flatShading: true });

export interface PickupObj { id: string; item: string; n: number; mesh: THREE.Mesh; key: string; baseY: number }
export const pickups: PickupObj[] = [];

interface Chunk { key: string; cx: number; cz: number; lod: number; group: THREE.Group; content?: Content }

function terrainGeo(cx: number, cz: number, seg: number) {
  const n = seg + 1, step = CH / seg, x0 = cx * CH, z0 = cz * CH, pw = n + 2;
  const hs = new Float32Array(pw * pw);
  for (let j = 0; j < pw; j++) for (let i = 0; i < pw; i++) hs[j * pw + i] = heightAt(x0 + (i - 1) * step, z0 + (j - 1) * step);
  const V = n * n + 4 * n;
  const pos = new Float32Array(V * 3), col = new Float32Array(V * 3), nor = new Float32Array(V * 3), glow = new Float32Array(V);
  const tmp = [0, 0, 0];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, h = hs[(j + 1) * pw + i + 1];
    const gx = (hs[(j + 1) * pw + i] - hs[(j + 1) * pw + i + 2]) / (2 * step), gz = (hs[j * pw + i + 1] - hs[(j + 2) * pw + i + 1]) / (2 * step);
    const l = Math.hypot(gx, 1, gz);
    pos[k * 3] = x0 + i * step; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z0 + j * step;
    nor[k * 3] = gx / l; nor[k * 3 + 1] = 1 / l; nor[k * 3 + 2] = gz / l;
    glow[k] = colorAt(pos[k * 3], pos[k * 3 + 2], h, Math.hypot(gx, gz), tmp);
    col[k * 3] = Math.pow(tmp[0], 2.2); col[k * 3 + 1] = Math.pow(tmp[1], 2.2); col[k * 3 + 2] = Math.pow(tmp[2], 2.2);
  }
  const idx: number[] = [];
  for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  // skirts hide cracks between LOD levels
  const edges: number[][] = [[], [], [], []];
  for (let i = 0; i < n; i++) { edges[0].push(i); edges[1].push((n - 1) * n + i); edges[2].push(i * n); edges[3].push(i * n + n - 1); }
  edges.forEach((e, ei) => {
    e.forEach((src, k) => {
      const v = n * n + ei * n + k;
      pos[v * 3] = pos[src * 3]; pos[v * 3 + 1] = pos[src * 3 + 1] - (seg < 20 ? 14 : 5); pos[v * 3 + 2] = pos[src * 3 + 2];
      col[v * 3] = col[src * 3]; col[v * 3 + 1] = col[src * 3 + 1]; col[v * 3 + 2] = col[src * 3 + 2];
      nor[v * 3] = nor[src * 3]; nor[v * 3 + 1] = nor[src * 3 + 1]; nor[v * 3 + 2] = nor[src * 3 + 2];
    });
    for (let k = 0; k < n - 1; k++) {
      const p0 = e[k], p1 = e[k + 1], s0 = n * n + ei * n + k, s1 = s0 + 1;
      idx.push(p0, p1, s1, p0, s1, s0, p0, s1, p1, p0, s0, s1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('glow', new THREE.BufferAttribute(glow, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
function inst(geo: THREE.BufferGeometry, mat: THREE.Material, n: number, group: THREE.Group) {
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
  im.count = 0; group.add(im); return im;
}
function put(im: THREE.InstancedMesh, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: string | number, ry = 0) {
  _e.set(0, ry, 0); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
  _m.compose(_p, _q, _s);
  im.setMatrixAt(im.count, _m); im.setColorAt(im.count, _c.set(color)); im.count++;
}
const FLOWER = ['#ff7aa8', '#ffe04a', '#ffffff', '#a88aff', '#ff9a4a'], CORAL = ['#ff6a8a', '#ffb84a', '#c86aff', '#4ad8c8', '#ff8a5a', '#6aa8ff'];

function buildVeg(c: Content, lod: number, quality: Quality, group: THREE.Group) {
  const q = QUAL[quality];
  const pine = ['#2f7a3a', '#3a8a40', '#2a6a38'], broad = ['#4aa83a', '#5ab845', '#3a9a3a', '#d89a3a', '#c8603a'];
  if (lod === 1) {
    const low = inst(coneG, vegMat, c.trees.length, group);
    for (const t of c.trees) put(low, t.x, t.y, t.z, t.r * 0.9, t.h * 1.05, t.r * 0.9, t.k === 'ash' ? '#3a3636' : t.k === 'giant' ? '#2f7a3a' : t.k === 'broad' ? broad[(t.x | 0) % 3] : '#2f7a3a');
    low.computeBoundingSphere();
    return;
  }
  const trunks = inst(trunkG, vegMat, c.trees.length * 2, group), cones = inst(coneG, vegMat, c.trees.length * 3, group), balls = inst(sphereG, vegMat, c.trees.length * 3, group);
  trunks.castShadow = cones.castShadow = balls.castShadow = quality !== 'low';
  for (const t of c.trees) {
    const hsh = Math.abs((t.x * 7 + t.z * 13) | 0);
    if (t.k === 'pine') {
      put(trunks, t.x, t.y, t.z, 0.45, t.h * 0.5, 0.45, '#6a4a2a');
      put(cones, t.x, t.y + t.h * 0.22, t.z, t.r, t.h * 0.55, t.r, pine[hsh % 3]);
      put(cones, t.x, t.y + t.h * 0.55, t.z, t.r * 0.7, t.h * 0.5, t.r * 0.7, pine[(hsh + 1) % 3]);
    } else if (t.k === 'broad') {
      put(trunks, t.x, t.y, t.z, 0.5, t.h * 0.65, 0.5, '#7a5a3a');
      put(balls, t.x, t.y + t.h * 0.78, t.z, t.r, t.r * 0.85, t.r, broad[hsh % 5 > 3 ? 3 + (hsh % 2) : hsh % 3]);
    } else if (t.k === 'palm') {
      put(trunks, t.x, t.y, t.z, 0.35, t.h, 0.35, '#b8945a');
      put(cones, t.x, t.y + t.h - 0.2, t.z, t.r * 1.4, 1.1, t.r * 1.4, '#3aaa4a', hsh);
    } else if (t.k === 'giant') {
      put(trunks, t.x, t.y, t.z, 0.85, t.h * 0.62, 0.85, '#6b4a2b');
      put(trunks, t.x, t.y + t.h * 0.18, t.z, 0.55, t.h * 0.18, 0.55, '#7a5532', hsh * 0.1);
      put(balls, t.x, t.y + t.h * 0.72, t.z, t.r, t.r * 0.95, t.r, '#2f8f3a');
      put(balls, t.x + t.r * 0.35, t.y + t.h * 0.82, t.z - t.r * 0.2, t.r * 0.75, t.r * 0.7, t.r * 0.75, '#3fb24a');
      put(balls, t.x - t.r * 0.3, t.y + t.h * 0.88, t.z + t.r * 0.25, t.r * 0.65, t.r * 0.6, t.r * 0.65, '#58c85a');
      put(cones, t.x, t.y + t.h * 0.95, t.z, t.r * 0.55, t.h * 0.22, t.r * 0.55, '#6fe06a');
    } else {
      put(trunks, t.x, t.y, t.z, 0.4, t.h * 0.9, 0.4, '#2a2624');
      put(balls, t.x, t.y + t.h * 0.85, t.z, t.r, t.r * 0.6, t.r, '#3a3432');
    }
  }
  trunks.computeBoundingSphere(); cones.computeBoundingSphere(); balls.computeBoundingSphere();
  const rocks = inst(rockG, rockMat, c.rocks.length, group);
  for (const r of c.rocks) put(rocks, r.x, r.y + r.s * 0.2, r.z, r.s, r.s * 0.7, r.s, r.y < -1 ? '#7a8088' : r.s > 1.2 ? '#8a8a84' : '#9a988c', r.x);
  rocks.computeBoundingSphere();
  const ng = Math.floor(c.grass.length / 4 * q.grass);
  const gr = inst(grassG, vegMat, ng, group);
  for (let i = 0; i < ng; i++) put(gr, c.grass[i * 4], c.grass[i * 4 + 1], c.grass[i * 4 + 2], 1, c.grass[i * 4 + 3], 1, i % 3 ? '#5eb840' : '#7ccf50', i);
  gr.computeBoundingSphere();
  const nf = Math.floor(c.flowers.length / 4 * q.grass);
  const fl = inst(flowerG, vegMat, nf, group);
  for (let i = 0; i < nf; i++) put(fl, c.flowers[i * 4], c.flowers[i * 4 + 1], c.flowers[i * 4 + 2], 1, 1, 1, FLOWER[c.flowers[i * 4 + 3]]);
  fl.computeBoundingSphere();
  if (c.corals.length) {
    const nc = c.corals.length / 5;
    const co = inst(coneG, vegMat, nc * 2, group), cb = inst(sphereG, vegMat, nc, group);
    for (let i = 0; i < nc; i++) {
      const x = c.corals[i * 5], y = c.corals[i * 5 + 1], z = c.corals[i * 5 + 2], s = c.corals[i * 5 + 3], k = c.corals[i * 5 + 4], col = CORAL[k];
      put(co, x, y, z, s * 0.5, s * 1.8, s * 0.5, col); put(co, x + s * 0.4, y, z + s * 0.2, s * 0.35, s * 1.2, s * 0.35, CORAL[(k + 2) % 6]);
      put(cb, x - s * 0.4, y + s * 0.3, z, s * 0.5, s * 0.4, s * 0.5, CORAL[(k + 4) % 6]);
    }
    co.computeBoundingSphere(); cb.computeBoundingSphere();
  }
}

export class ChunkManager {
  root = new THREE.Group();
  chunks = new Map<string, Chunk>();
  quality: Quality = 'med';
  private lastQ = '';
  private lastLodX = 1e9; private lastLodZ = 1e9;
  private wanted: { cx: number; cz: number; lod: number; d: number }[] = [];

  private build(cx: number, cz: number, lod: number) {
    const q = QUAL[this.quality];
    const key = `${cx},${cz}`;
    const old = this.chunks.get(key);
    if (old) this.remove(old, false);
    const group = new THREE.Group();
    const geo = terrainGeo(cx, cz, lod === 0 ? q.segN : lod === 1 ? q.segM : q.segF);
    const mesh = new THREE.Mesh(geo, terrainMat);
    mesh.receiveShadow = lod === 0 && q.shadow;
    group.add(mesh);
    const ch: Chunk = { key, cx, cz, lod, group };
    if (lod <= 1) { ch.content = getContent(cx, cz); buildVeg(ch.content, lod, this.quality, group); }
    const st = buildStructures(cx, cz, lod === 0);
    if (st) group.add(st);
    if (lod === 0 && ch.content) {
      const picked = useGame.getState().picked;
      for (const p of ch.content.pickups) {
        if (picked.includes(p.id)) continue;
        const it = ITEMS[p.item];
        const m = new THREE.Mesh(pickG, new THREE.MeshBasicMaterial({ color: it?.color ?? '#fff' }));
        m.position.set(p.x, p.y, p.z); m.scale.set(1, 1.3, 1);
        group.add(m);
        pickups.push({ id: p.id, item: p.item, n: p.n, mesh: m, key, baseY: p.y });
      }
    }
    this.root.add(group);
    this.chunks.set(key, ch);
  }
  private remove(ch: Chunk, drop = true) {
    this.root.remove(ch.group);
    ch.group.traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (m.isInstancedMesh) m.dispose();
    });
    disposeTree(ch.group);
    for (let i = pickups.length - 1; i >= 0; i--) if (pickups[i].key === ch.key) { (pickups[i].mesh.material as THREE.Material).dispose(); pickups.splice(i, 1); }
    if (drop && ch.content) dropContent(ch.cx, ch.cz);
    this.chunks.delete(ch.key);
  }
  removePickup(id: string) {
    const i = pickups.findIndex((p) => p.id === id);
    if (i >= 0) {
      pickups[i].mesh.parent?.remove(pickups[i].mesh);
      (pickups[i].mesh.material as THREE.Material).dispose();
      pickups.splice(i, 1);
    }
  }
  update(px: number, pz: number, quality: Quality, budget = 1) {
    this.quality = quality;
    const q = QUAL[quality];
    const cx = Math.floor(px / CH), cz = Math.floor(pz / CH);
    if (quality !== this.lastQ || Math.hypot(px - this.lastLodX, pz - this.lastLodZ) > CH * 0.5) {
      this.lastQ = quality;
      this.lastLodX = px; this.lastLodZ = pz;
      this.wanted = [];
      const keep = new Set<string>();
      for (let dx = -q.far; dx <= q.far; dx++) for (let dz = -q.far; dz <= q.far; dz++) {
        const x = cx + dx, z = cz + dz;
        if (Math.abs(x) > 11 || Math.abs(z) > 11) continue;
        const dd = Math.max(Math.abs(dx), Math.abs(dz));
        const lod = dd <= q.near ? 0 : dd <= q.mid ? 1 : 2;
        keep.add(`${x},${z}`);
        const have = this.chunks.get(`${x},${z}`);
        if (!have || have.lod !== lod) this.wanted.push({ cx: x, cz: z, lod, d: dx * dx + dz * dz });
      }
      for (const ch of [...this.chunks.values()]) if (!keep.has(ch.key)) this.remove(ch);
      this.wanted.sort((a, b) => b.d - a.d);
    }
    for (let i = 0; i < budget && this.wanted.length; i++) {
      const w = this.wanted.pop()!;
      const have = this.chunks.get(`${w.cx},${w.cz}`);
      if (have && have.lod === w.lod) continue;
      this.build(w.cx, w.cz, w.lod);
    }
  }
  warm(px: number, pz: number, quality: Quality) {
    this.update(px, pz, quality, 0);
    let guard = 6;
    while (this.wanted.length && guard-- > 0) {
      const w = this.wanted[this.wanted.length - 1];
      if (w.lod > 0 && this.chunks.size > 12) break;
      this.update(px, pz, quality, 1);
    }
  }
  clear() {
    for (const ch of [...this.chunks.values()]) this.remove(ch);
    this.lastLodX = 1e9; this.wanted = [];
  }
  /** the chunk a world point lies in has near-LOD loaded */
  isNear(x: number, z: number) { const c = this.chunks.get(`${Math.floor(x / CH)},${Math.floor(z / CH)}`); return !!c && c.lod === 0; }
}
export const chunkManager = new ChunkManager();
