import * as THREE from 'three';
import { BUILDINGS, PROPS, UPDRAFTS, CITY_C, PLAZA, type Bld, type Prop } from '../world/layout';
import { FLOATING, HIDDEN, ARENAS, SANCT_DOMES, SANCT_POS, DOME_R, DOME_DIST, domePos, GATE_POS, CAMPS, type Hidden } from '../data/world';
import { heightAt, CH } from '../world/terrain';
import { mulberry32 } from '../world/layout';

const lmCache = new Map<string, THREE.MeshLambertMaterial>();
export function lm(color: string, o: { emissive?: string; ei?: number; opacity?: number; side?: THREE.Side } = {}) {
  const k = `${color}|${o.emissive}|${o.ei}|${o.opacity}|${o.side}`;
  let m = lmCache.get(k);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color, flatShading: false, side: o.side ?? THREE.FrontSide });
    if (o.emissive) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.ei ?? 1; }
    if (o.opacity !== undefined) { m.transparent = true; m.opacity = o.opacity; m.depthWrite = false; }
    lmCache.set(k, m);
  }
  return m;
}
const S = <T extends THREE.BufferGeometry>(g: T) => { g.userData.shared = true; return g; };
const GB = S(new THREE.BoxGeometry(1, 1, 1)), GC = S(new THREE.CylinderGeometry(1, 1, 1, 12)), GK = S(new THREE.ConeGeometry(1, 1, 10)), GS = S(new THREE.SphereGeometry(1, 14, 10));
const GR4 = S(new THREE.ConeGeometry(1, 1, 4)), GT = S(new THREE.TorusGeometry(1, 0.06, 6, 28)), GD = S(new THREE.DodecahedronGeometry(1, 0)), GH = S(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2));
export const SG = { GB, GC, GK, GS, GD, GT };
type V3 = [number, number, number];
function mesh(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, p: V3, s: V3, r?: V3) {
  const o = new THREE.Mesh(g, m); o.position.set(...p); o.scale.set(...s); if (r) o.rotation.set(...r); parent.add(o); return o;
}
export const night = { mats: [] as THREE.MeshLambertMaterial[] };

let winTex: THREE.CanvasTexture | null = null;
function windowTexture(w: number, h: number) {
  if (!winTex) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d')!; g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#6a7a98';
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) g.fillRect(6 + x * 15, 6 + y * 15, 9, 10);
    winTex = new THREE.CanvasTexture(c); winTex.wrapS = winTex.wrapT = THREE.RepeatWrapping; winTex.colorSpace = THREE.SRGBColorSpace;
  }
  const t = winTex.clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, Math.round(w / 8)), Math.max(1, Math.round(h / 7))); return t;
}

function building(b: Bld): THREE.Group {
  const g = new THREE.Group();
  const y = heightAt(b.x, b.z);
  g.position.set(b.x, y, b.z);
  const w = b.hw * 2, d = b.hd * 2;
  if (b.kind === 'house' || b.kind === 'care' || b.kind === 'shop' || b.kind === 'hut') {
    mesh(g, GB, lm(b.color), [0, b.h / 2 - 0.2, 0], [w, b.h, d]);
    const roof = mesh(g, GR4, lm(b.roof), [0, b.h + 1.3, 0], [b.hw * 1.55, 2.8, b.hd * 1.55], [0, Math.PI / 4, 0]);
    roof.castShadow = true;
    mesh(g, GB, lm('#6a4a2a'), [0, 1, b.hd + 0.02], [1.2, 2, 0.1]);
    for (const s of [-1, 1]) mesh(g, GB, lm('#ffe8a0', { emissive: '#ffd070', ei: 0.35 }), [s * 2, 2.6, b.hd + 0.03], [0.9, 0.9, 0.08]);
    mesh(g, GB, lm('#9b8971'), [0, 0.16, b.hd + 0.65], [1.8, 0.32, 1.15]);
    mesh(g, GB, lm('#71695e'), [-b.hw * 0.55, b.h + 1.7, -b.hd * 0.4], [0.65, 2.2, 0.65]);
    for (const s of [-1, 1]) {
      mesh(g, GB, lm(b.roof), [s * 2 + s * 0.63, 2.6, b.hd + 0.1], [0.28, 1.1, 0.12]);
      mesh(g, GB, lm('#997452'), [s * (b.hw - 0.5), 0.65, b.hd + 0.35], [0.8, 0.7, 0.7]);
      mesh(g, GS, lm('#5b9e54'), [s * (b.hw - 0.5), 1.15, b.hd + 0.35], [0.55, 0.5, 0.5]);
    }
    if (b.kind === 'care') { mesh(g, GB, lm('#ffffff'), [0, b.h + 2.8, 0], [0.5, 1.6, 0.5]); mesh(g, GB, lm('#ff3a5a'), [0, b.h + 2.8, 0.3], [1.6, 0.5, 0.1]); mesh(g, GB, lm('#ff3a5a'), [0, b.h + 2.8, 0.3], [0.5, 1.6, 0.1]); }
    if (b.kind === 'shop') mesh(g, GB, lm('#3a78e8'), [0, 3.4, b.hd + 0.6], [w * 0.8, 0.3, 1.2], [0.3, 0, 0]);
  } else if (b.kind === 'tower') {
    mesh(g, GB, lm(b.color), [0, b.h / 2, 0], [w, b.h, d]); mesh(g, GR4, lm(b.roof), [0, b.h + 1.6, 0], [b.hw * 1.6, 3.2, b.hd * 1.6], [0, Math.PI / 4, 0]);
    mesh(g, GB, lm('#ff3a5a', { emissive: '#ff3a5a', ei: 0.8 }), [0, b.h - 1, b.hd + 0.02], [1, 0.3, 0.1]);
  } else if (b.kind === 'lighthouse') {
    for (let i = 0; i < 5; i++) mesh(g, GC, lm(i % 2 ? '#d84a3a' : '#f4f4f4'), [0, i * 4 + 2, 0], [2.4 - i * 0.2, 4, 2.4 - i * 0.2]);
    mesh(g, GS, lm('#ffee90', { emissive: '#ffee90', ei: 1 }), [0, 21, 0], [1.4, 1.4, 1.4]);
  } else {
    const dark = b.kind === 'citadel' || b.kind === 'lab' && b.color.startsWith('#3');
    const mt = new THREE.MeshLambertMaterial({ color: b.color, map: windowTexture(w, b.h), emissive: new THREE.Color('#ffcc66'), emissiveMap: null, emissiveIntensity: 0 });
    mt.userData.night = true;
    night.mats.push(mt);
    mesh(g, GB, mt, [0, b.h / 2, 0], [w, b.h, d]);
    mesh(g, GB, lm(b.roof), [0, b.h + 0.4, 0], [w * 1.04, 0.8, d * 1.04]);
    if (b.kind === 'citadel') {
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) mesh(g, GK, lm('#18181f'), [sx * b.hw * 0.8, b.h + 5, sz * b.hd * 0.8], [1.6, 10, 1.6]);
      mesh(g, GT, lm('#ff3a5a', { emissive: '#ff3a5a', ei: 1.2 }), [0, b.h + 3, 0], [b.hw * 1.1, b.hw * 1.1, 8], [Math.PI / 2, 0, 0]);
      mesh(g, GK, lm('#101018'), [0, b.h + 12, 0], [3, 20, 3]);
    } else if (!dark && b.kind === 'bldg') { mesh(g, GC, lm('#808890'), [b.hw * 0.4, b.h + 1.6, 0], [0.3, 3.2, 0.3]); }
    else if (b.kind === 'lab') { mesh(g, GS, lm('#aee8ff', { emissive: '#6ac8ff', ei: 0.5 }), [0, b.h + 1.2, 0], [3, 3, 3]); }
  }
  return g;
}

function prop(p: Prop): THREE.Group {
  const g = new THREE.Group();
  const y = heightAt(p.x, p.z);
  g.position.set(p.x, y, p.z);
  switch (p.kind) {
    case 'tent': mesh(g, GK, lm(p.color ?? '#4a4a58'), [0, p.h / 2, 0], [p.r, p.h, p.r]); mesh(g, GB, lm('#1a1a22'), [0, 0.9, p.r * 0.7], [0.9, 1.8, 0.1], [0.3, 0, 0]); break;
    case 'cage': {
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; mesh(g, GC, lm('#7a7a88'), [Math.cos(a) * p.r, p.h / 2, Math.sin(a) * p.r], [0.06, p.h, 0.06]); }
      mesh(g, GC, lm('#5a5a68'), [0, p.h, 0], [p.r + 0.1, 0.12, p.r + 0.1]); mesh(g, GC, lm('#5a5a68'), [0, 0.06, 0], [p.r + 0.1, 0.12, p.r + 0.1]);
      mesh(g, GK, lm('#4a4a58'), [0, p.h + 0.5, 0], [p.r + 0.1, 0.9, p.r + 0.1]); g.name = 'cage:' + p.id; break;
    }
    case 'pillar': mesh(g, GC, lm(p.color ?? '#a8a898'), [0, p.h / 2, 0], [p.r, p.h, p.r]); mesh(g, GC, lm('#8a8a7a'), [0, 0.2, 0], [p.r * 1.3, 0.4, p.r * 1.3]); mesh(g, GB, lm('#4aa84a'), [0.1, p.h * 0.5, 0.2], [p.r * 0.5, p.h * 0.4, p.r * 0.5], [0.1, 0.5, 0.1]); break;
    case 'crate': mesh(g, GB, lm('#8a6a3a'), [0, p.h / 2, 0], [p.r * 1.6, p.h, p.r * 1.6]); break;
    case 'banner': mesh(g, GC, lm('#4a4a50'), [0, p.h / 2, 0], [0.1, p.h, 0.1]); mesh(g, GB, lm('#4a2a6a'), [0.6, p.h - 1.2, 0], [1.2, 2, 0.05]); mesh(g, GT, lm('#ffd84a', { emissive: '#aa8820', ei: 0.5 }), [0.6, p.h - 1.2, 0.04], [0.4, 0.4, 1]); break;
    case 'stone': mesh(g, GD, lm(p.color ?? '#8a9a88'), [0, p.h * 0.5, 0], [p.r, p.h * 0.55, p.r]); break;
    default: mesh(g, GC, lm('#888'), [0, p.h / 2, 0], [p.r, p.h, p.r]);
  }
  return g;
}

function floating(f: typeof FLOATING[0], idx: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(f.x, f.y, f.z);
  mesh(g, GC, lm('#7ccf55'), [0, -0.6, 0], [f.r, 1.2, f.r]);
  mesh(g, GK, lm('#7a6a58'), [0, -6.6, 0], [f.r * 0.98, 10.8, f.r * 0.98], [Math.PI, 0, 0]);
  const rng = mulberry32(idx * 31 + 5);
  for (let i = 0; i < 4 + Math.floor(f.r / 6); i++) { const a = rng() * 6.28, d = rng() * f.r * 0.75; mesh(g, GK, lm('#3a8a4a'), [Math.cos(a) * d, 3, Math.sin(a) * d], [1.8, 5, 1.8]); mesh(g, GC, lm('#6a4a2a'), [Math.cos(a) * d, 0.8, Math.sin(a) * d], [0.25, 1.6, 0.25]); }
  for (let i = 0; i < 5; i++) { const a = rng() * 6.28; mesh(g, GK, lm('#6a5a4a'), [Math.cos(a) * f.r * 0.7, -14 - rng() * 8, Math.sin(a) * f.r * 0.7], [1.5, 4, 1.5], [Math.PI, 0, 0]); }
  mesh(g, GT, lm('#c8e8ff', { emissive: '#8ac8ff', ei: 0.8 }), [0, -4, 0], [f.r * 0.8, f.r * 0.8, 1], [Math.PI / 2, 0, 0]);
  if (idx === 0) {
    // Sky Temple
    mesh(g, GC, lm('#d8d4c4'), [0, 0.6, 0], [20, 1.2, 20]); mesh(g, GC, lm('#c8c4b4'), [0, 1.6, 0], [16, 1, 16]);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; mesh(g, GC, lm('#e8e4d4'), [Math.cos(a) * 13, 8, Math.sin(a) * 13], [0.9, 14, 0.9]); mesh(g, GB, lm('#d0ccbc'), [Math.cos(a) * 13, 15.2, Math.sin(a) * 13], [2, 0.8, 2]); }
    mesh(g, GT, lm('#ffd84a', { emissive: '#ffb020', ei: 0.9 }), [0, 16, 0], [14, 14, 1], [Math.PI / 2, 0, 0]);
    mesh(g, GS, lm('#aaf0ff', { emissive: '#6ae0ff', ei: 1.4 }), [0, 6, 0], [2.2, 2.2, 2.2]);
    mesh(g, GK, lm('#e8e4d4'), [0, 22, 0], [12, 8, 12]).scale.set(12, 4, 12);
  } else if (idx === 1) {
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; mesh(g, GC, lm('#d8d4c4'), [Math.cos(a) * 7, 3, Math.sin(a) * 7], [0.7, 6, 0.7]); }
    mesh(g, GB, lm('#d0ccbc'), [0, 6.4, 0], [16, 0.8, 16]); mesh(g, GS, lm('#ffe8aa', { emissive: '#ffcc66', ei: 1.2 }), [0, 1.6, 0], [1, 1, 1]);
  }
  return g;
}

function dome(i: number, far: boolean): THREE.Group {
  const [dx, dz] = domePos(i);
  const def = SANCT_DOMES[i];
  const g = new THREE.Group();
  const y = heightAt(dx, dz);
  g.position.set(dx, y, dz);
  mesh(g, GH, lm('#aef0ff', { opacity: 0.22, side: THREE.DoubleSide }), [0, 0, 0], [DOME_R, DOME_R * 0.75, DOME_R]);
  for (let k = 0; k < 6; k++) { const t = new THREE.Mesh(GT, lm('#d8f8ff', { opacity: 0.6 })); t.scale.set(DOME_R, DOME_R * 0.75, 1); t.rotation.y = (k / 6) * Math.PI; g.add(t); }
  mesh(g, GT, lm('#e8f8ff'), [0, 0.1, 0], [DOME_R, DOME_R, 1], [Math.PI / 2, 0, 0]);
  const floor = mesh(g, GC, lm(def.color), [0, 0.05, 0], [DOME_R - 0.5, 0.2, DOME_R - 0.5]);
  floor.receiveShadow = true;
  if (!far) {
    const rng = mulberry32(i * 77 + 3);
    if (def.id === 'forest') for (let k = 0; k < 9; k++) { const a = rng() * 6.28, d = 4 + rng() * 11; mesh(g, GC, lm('#6a4a2a'), [Math.cos(a) * d, 2, Math.sin(a) * d], [0.35, 4, 0.35]); mesh(g, GK, lm('#2f8a3a'), [Math.cos(a) * d, 5.5, Math.sin(a) * d], [2.2, 5, 2.2]); }
    if (def.id === 'grass') for (let k = 0; k < 30; k++) { const a = rng() * 6.28, d = rng() * 16; mesh(g, GS, lm(['#ff8aa8', '#ffe04a', '#ffffff', '#a88aff'][k % 4]), [Math.cos(a) * d, 0.35, Math.sin(a) * d], [0.2, 0.2, 0.2]); }
    if (def.id === 'water') { mesh(g, GC, lm('#3fa8e8', { opacity: 0.85 }), [0, 0.42, 0], [10, 0.1, 10]); mesh(g, GT, lm('#8a8a98'), [0, 0.45, 0], [10, 10, 5], [Math.PI / 2, 0, 0]); for (let k = 0; k < 5; k++) { const a = k * 1.3; mesh(g, GD, lm('#8a8a98'), [Math.cos(a) * 12, 0.6, Math.sin(a) * 12], [1.4, 1, 1.4]); } }
    if (def.id === 'mountain') for (let k = 0; k < 6; k++) { const a = rng() * 6.28, d = 3 + rng() * 11; mesh(g, GK, lm('#8a8a98'), [Math.cos(a) * d, 3, Math.sin(a) * d], [2.5 + rng() * 2, 6 + rng() * 4, 2.5 + rng() * 2]); mesh(g, GK, lm('#f4f8ff'), [Math.cos(a) * d, 6.5, Math.sin(a) * d], [1.2, 1.6, 1.2]); }
    if (def.id === 'tropical') for (let k = 0; k < 7; k++) { const a = rng() * 6.28, d = 4 + rng() * 11; mesh(g, GC, lm('#a8844a'), [Math.cos(a) * d, 2.5, Math.sin(a) * d], [0.25, 5, 0.25], [0.15, 0, 0.1]); mesh(g, GK, lm('#3aaa4a'), [Math.cos(a) * d, 5.2, Math.sin(a) * d], [2.6, 0.9, 2.6]); }
  }
  return g;
}
function hub(): THREE.Group {
  const g = new THREE.Group();
  const y = heightAt(SANCT_POS[0], SANCT_POS[1]);
  g.position.set(SANCT_POS[0], y, SANCT_POS[1]);
  mesh(g, GH, lm('#d8f0ff', { opacity: 0.2, side: THREE.DoubleSide }), [0, 0, 0], [13, 11, 13]);
  mesh(g, GC, lm('#e8e8f0'), [0, 0.1, 0], [12, 0.3, 12]);
  mesh(g, GS, lm('#ffffff', { emissive: '#aaf0ff', ei: 0.9 }), [0, 5, 0], [1.2, 1.2, 1.2]);
  mesh(g, GT, lm('#aaf0ff', { emissive: '#7ae0ff', ei: 1 }), [0, 5, 0], [2.4, 2.4, 1]);
  mesh(g, GC, lm('#c8c8d8'), [0, 2, 0], [0.5, 4, 0.5]);
  for (let i = 0; i < SANCT_DOMES.length; i++) {
    const [dx, dz] = domePos(i);
    const lx = dx - SANCT_POS[0], lz = dz - SANCT_POS[1], dl = Math.hypot(lx, lz), len = dl - DOME_R - 11;
    const dir = new THREE.Vector3(lx / dl, 0, lz / dl);
    const t = new THREE.Mesh(GC, lm('#bfeaff', { opacity: 0.25 })); t.scale.set(3, len, 3);
    t.position.set(dir.x * (11 + len / 2), 1.5, dir.z * (11 + len / 2)); t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.add(t);
    mesh(g, GB, lm(SANCT_DOMES[i].color, { emissive: SANCT_DOMES[i].color, ei: 0.4 }), [lx * 0.2, 0.3, lz * 0.2], [1.2, 0.2, 1.2]);
  }
  return g;
}

function gate(): THREE.Group {
  const g = new THREE.Group();
  g.position.set(GATE_POS[0], heightAt(GATE_POS[0], GATE_POS[1]), GATE_POS[1]);
  const ring = mesh(g, GT, lm('#c8c8d8', { emissive: '#6ad8ff', ei: 0.5 }), [0, 4, 0], [4.2, 4.2, 3]);
  ring.name = 'gatering';
  mesh(g, GT, lm('#ffffff', { emissive: '#7affd8', ei: 1.2 }), [0, 4, 0], [3.4, 3.4, 1.2]).name = 'gateglow';
  const sw = mesh(g, GS, lm('#aaffe8', { opacity: 0.25 }), [0, 4, 0], [3.4, 3.4, 0.2]); sw.name = 'gateportal';
  mesh(g, GC, lm('#b8b8c8'), [0, 0.15, 0], [6, 0.3, 6]);
  return g;
}

function hiddenProp(h: Hidden): THREE.Group {
  const g = new THREE.Group();
  const y = heightAt(h.x, h.z);
  g.position.set(h.x, y, h.z);
  const rng = mulberry32(h.x * 3 + h.z);
  switch (h.kind) {
    case 'cave': case 'ucave':
      for (let i = 0; i < 9; i++) { const a = -0.2 + (i / 8) * Math.PI * 1.4; mesh(g, GD, lm('#6a6a74'), [Math.cos(a) * 7, 2.5, Math.sin(a) * 7 - 1], [3.2, 4 + rng() * 2, 3.2]); }
      mesh(g, GD, lm('#6a6a74'), [0, 7, -2], [8, 3, 6]); mesh(g, GS, lm('#08080c'), [0, 2.4, 5.5], [3.4, 3.2, 1.2]);
      for (let i = 0; i < 6; i++) mesh(g, GK, lm(h.kind === 'ucave' ? '#ffe8f8' : '#aaf0ff', { emissive: h.kind === 'ucave' ? '#ffd0f0' : '#7ae0ff', ei: 1.1 }), [(i - 2.5) * 1.5, 0.8, 4], [0.3, 1.4, 0.3]);
      break;
    case 'clearing': for (let i = 0; i < 18; i++) { const a = rng() * 6.28, d = 3 + rng() * 12; mesh(g, GS, lm(['#ffe84a', '#aaffaa', '#ffaaee'][i % 3], { emissive: '#ffee80', ei: 1.2 }), [Math.cos(a) * d, 0.6 + rng() * 3, Math.sin(a) * d], [0.18, 0.18, 0.18]); } mesh(g, GC, lm('#9ad050'), [0, 0.04, 0], [h.r * 0.7, 0.1, h.r * 0.7]); break;
    case 'ruin': mesh(g, GB, lm('#a8a898'), [0, 0.7, 0], [3.2, 1.4, 3.2]); mesh(g, GB, lm('#8a8a7a'), [0, 1.8, 0], [2, 0.8, 2]); mesh(g, GT, lm('#7affd8', { emissive: '#4affc0', ei: 1 }), [0, 3.5, 0], [1.4, 1.4, 1], [0, 0, 0]); break;
    case 'reef': for (let i = 0; i < 26; i++) { const a = rng() * 6.28, d = rng() * h.r; const c = ['#ff6a8a', '#ffb84a', '#c86aff', '#4ad8c8'][i % 4]; mesh(g, GK, lm(c, { emissive: c, ei: 0.25 }), [Math.cos(a) * d, 1.5, Math.sin(a) * d], [0.7 + rng(), 2 + rng() * 3, 0.7 + rng()]); mesh(g, GS, lm(c), [Math.cos(a + 1) * d, 0.8, Math.sin(a + 1) * d], [1.3, 1, 1.3]); } break;
    case 'sunken': for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; mesh(g, GC, lm('#7a8a80'), [Math.cos(a) * 10, 4, Math.sin(a) * 10], [0.9, 8 - (i % 3) * 2.5, 0.9]); } mesh(g, GB, lm('#6a7a70'), [0, 0.6, 0], [8, 1.2, 8]); mesh(g, GT, lm('#6affd8', { emissive: '#3affc0', ei: 1.2 }), [0, 4, 0], [3, 3, 1]); mesh(g, GS, lm('#aaffee', { emissive: '#6affd8', ei: 1.4 }), [0, 2.5, 0], [0.8, 0.8, 0.8]); break;
    case 'trench': for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; mesh(g, GD, lm('#2a2a38'), [Math.cos(a) * 18, 5, Math.sin(a) * 18], [5, 10, 5]); } mesh(g, GS, lm('#ffee90', { emissive: '#ffcc40', ei: 1.5 }), [0, 4, 0], [0.7, 0.7, 0.7]); break;
    case 'waterfall': {
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; mesh(g, GD, lm('#6d7a72'), [Math.cos(a) * 11, 1.5, Math.sin(a) * 11], [3 + rng() * 2, 3 + rng() * 3, 3]); }
      mesh(g, GB, lm('#6d7a72'), [0, 11, -5], [20, 14, 5]);
      for (let i = 0; i < 5; i++) mesh(g, GB, lm('#bfe9ff', { emissive: '#3aa8ff', ei: 0.4, opacity: 0.62 }), [(i - 2) * 2.4, 5, -2], [1.9, 12, 0.35]);
      mesh(g, GC, lm('#8fdcff', { opacity: 0.6 }), [0, 0.3, 3], [9, 0.35, 7]);
      for (let i = 0; i < 8; i++) mesh(g, GS, lm('#ffffff', { opacity: 0.3 }), [(rng() - 0.5) * 14, 1 + rng() * 3, 3 + (rng() - 0.5) * 8], [1.4 + rng() * 1.5, 1.2, 1.4 + rng()]);
      break;
    }
    case 'lake': case 'spring': {
      const warm = h.kind === 'spring';
      mesh(g, GC, lm(warm ? '#a8e8e0' : '#6fc8e8', { opacity: 0.75 }), [0, 0.15, 0], [h.r * 0.75, 0.25, h.r * 0.6]);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, d = h.r * (0.72 + rng() * 0.2); mesh(g, GD, lm(warm ? '#8a6a58' : '#6f7a62'), [Math.cos(a) * d, 0.6, Math.sin(a) * d], [1.3 + rng(), 0.9 + rng(), 1.3 + rng()]); }
      if (warm) for (let i = 0; i < 9; i++) mesh(g, GS, lm('#ffffff', { opacity: 0.28 }), [(rng() - 0.5) * h.r, 1.5 + rng() * 3, (rng() - 0.5) * h.r], [1.6 + rng(), 1.3, 1.6 + rng()]);
      else for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, d = h.r * 0.7; mesh(g, GK, lm('#6fbf4a'), [Math.cos(a) * d, 0.9, Math.sin(a) * d], [0.25, 1.8 + rng(), 0.25]); }
      break;
    }
    case 'island': {
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, d = 5 + rng() * h.r * 0.6; mesh(g, GC, lm('#e8d9a8'), [Math.cos(a) * d, 0.3, Math.sin(a) * d], [3 + rng() * 3, 0.6, 2.5 + rng() * 2]); mesh(g, GK, lm('#4aa84a'), [Math.cos(a) * d, 2.2, Math.sin(a) * d], [0.6, 3.5 + rng() * 2, 0.6]); }
      mesh(g, GS, lm('#ffe8a0', { emissive: '#ffd84a', ei: 0.8 }), [0, 2, 0], [1.6, 1.6, 1.6]);
      break;
    }
    case 'city': {
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, d = h.r * 0.6; mesh(g, GB, lm('#9aa4b8'), [Math.cos(a) * d, 3, Math.sin(a) * d], [1.2, 6, 1.2]); mesh(g, GS, lm('#ffe9a8', { emissive: '#ffcc66', ei: 1 }), [Math.cos(a) * d, 6.4, Math.sin(a) * d], [0.7, 0.7, 0.7]); }
      mesh(g, GT, lm('#7affd8', { emissive: '#3affc0', ei: 0.8 }), [0, 3.5, 0], [4, 4, 1], [Math.PI / 2, 0, 0]);
      break;
    }
  }
  return g;
}

function arenaProps(a: typeof ARENAS[0]): THREE.Group | null {
  if (a.y) return null;
  const g = new THREE.Group();
  g.position.set(a.x, heightAt(a.x, a.z) + 0.08, a.z);
  const ring = mesh(g, GT, lm('#ffffff', { emissive: a.mech === 'lava' ? '#ff5a1a' : a.mech === 'storm' ? '#ffe84a' : a.mech === 'whirl' ? '#4ac8ff' : '#6aff8a', ei: 1.1 }), [0, 0, 0], [a.r, a.r, 1], [Math.PI / 2, 0, 0]);
  ring.scale.z = 1;
  if (a.mech === 'storm') for (let i = 0; i < 4; i++) { const ang = (i / 4) * Math.PI * 2 + 0.78; mesh(g, GC, lm('#6a6a80'), [Math.cos(ang) * a.r * 0.75, 4, Math.sin(ang) * a.r * 0.75], [0.3, 8, 0.3]); mesh(g, GS, lm('#ffee60', { emissive: '#ffe030', ei: 1.4 }), [Math.cos(ang) * a.r * 0.75, 8.4, Math.sin(ang) * a.r * 0.75], [0.6, 0.6, 0.6]); }
  if (a.mech === 'lava') for (let i = 0; i < 8; i++) { const ang = (i / 8) * Math.PI * 2; mesh(g, GD, lm('#2a1a1a'), [Math.cos(ang) * a.r * 0.5, 0.6, Math.sin(ang) * a.r * 0.5], [2.2, 0.9, 2.2]); }
  return g;
}

function updraft(u: [number, number, number, number]): THREE.Group {
  const g = new THREE.Group();
  const y = Math.max(heightAt(u[0], u[1]), 0);
  g.position.set(u[0], y, u[1]);
  const h = u[3] - y;
  const m = mesh(g, GC, new THREE.MeshBasicMaterial({ color: '#c8f0ff', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }), [0, h / 2, 0], [u[2], h, u[2]]);
  m.name = 'updraft';
  for (let i = 0; i < 6; i++) mesh(g, GT, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false }), [0, (i / 6) * h, 0], [u[2] * 0.95, u[2] * 0.95, 1], [Math.PI / 2, 0, 0]).name = 'updraftring';
  return g;
}

function waterfall(): THREE.Group {
  const g = new THREE.Group();
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; const x = -222 + t * 52, z = -190 + t * 36; pts.push(new THREE.Vector3(x, Math.max(heightAt(x, z), 0.1) + 0.5, z)); }
  for (let i = 0; i < 10; i++) {
    const a = pts[i], b = pts[i + 1];
    const m = new THREE.Mesh(GB, new THREE.MeshBasicMaterial({ color: '#e8f8ff', transparent: true, opacity: 0.55, depthWrite: false }));
    m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.set(4.5, 0.2, a.distanceTo(b) + 0.4); m.lookAt(b); m.rotateX(0); m.scale.set(4.5, 0.2, a.distanceTo(b) + 0.4);
    m.name = 'waterfall'; g.add(m);
  }
  return g;
}

// -------------------------------------------------------------------- index structures by chunk
type Task = { x: number; z: number; far: boolean; make: (far: boolean) => THREE.Object3D | null };
const tasks = new Map<string, Task[]>();
const ck = (x: number, z: number) => `${Math.floor(x / CH)},${Math.floor(z / CH)}`;
function reg(x: number, z: number, far: boolean, make: (far: boolean) => THREE.Object3D | null) {
  const k = ck(x, z); const a = tasks.get(k) ?? []; a.push({ x, z, far, make }); tasks.set(k, a);
}
BUILDINGS.forEach((b) => reg(b.x, b.z, b.h > 14 || b.kind === 'lighthouse' || b.kind === 'citadel' || b.id === 'facility', () => building(b)));
PROPS.forEach((p) => reg(p.x, p.z, false, () => prop(p)));
FLOATING.forEach((f, i) => reg(f.x, f.z, true, () => floating(f, i)));
SANCT_DOMES.forEach((_, i) => { const [x, z] = domePos(i); reg(x, z, true, (far) => dome(i, far)); });
reg(SANCT_POS[0], SANCT_POS[1], true, () => hub());
reg(GATE_POS[0], GATE_POS[1], false, () => gate());
HIDDEN.forEach((h) => reg(h.x, h.z, false, () => hiddenProp(h)));
ARENAS.forEach((a) => reg(a.x, a.z, false, () => arenaProps(a)));
UPDRAFTS.forEach((u) => reg(u[0], u[1], true, () => updraft(u)));
reg(-190, -170, false, () => waterfall());
void CITY_C; void PLAZA; void CAMPS; void DOME_DIST;

export function buildStructures(cx: number, cz: number, near: boolean): THREE.Group | null {
  const list = tasks.get(`${cx},${cz}`);
  if (!list) return null;
  const g = new THREE.Group();
  for (const t of list) {
    if (!near && !t.far) continue;
    const o = t.make(!near);
    if (o) g.add(o);
  }
  return g.children.length ? g : null;
}
/** find the visual cage object so it can be opened once the captive is freed */
export function disposeTree(o: THREE.Object3D) {
  o.traverse((n) => {
    const m = n as THREE.Mesh;
    if (!m.isMesh) return;
    if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      if (!mat?.userData.night) continue;
      const i = night.mats.indexOf(mat as THREE.MeshLambertMaterial);
      if (i >= 0) night.mats.splice(i, 1);
      const map = (mat as THREE.MeshLambertMaterial).map;
      if (map && map !== winTex) map.dispose();
      mat.dispose();
    }
  });
}
