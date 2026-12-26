import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* ------------------------------------------------------------------ materials */

let gradient: THREE.DataTexture | null = null;
function gradientMap() {
  if (!gradient) {
    const data = new Uint8Array([90, 150, 215, 255]);
    gradient = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
    gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
    gradient.needsUpdate = true;
  }
  return gradient;
}

export function toonMat(rim: number, params: THREE.MeshToonMaterialParameters = {}) {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradientMap(), ...params });
  const rimColor = { value: new THREE.Color(rim) };
  m.userData.rim = rimColor;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = rimColor;
    sh.fragmentShader = 'uniform vec3 uRim;\n' + sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      totalEmissiveRadiance += uRim * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0) * 0.9;`,
    );
  };
  m.customProgramCacheKey = () => 'toon-rim';
  return m;
}

const outlineMat = new THREE.MeshBasicMaterial({ color: 0x0b0616, side: THREE.BackSide });
const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });

/* ------------------------------------------------------------------ part builder */

interface Part {
  g: THREE.BufferGeometry;
  c: number;
  p: [number, number, number];
  r?: [number, number, number];
  s?: [number, number, number];
  glow?: number;
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt: number, rb: number, h: number, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg);
const sph = (r: number, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
const cone = (r: number, h: number, seg = 6) => new THREE.ConeGeometry(r, h, seg);
const rock = (r: number) => new THREE.DodecahedronGeometry(r, 0);

const geoCache = new Map<string, { solid?: THREE.BufferGeometry; line?: THREE.BufferGeometry; glow?: THREE.BufferGeometry }>();

function bake(parts: Part[], grow: number, glowOnly: boolean) {
  const list: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const part of parts) {
    if (!!part.glow !== glowOnly) continue;
    const g = part.g.index ? part.g.toNonIndexed() : part.g.clone();
    g.deleteAttribute('uv');
    const s = new THREE.Vector3(...(part.s ?? [1, 1, 1]));
    if (grow) {
      g.computeBoundingBox();
      const size = g.boundingBox!.getSize(new THREE.Vector3()).multiply(s);
      s.x *= 1 + grow / Math.max(0.04, size.x);
      s.y *= 1 + grow / Math.max(0.04, size.y);
      s.z *= 1 + grow / Math.max(0.04, size.z);
    }
    e.set(...(part.r ?? [0, 0, 0]));
    m.compose(new THREE.Vector3(...part.p), q.setFromEuler(e), s);
    g.applyMatrix4(m);
    const col = new THREE.Color(part.c);
    if (part.glow) col.multiplyScalar(part.glow);
    const n = g.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.toArray(arr, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    list.push(g);
  }
  if (!list.length) return undefined;
  const merged = mergeGeometries(list)!;
  list.forEach((g) => g.dispose());
  return merged;
}

function meshFor(key: string, parts: Part[], mat: THREE.Material, parent: THREE.Object3D, shadow: boolean) {
  let c = geoCache.get(key);
  if (!c) {
    c = { solid: bake(parts, 0, false), line: bake(parts, 0.05, false), glow: bake(parts, 0, true) };
    geoCache.set(key, c);
  }
  if (c.solid) {
    const m = new THREE.Mesh(c.solid, mat);
    m.castShadow = shadow;
    parent.add(m);
  }
  if (c.line) parent.add(new THREE.Mesh(c.line, outlineMat));
  if (c.glow) parent.add(new THREE.Mesh(c.glow, glowMat));
}

/* ------------------------------------------------------------------ rigs */

export const JOINTS = ['torso', 'head', 'ar', 'fr', 'wr', 'al', 'fl', 'wl', 'lr', 'sr', 'll', 'sl', 'cape'] as const;
export type Joint = (typeof JOINTS)[number];
type V3 = [number, number, number];
export type Pose = Partial<Record<Joint, V3>> & { y?: number; spin?: number; pitch?: number; roll?: number };
export type Style = 'hero' | 'goblin' | 'knight' | 'assassin' | 'mage' | 'golem' | 'boss';

export interface Rig {
  root: THREE.Group;
  body: THREE.Group;
  j: Record<Joint, THREE.Group>;
  hip: number;
  mat: THREE.MeshToonMaterial;
  cur: Record<string, number>;
}

interface Build {
  hip: number; torso: number; sw: number; hw: number; ua: number; fa: number; th: number; sh: number; scale: number; rim: number;
  parts: Partial<Record<Joint | 'hips', Part[]>>;
}

function humanoid(style: Style): Build {
  const b: Build = { hip: 0.98, torso: 0.62, sw: 0.34, hw: 0.14, ua: 0.36, fa: 0.36, th: 0.47, sh: 0.5, scale: 1, rim: 0x3a6cff, parts: {} };
  const P = b.parts;
  const limbs = (skin: number, cloth: number, boot: number, glove: number, thick = 1) => {
    for (const s of ['r', 'l'] as const) {
      P[`a${s}`] = [{ g: cyl(0.095 * thick, 0.075 * thick, b.ua), c: cloth, p: [0, -b.ua / 2, 0] }, { g: sph(0.11 * thick), c: cloth, p: [0, 0, 0] }];
      P[`f${s}`] = [{ g: cyl(0.075 * thick, 0.06 * thick, b.fa * 0.6), c: skin, p: [0, -b.fa * 0.3, 0] }, { g: cyl(0.095 * thick, 0.075 * thick, b.fa * 0.5), c: glove, p: [0, -b.fa * 0.68, 0] }];
      P[`w${s}`] = [{ g: box(0.11 * thick, 0.12 * thick, 0.12 * thick), c: glove, p: [0, -0.02, 0] }];
      P[`l${s}`] = [{ g: cyl(0.13 * thick, 0.095 * thick, b.th), c: cloth, p: [0, -b.th / 2, 0] }];
      P[`s${s}`] = [
        { g: cyl(0.095 * thick, 0.08 * thick, b.sh * 0.5), c: cloth, p: [0, -b.sh * 0.22, 0] },
        { g: cyl(0.115 * thick, 0.095 * thick, b.sh * 0.55), c: boot, p: [0, -b.sh * 0.68, 0] },
        { g: box(0.18 * thick, 0.11 * thick, 0.3 * thick), c: boot, p: [0, -b.sh + 0.04, 0.06] },
      ];
    }
  };
  const eyes = (c: number, y: number, z: number, x = 0.085, glow = 2.6): Part[] => [
    { g: box(0.07, 0.035, 0.02), c, p: [x, y, z], r: [0, 0, 0.18], glow },
    { g: box(0.07, 0.035, 0.02), c, p: [-x, y, z], r: [0, 0, -0.18], glow },
  ];

  if (style === 'hero') {
    const coat = 0x1f2d66, white = 0xe8ecff, gold = 0xffc14d, skin = 0xffd2b0, hair = 0xf2f4ff, dark = 0x2a2438;
    b.rim = 0x4aa8ff;
    limbs(skin, coat, dark, dark);
    P.ar!.push({ g: box(0.22, 0.12, 0.24), c: white, p: [-0.04, 0.05, 0], r: [0, 0, 0.3] }, { g: box(0.23, 0.035, 0.25), c: gold, p: [-0.05, -0.02, 0], r: [0, 0, 0.3] });
    P.al!.push({ g: box(0.18, 0.09, 0.2), c: white, p: [0.03, 0.04, 0], r: [0, 0, -0.3] });
    P.hips = [{ g: cyl(0.2, 0.21, 0.18), c: dark, p: [0, 0, 0], s: [1.1, 1, 0.8] }, { g: box(0.44, 0.06, 0.34), c: gold, p: [0, 0.08, 0] },
      { g: box(0.16, 0.45, 0.04), c: coat, p: [0.16, -0.22, -0.16], r: [0.2, 0, 0.1] }, { g: box(0.16, 0.45, 0.04), c: coat, p: [-0.16, -0.22, -0.16], r: [0.2, 0, -0.1] },
      { g: box(0.12, 0.34, 0.03), c: white, p: [0, -0.18, 0.16], r: [-0.1, 0, 0] }];
    P.torso = [
      { g: cyl(0.27, 0.18, b.torso), c: coat, p: [0, b.torso / 2, 0], s: [1.12, 1, 0.72] },
      { g: box(0.2, 0.42, 0.05), c: white, p: [0, 0.34, 0.17], r: [-0.07, 0, 0] },
      { g: box(0.04, 0.5, 0.05), c: gold, p: [0.13, 0.34, 0.185], r: [-0.07, 0, -0.14] },
      { g: box(0.04, 0.5, 0.05), c: gold, p: [-0.13, 0.34, 0.185], r: [-0.07, 0, 0.14] },
      { g: sph(0.05), c: 0x55ddff, p: [0, 0.46, 0.205], glow: 3 },
      { g: cyl(0.13, 0.17, 0.12), c: 0xd63350, p: [0, b.torso + 0.01, 0] },
    ];
    P.head = [
      { g: sph(0.2, 14, 12), c: skin, p: [0, 0.22, 0], s: [0.95, 1.08, 0.95] },
      { g: sph(0.22, 12, 10), c: hair, p: [0, 0.3, -0.075], s: [1.04, 0.95, 1] },
      ...eyes(0x2a9cff, 0.215, 0.195, 0.075, 1.6),
      { g: cone(0.08, 0.3, 4), c: hair, p: [0.05, 0.4, 0.14], r: [1.9, 0, 0.5] },
      { g: cone(0.08, 0.32, 4), c: hair, p: [-0.09, 0.39, 0.13], r: [2.0, 0, -0.35] },
      { g: cone(0.1, 0.34, 4), c: hair, p: [0, 0.48, -0.08], r: [-0.7, 0, 0.1] },
      { g: cone(0.09, 0.34, 4), c: hair, p: [0.16, 0.37, -0.1], r: [-0.8, 0, -0.9] },
      { g: cone(0.09, 0.34, 4), c: hair, p: [-0.16, 0.37, -0.1], r: [-0.8, 0, 0.9] },
      { g: cone(0.11, 0.46, 4), c: hair, p: [0, 0.2, -0.2], r: [-2.5, 0, 0] },
    ];
    P.cape = [
      { g: box(0.42, 0.55, 0.03), c: 0xd63350, p: [0, -0.26, 0] },
      { g: box(0.3, 0.45, 0.028), c: 0xb0243f, p: [0.05, -0.7, -0.02], r: [0, 0, 0.08] },
      { g: box(0.43, 0.04, 0.035), c: gold, p: [0, -0.5, 0] },
    ];
  } else if (style === 'goblin') {
    const skin = 0x72b84a, leather = 0x6a3f2a, dark = 0x34261f;
    Object.assign(b, { hip: 0.68, torso: 0.46, sw: 0.3, ua: 0.3, fa: 0.3, th: 0.32, sh: 0.34, rim: 0x6fae2a });
    limbs(skin, skin, dark, leather, 1.05);
    P.hips = [{ g: cyl(0.19, 0.23, 0.22, 6), c: leather, p: [0, -0.02, 0] }];
    P.torso = [{ g: sph(0.26), c: skin, p: [0, 0.22, 0], s: [1.05, 1.1, 0.85] }, { g: box(0.44, 0.12, 0.34), c: leather, p: [0, 0.2, 0.02], r: [0, 0, 0.55] }, { g: cone(0.1, 0.2, 5), c: 0x8a8f9a, p: [0.27, 0.42, 0], r: [0, 0, -0.8] }];
    P.head = [
      { g: sph(0.24), c: skin, p: [0, 0.2, 0.02], s: [1.1, 0.95, 1] },
      { g: cone(0.09, 0.42, 4), c: skin, p: [0.34, 0.24, -0.02], r: [0, 0, -1.85] },
      { g: cone(0.09, 0.42, 4), c: skin, p: [-0.34, 0.24, -0.02], r: [0, 0, 1.85] },
      { g: cone(0.06, 0.18, 4), c: skin, p: [0, 0.16, 0.27], r: [1.8, 0, 0] },
      { g: cone(0.025, 0.09, 4), c: 0xfff1c9, p: [0.09, 0.07, 0.22] },
      { g: cone(0.025, 0.09, 4), c: 0xfff1c9, p: [-0.09, 0.07, 0.22] },
      { g: cyl(0.2, 0.25, 0.14, 7), c: 0x5a5f6e, p: [0, 0.38, 0] },
      ...eyes(0xff3b30, 0.23, 0.25, 0.09),
    ];
    P.wr!.push({ g: cyl(0.03, 0.03, 0.22), c: dark, p: [0, 0, 0.06], r: [Math.PI / 2, 0, 0] }, { g: box(0.05, 0.22, 0.52), c: 0xaab4c4, p: [0, 0.04, 0.42] });
  } else if (style === 'knight') {
    const steel = 0x6c7896, dark = 0x2b3049, gold = 0xc9a24a, cloth = 0x2a3f8f;
    Object.assign(b, { hip: 1.1, torso: 0.72, sw: 0.46, hw: 0.19, ua: 0.4, fa: 0.4, th: 0.52, sh: 0.58, scale: 1.08, rim: 0x5577ff });
    limbs(steel, dark, steel, steel, 1.45);
    P.ar!.push({ g: sph(0.22, 8, 6), c: steel, p: [-0.04, 0.04, 0], s: [1.1, 0.8, 1.1] }, { g: cone(0.07, 0.2, 5), c: gold, p: [-0.14, 0.18, 0], r: [0, 0, 0.7] });
    P.al!.push({ g: sph(0.22, 8, 6), c: steel, p: [0.04, 0.04, 0], s: [1.1, 0.8, 1.1] });
    P.hips = [{ g: cyl(0.26, 0.34, 0.3, 8), c: dark, p: [0, -0.04, 0] }, { g: box(0.2, 0.55, 0.04), c: cloth, p: [0, -0.28, 0.3] }];
    P.torso = [{ g: cyl(0.42, 0.27, 0.72, 8), c: steel, p: [0, 0.36, 0], s: [1.05, 1, 0.78] }, { g: box(0.24, 0.62, 0.06), c: cloth, p: [0, 0.3, 0.29], r: [-0.12, 0, 0] }, { g: sph(0.07), c: gold, p: [0, 0.5, 0.33] }];
    P.head = [{ g: cyl(0.2, 0.23, 0.38, 8), c: steel, p: [0, 0.22, 0] }, { g: sph(0.2, 8, 6), c: steel, p: [0, 0.4, 0], s: [1, 0.7, 1] },
      { g: box(0.28, 0.05, 0.02), c: 0x66aaff, p: [0, 0.25, 0.22], glow: 2.5 }, { g: box(0.06, 0.22, 0.42), c: 0xc23a4a, p: [0, 0.55, -0.08], r: [0.25, 0, 0] }];
    P.wl!.push({ g: box(0.82, 1.15, 0.09), c: dark, p: [0, 0.1, 0.16] }, { g: box(0.7, 1.02, 0.1), c: cloth, p: [0, 0.1, 0.17] }, { g: box(0.1, 0.9, 0.12), c: gold, p: [0, 0.1, 0.18] }, { g: box(0.55, 0.1, 0.12), c: gold, p: [0, 0.3, 0.18] });
    P.wr!.push({ g: cyl(0.035, 0.035, 0.3), c: dark, p: [0, 0, 0.02], r: [Math.PI / 2, 0, 0] }, { g: box(0.3, 0.07, 0.06), c: gold, p: [0, 0, 0.19] }, { g: box(0.04, 0.14, 1.15), c: 0xcfd8ea, p: [0, 0, 0.8] });
    P.cape = [{ g: box(0.66, 1.05, 0.04), c: cloth, p: [0, -0.52, 0] }];
  } else if (style === 'assassin') {
    const black = 0x1a1428, purple = 0x4b2580, steel = 0xb9a8e0;
    Object.assign(b, { rim: 0xa04dff });
    limbs(0x8a7aa8, black, black, purple, 0.9);
    P.hips = [{ g: cyl(0.18, 0.2, 0.16), c: purple, p: [0, 0, 0] }, { g: box(0.14, 0.55, 0.03), c: purple, p: [0.1, -0.28, -0.14], r: [0.25, 0, 0.12] }, { g: box(0.14, 0.45, 0.03), c: black, p: [-0.12, -0.24, -0.14], r: [0.25, 0, -0.12] }];
    P.torso = [{ g: cyl(0.23, 0.16, 0.62), c: black, p: [0, 0.31, 0], s: [1.1, 1, 0.75] }, { g: box(0.08, 0.66, 0.34), c: purple, p: [0, 0.34, 0], r: [0, 0, 0.55] }];
    P.head = [{ g: sph(0.17), c: 0x241a36, p: [0, 0.2, 0.02] }, { g: cone(0.3, 0.55, 6), c: purple, p: [0, 0.33, -0.08], r: [-0.3, 0, 0] }, ...eyes(0xd05cff, 0.22, 0.19, 0.07, 3.5),
      { g: box(0.24, 0.12, 0.08), c: black, p: [0, 0.11, 0.14] }];
    for (const s of ['wr', 'wl'] as const) P[s]!.push({ g: cyl(0.025, 0.025, 0.2), c: black, p: [0, 0, 0.02], r: [Math.PI / 2, 0, 0] }, { g: box(0.025, 0.09, 0.62), c: steel, p: [0, 0, 0.42] }, { g: box(0.035, 0.02, 0.62), c: 0xc060ff, p: [0, 0.05, 0.42], glow: 2.5 });
    P.cape = [{ g: box(0.36, 0.7, 0.03), c: black, p: [0, -0.35, 0] }];
  } else if (style === 'mage') {
    const robe = 0x8f2233, trim = 0xffa63d, dark = 0x3a1420;
    Object.assign(b, { rim: 0xff6a2a });
    limbs(0xe0a080, robe, dark, dark);
    P.hips = [{ g: cyl(0.2, 0.52, 0.82, 10), c: robe, p: [0, -0.36, 0] }, { g: cyl(0.5, 0.54, 0.09, 10), c: trim, p: [0, -0.75, 0] }];
    P.torso = [{ g: cyl(0.25, 0.2, 0.62), c: robe, p: [0, 0.31, 0], s: [1.1, 1, 0.8] }, { g: box(0.1, 0.62, 0.05), c: trim, p: [0, 0.3, 0.2] }, { g: sph(0.065), c: 0xff8822, p: [0, 0.44, 0.23], glow: 3 }, { g: cyl(0.2, 0.3, 0.16, 8), c: dark, p: [0, 0.6, 0] }];
    P.head = [{ g: sph(0.18), c: 0x3a1c22, p: [0, 0.2, 0] }, ...eyes(0xffb020, 0.22, 0.17, 0.07, 3.5), { g: cyl(0.42, 0.42, 0.04, 12), c: dark, p: [0, 0.33, 0] }, { g: cone(0.26, 0.62, 10), c: robe, p: [0, 0.64, -0.05], r: [-0.2, 0, 0] }, { g: cyl(0.25, 0.27, 0.07, 10), c: trim, p: [0, 0.39, 0] }];
    P.wr!.push({ g: cyl(0.035, 0.035, 1.5), c: 0x4a2a1a, p: [0, 0, 0.3], r: [Math.PI / 2, 0, 0] }, { g: sph(0.14), c: 0xff7a20, p: [0, 0, 1.14], glow: 3.2 }, { g: cone(0.06, 0.24, 4), c: trim, p: [0, 0.14, 1.02], r: [0.5, 0, 0] }, { g: cone(0.06, 0.24, 4), c: trim, p: [0, -0.14, 1.02], r: [2.6, 0, 0] });
  } else if (style === 'golem') {
    const stone = 0x6e6680, dark = 0x4a4360, moss = 0x3f6b5a, core = 0x4dffd0;
    Object.assign(b, { hip: 1.55, torso: 1.35, sw: 1.1, hw: 0.42, ua: 0.85, fa: 1.0, th: 0.7, sh: 0.85, scale: 1.05, rim: 0x2a9a88 });
    for (const s of ['r', 'l'] as const) {
      const dir = s === 'r' ? -1 : 1;
      P[`a${s}`] = [{ g: rock(0.5), c: stone, p: [dir * 0.1, 0.05, 0] }, { g: rock(0.3), c: dark, p: [0, -0.5, 0], s: [1, 1.5, 1] }, { g: cone(0.14, 0.45, 4), c: core, p: [dir * 0.28, 0.48, -0.1], r: [0, 0, -dir * 0.5], glow: 1.8 }];
      P[`f${s}`] = [{ g: rock(0.42), c: stone, p: [0, -0.55, 0], s: [1, 1.45, 1] }, { g: box(0.55, 0.07, 0.55), c: core, p: [0, -0.35, 0], r: [0.1, 0.4, 0.1], glow: 1.5 }];
      P[`w${s}`] = [{ g: rock(0.46), c: dark, p: [0, -0.1, 0] }];
      P[`l${s}`] = [{ g: rock(0.34), c: dark, p: [0, -0.35, 0], s: [1, 1.4, 1] }];
      P[`s${s}`] = [{ g: rock(0.4), c: stone, p: [0, -0.4, 0], s: [1, 1.35, 1] }, { g: box(0.6, 0.3, 0.8), c: dark, p: [0, -0.72, 0.1] }];
    }
    P.hips = [{ g: rock(0.55), c: dark, p: [0, 0, 0], s: [1.25, 0.75, 1] }];
    P.torso = [{ g: rock(0.95), c: stone, p: [0, 0.82, 0], s: [1.2, 1, 0.82] }, { g: rock(0.55), c: dark, p: [0, 0.2, 0] }, { g: rock(0.45), c: moss, p: [0.5, 1.4, -0.3] }, { g: rock(0.35), c: moss, p: [-0.6, 1.3, -0.4] },
      { g: new THREE.OctahedronGeometry(0.34), c: core, p: [0, 0.85, 0.72], glow: 2.6, s: [1, 1.25, 0.6] }, { g: cone(0.2, 0.8, 5), c: core, p: [0.2, 1.6, -0.6], r: [-0.6, 0, -0.2], glow: 1.6 }, { g: cone(0.16, 0.6, 5), c: core, p: [-0.35, 1.5, -0.6], r: [-0.7, 0, 0.3], glow: 1.6 }];
    P.head = [{ g: rock(0.38), c: dark, p: [0, 0.22, 0.25] }, ...eyes(core, 0.25, 0.62, 0.14, 4)];
  } else {
    const arm = 0x241a33, dark = 0x120c1e, trim = 0x8a1e46, glow = 0xff2a6d, violet = 0xa040ff, bone = 0xcfc3d8;
    Object.assign(b, { hip: 1.15, torso: 0.82, sw: 0.56, hw: 0.2, ua: 0.48, fa: 0.5, th: 0.55, sh: 0.62, scale: 2.35, rim: 0xc02a8a });
    limbs(0x3a2a4a, arm, dark, dark, 1.55);
    for (const s of ['r', 'l'] as const) {
      const dir = s === 'r' ? -1 : 1;
      P[`a${s}`]!.push({ g: rock(0.25), c: dark, p: [dir * 0.08, 0.08, 0], s: [1.1, 0.85, 1] }, { g: cone(0.09, 0.45, 5), c: bone, p: [dir * 0.22, 0.32, 0], r: [0, 0, -dir * 0.75] }, { g: cone(0.06, 0.3, 5), c: bone, p: [dir * 0.02, 0.35, -0.08], r: [-0.2, 0, -dir * 0.3] });
      P[`f${s}`]!.push({ g: box(0.2, 0.05, 0.2), c: glow, p: [0, -0.3, 0], glow: 2 });
    }
    P.hips = [{ g: cyl(0.26, 0.4, 0.34, 7), c: dark, p: [0, -0.05, 0] }, { g: box(0.3, 0.72, 0.05), c: trim, p: [0, -0.4, 0.3], r: [-0.08, 0, 0] }, { g: sph(0.09), c: violet, p: [0, 0.08, 0.34], glow: 3 }];
    P.torso = [{ g: cyl(0.54, 0.25, 0.82, 7), c: arm, p: [0, 0.41, 0], s: [1.05, 1, 0.72] }, { g: new THREE.OctahedronGeometry(0.17), c: glow, p: [0, 0.52, 0.37], glow: 3.5, s: [1, 1.4, 0.6] },
      { g: box(0.06, 0.55, 0.06), c: trim, p: [0.24, 0.45, 0.33], r: [0, 0, -0.45] }, { g: box(0.06, 0.55, 0.06), c: trim, p: [-0.24, 0.45, 0.33], r: [0, 0, 0.45] }, { g: cone(0.12, 0.45, 4), c: dark, p: [0.2, 0.92, -0.2], r: [-0.4, 0, -0.35] }, { g: cone(0.12, 0.45, 4), c: dark, p: [-0.2, 0.92, -0.2], r: [-0.4, 0, 0.35] }];
    P.head = [{ g: sph(0.2, 8, 7), c: dark, p: [0, 0.22, 0.02], s: [1, 1.15, 1] }, ...eyes(glow, 0.24, 0.21, 0.08, 5),
      { g: cone(0.09, 0.5, 5), c: bone, p: [0.23, 0.46, 0], r: [0, 0, -0.8] }, { g: cone(0.09, 0.5, 5), c: bone, p: [-0.23, 0.46, 0], r: [0, 0, 0.8] },
      { g: cone(0.055, 0.36, 5), c: bone, p: [0.37, 0.76, 0], r: [0, 0, 0.05] }, { g: cone(0.055, 0.36, 5), c: bone, p: [-0.37, 0.76, 0], r: [0, 0, -0.05] },
      { g: cone(0.05, 0.28, 4), c: violet, p: [0, 0.54, 0.06], glow: 2.5 }];
    P.wr!.push({ g: cyl(0.04, 0.04, 1.3), c: dark, p: [0, 0, 0.35], r: [Math.PI / 2, 0, 0] }, { g: box(0.09, 0.5, 0.8), c: arm, p: [0, 0.14, 1.2] }, { g: box(0.11, 0.07, 0.85), c: glow, p: [0, 0.42, 1.2], glow: 2.6 }, { g: cone(0.14, 0.5, 4), c: arm, p: [0, 0.06, 1.82], r: [Math.PI / 2, 0, 0] }, { g: cone(0.12, 0.4, 4), c: bone, p: [0, -0.24, 1.15], r: [Math.PI, 0, 0] });
    P.cape = [{ g: box(0.85, 0.8, 0.04), c: trim, p: [0, -0.4, 0] }, { g: box(0.34, 0.85, 0.04), c: dark, p: [0.3, -1.1, 0], r: [0, 0, 0.14] }, { g: box(0.34, 0.95, 0.04), c: trim, p: [-0.02, -1.18, -0.01] }, { g: box(0.34, 0.75, 0.04), c: dark, p: [-0.32, -1.05, 0], r: [0, 0, -0.14] }];
  }
  return b;
}

const buildCache = new Map<Style, Build>();

export function createRig(style: Style): Rig {
  let b = buildCache.get(style);
  if (!b) buildCache.set(style, (b = humanoid(style)));
  const mat = toonMat(b.rim);
  const root = new THREE.Group();
  const scaled = new THREE.Group();
  scaled.scale.setScalar(b.scale);
  root.add(scaled);
  const body = new THREE.Group();
  body.position.y = b.hip;
  scaled.add(body);
  const g = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    const o = new THREE.Group();
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };
  const torso = g(body, 0, 0.04, 0);
  const head = g(torso, 0, b.torso, 0);
  const ar = g(torso, -b.sw, b.torso - 0.08, 0);
  const al = g(torso, b.sw, b.torso - 0.08, 0);
  const fr = g(ar, 0, -b.ua, 0);
  const fl = g(al, 0, -b.ua, 0);
  const wr = g(fr, 0, -b.fa, 0);
  const wl = g(fl, 0, -b.fa, 0);
  const lr = g(body, -b.hw, -0.02, 0);
  const ll = g(body, b.hw, -0.02, 0);
  const sr = g(lr, 0, -b.th, 0);
  const sl = g(ll, 0, -b.th, 0);
  const cape = g(torso, 0, b.torso - 0.06, style === 'boss' || style === 'knight' ? -0.34 : -0.21);
  const j = { torso, head, ar, fr, wr, al, fl, wl, lr, sr, ll, sl, cape } as Rig['j'];
  ar.rotation.order = al.rotation.order = 'YXZ';
  body.rotation.order = 'YXZ';
  const shadow = true;
  if (b.parts.hips) meshFor(`${style}:hips`, b.parts.hips, mat, body, shadow);
  for (const k of JOINTS) if (b.parts[k]) meshFor(`${style}:${k}`, b.parts[k]!, mat, j[k], shadow);
  return { root, body, j, hip: b.hip, mat, cur: {} };
}

/* ------------------------------------------------------------------ weapons */

export interface WeaponModel {
  right: THREE.Group;
  left?: THREE.Group;
  base: THREE.Object3D;
  tip: THREE.Object3D;
  baseL?: THREE.Object3D;
  tipL?: THREE.Object3D;
}

export function createWeapon(index: number, mat: THREE.Material): WeaponModel {
  const X90: V3 = [Math.PI / 2, 0, 0];
  const mk = (key: string, parts: Part[], baseZ: number, tipZ: number) => {
    const g = new THREE.Group();
    meshFor(key, parts, mat, g, true);
    const base = new THREE.Object3D(), tip = new THREE.Object3D();
    base.position.z = baseZ;
    tip.position.z = tipZ;
    g.add(base, tip);
    return { g, base, tip };
  };
  const dark = 0x2a2440, gold = 0xffc14d, steel = 0xdfe8ff;
  if (index === 0) {
    const w = mk('w0', [
      { g: cyl(0.032, 0.032, 0.26), c: dark, p: [0, 0, 0], r: X90 }, { g: box(0.34, 0.06, 0.07), c: gold, p: [0, 0, 0.16] }, { g: sph(0.05), c: gold, p: [0, 0, -0.15] },
      { g: box(0.035, 0.11, 0.98), c: steel, p: [0, 0, 0.68] }, { g: cone(0.06, 0.2, 4), c: steel, p: [0, 0, 1.26], r: X90, s: [0.45, 1, 1] },
      { g: box(0.045, 0.03, 0.95), c: 0x48b8ff, p: [0, 0, 0.67], glow: 3 },
    ], 0.3, 1.36);
    return { right: w.g, base: w.base, tip: w.tip };
  }
  if (index === 1) {
    const parts: Part[] = [
      { g: cyl(0.028, 0.028, 0.18), c: dark, p: [0, 0, 0], r: X90 }, { g: box(0.18, 0.05, 0.05), c: gold, p: [0, 0, 0.11] },
      { g: box(0.028, 0.1, 0.46), c: steel, p: [0, 0, 0.36] }, { g: cone(0.055, 0.16, 4), c: steel, p: [0, 0.01, 0.66], r: X90, s: [0.4, 1, 1] },
      { g: box(0.036, 0.022, 0.5), c: 0xff4f9a, p: [0, -0.05, 0.37], glow: 3 },
    ];
    const r = mk('w1', parts, 0.12, 0.72), l = mk('w1', parts, 0.12, 0.72);
    return { right: r.g, left: l.g, base: r.base, tip: r.tip, baseL: l.base, tipL: l.tip };
  }
  if (index === 2) {
    const w = mk('w2', [
      { g: cyl(0.045, 0.045, 0.5), c: dark, p: [0, 0, -0.02], r: X90 }, { g: box(0.6, 0.11, 0.13), c: gold, p: [0, 0, 0.28] }, { g: sph(0.08), c: gold, p: [0, 0, -0.3] },
      { g: box(0.07, 0.34, 1.6), c: 0x9aa0b8, p: [0, 0, 1.12] }, { g: cone(0.17, 0.34, 4), c: 0x9aa0b8, p: [0, 0, 2.09], r: X90, s: [0.3, 1, 1] },
      { g: box(0.085, 0.07, 1.45), c: 0xff8a2a, p: [0, 0, 1.08], glow: 2.8 }, { g: box(0.09, 0.42, 0.14), c: dark, p: [0, 0, 0.45] },
    ], 0.5, 2.2);
    return { right: w.g, base: w.base, tip: w.tip };
  }
  if (index === 3) {
    const w = mk('w3', [
      { g: cyl(0.032, 0.032, 2.3), c: 0x3a2a55, p: [0, 0, 0.45], r: X90 }, { g: cyl(0.06, 0.06, 0.1), c: gold, p: [0, 0, 1.6], r: X90 }, { g: sph(0.055), c: gold, p: [0, 0, -0.72] },
      { g: cone(0.12, 0.52, 4), c: steel, p: [0, 0, 1.91], r: X90, s: [0.35, 1, 1] }, { g: box(0.3, 0.03, 0.06), c: gold, p: [0, 0, 1.66] },
      { g: box(0.035, 0.03, 0.4), c: 0x4dffd0, p: [0, 0, 1.85], glow: 3 }, { g: box(0.02, 0.2, 0.3), c: 0xd63350, p: [0, -0.13, 1.45], r: [0.4, 0, 0] },
    ], 1.1, 2.2);
    return { right: w.g, base: w.base, tip: w.tip };
  }
  if (index === 4) {
    const parts: Part[] = [
      { g: box(0.07, 0.2, 0.09), c: dark, p: [0, -0.04, -0.01], r: [0.25, 0, 0] }, { g: box(0.09, 0.11, 0.4), c: 0x4a4468, p: [0, 0.07, 0.14] },
      { g: cyl(0.032, 0.032, 0.2), c: gold, p: [0, 0.08, 0.4], r: X90 }, { g: box(0.1, 0.025, 0.3), c: 0xffe14d, p: [0, 0.07, 0.15], glow: 2.8 },
    ];
    const r = mk('w4', parts, 0.2, 0.55), l = mk('w4', parts, 0.2, 0.55);
    return { right: r.g, left: l.g, base: r.base, tip: r.tip, baseL: l.base, tipL: l.tip };
  }
  const w = mk('w5', [
    { g: cyl(0.035, 0.045, 1.7), c: 0x4a3060, p: [0, 0, 0.3], r: X90 }, { g: new THREE.TorusGeometry(0.17, 0.03, 6, 14), c: gold, p: [0, 0, 1.3], r: [0, Math.PI / 2, 0] },
    { g: new THREE.OctahedronGeometry(0.12), c: 0xa98bff, p: [0, 0, 1.3], glow: 3.4 }, { g: sph(0.06), c: gold, p: [0, 0, -0.56] }, { g: cone(0.06, 0.2, 4), c: gold, p: [0, 0, 1.55], r: X90 },
  ], 1.0, 1.45);
  return { right: w.g, base: w.base, tip: w.tip };
}

/* ------------------------------------------------------------------ poses */

const HALF = Math.PI / 2;

/** Base stance per weapon (index 6 = generic/enemy). */
export const STANCE: Pose[] = [
  { ar: [-0.1, -0.15, -0.28], fr: [-0.6, 0, 0], wr: [0.9, 0, 0], al: [0.05, 0, 0.22], fl: [-0.4, 0, 0] },
  { ar: [-0.3, 0, -0.35], fr: [-0.9, 0, 0], wr: [1.5, 0, 0], al: [-0.3, 0, 0.35], fl: [-0.9, 0, 0], wl: [1.5, 0, 0], torso: [0.14, 0, 0] },
  { ar: [-0.35, 0, -0.2], fr: [-1.0, 0, 0], wr: [0.45, 0, 0], al: [-0.6, -0.55, 0], fl: [-0.9, 0, 0] },
  { ar: [-0.1, -0.2, -0.25], fr: [-0.9, 0, 0], wr: [0.75, 0, 0], al: [-0.7, -0.5, 0.1], fl: [-0.7, 0, 0] },
  { ar: [-0.35, 0, -0.2], fr: [-0.9, 0, 0], wr: [1.35, 0, 0], al: [-0.35, 0, 0.2], fl: [-0.9, 0, 0], wl: [1.35, 0, 0] },
  { ar: [-0.3, 0, -0.3], fr: [-0.8, 0, 0], wr: [-0.35, 0, 0], al: [0, 0, 0.25], fl: [-0.5, 0, 0] },
  { ar: [0, 0, -0.18], fr: [-0.5, 0, 0], wr: [1.1, 0, 0], al: [0, 0, 0.18], fl: [-0.4, 0, 0], wl: [0.6, 0, 0] },
];

type Key = [number, Pose, ('io' | 'out' | 'in')?];
const LUNGE: Pose = { ll: [-0.6, 0, 0.08], sl: [0.55, 0, 0], lr: [0.45, 0, -0.08], sr: [0.25, 0, 0], y: -0.13 };
const CROUCH: Pose = { ll: [-0.9, 0, 0.1], sl: [1.3, 0, 0], lr: [-0.3, 0, -0.1], sr: [1.1, 0, 0], y: -0.35 };
const k = (w: Pose, s: Pose, windup = 0.28, hit = 0.48): Key[] => [[0, {}], [windup, w, 'out'], [hit, s, 'in'], [0.75, s], [1, {}, 'io']];

export const CLIPS: Record<string, Key[]> = {
  slashR: k({ torso: [0, -0.85, 0], ar: [-1.35, -1.75, 0], fr: [-0.3, 0, 0], wr: [1.4, 0, 0], al: [-0.6, 0.5, 0.4], ...LUNGE }, { torso: [0.1, 0.75, 0], ar: [-1.45, 0.95, 0], fr: [-0.1, 0, 0], wr: [1.55, 0, 0], al: [0.5, 0, 0.7], ...LUNGE }),
  slashL: k({ torso: [0, 0.85, 0], ar: [-1.6, 1.15, 0], fr: [-0.5, 0, 0], wr: [1.5, 0, 0], ...LUNGE }, { torso: [0.1, -0.75, 0], ar: [-1.3, -1.8, 0], fr: [-0.1, 0, 0], wr: [1.45, 0, 0], al: [-0.5, 0.4, 0.3], ...LUNGE }),
  overhead: k({ torso: [-0.3, -0.2, 0], ar: [-2.95, -0.2, 0], fr: [-0.5, 0, 0], wr: [0.9, 0, 0], al: [-2.6, -0.4, 0], fl: [-0.6, 0, 0], y: 0.18 }, { torso: [0.6, 0.1, 0], ar: [-0.75, 0.1, 0], fr: [-0.1, 0, 0], wr: [1.25, 0, 0], al: [-0.8, -0.5, 0], ...CROUCH }, 0.32, 0.48),
  stabR: k({ torso: [0.1, -0.5, 0], ar: [0.35, -0.3, -0.3], fr: [-1.7, 0, 0], wr: [1.35, 0, 0], ...LUNGE }, { torso: [0.2, 0.55, 0], ar: [-1.55, 0.15, 0], fr: [-0.05, 0, 0], wr: [1.6, 0, 0], al: [0.5, 0, 0.3], ...LUNGE }, 0.2, 0.42),
  stabL: k({ torso: [0.1, 0.5, 0], al: [0.35, 0.3, 0.3], fl: [-1.7, 0, 0], wl: [1.35, 0, 0], ...LUNGE }, { torso: [0.2, -0.55, 0], al: [-1.55, -0.15, 0], fl: [-0.05, 0, 0], wl: [1.6, 0, 0], ar: [0.5, 0, -0.3], ...LUNGE }, 0.2, 0.42),
  cross: k({ torso: [-0.15, 0, 0], ar: [-1.9, -1.4, 0], wr: [1.5, 0, 0], al: [-1.9, 1.4, 0], wl: [1.5, 0, 0], y: 0.1 }, { torso: [0.45, 0, 0], ar: [-0.9, 0.8, 0], wr: [1.6, 0, 0], al: [-0.9, -0.8, 0], wl: [1.6, 0, 0], ...CROUCH }),
  dashStab: [[0, {}], [0.08, { pitch: 0.55, torso: [0.25, 0, 0], ar: [-1.5, 0.1, 0], fr: [0, 0, 0], wr: [1.4, 0, 0], al: [-1.5, -0.1, 0], fl: [0, 0, 0], wl: [1.4, 0, 0], ll: [0.6, 0, 0], sl: [0.8, 0, 0], lr: [-0.6, 0, 0], sr: [1.1, 0, 0] }, 'out'], [0.55, { pitch: 0.5, ar: [-1.4, -1.5, 0], wr: [1.5, 0, 0], al: [-1.4, 1.5, 0], wl: [1.5, 0, 0], ...LUNGE }, 'out'], [1, {}, 'io']],
  gsR: k({ torso: [-0.05, -1.1, 0], ar: [-1.5, -1.9, 0], fr: [-0.4, 0, 0], wr: [1.4, 0, 0], al: [-1.5, -1.3, 0], fl: [-0.5, 0, 0], ...LUNGE, y: -0.2 }, { torso: [0.2, 1.0, 0], ar: [-1.2, 1.15, 0], fr: [-0.1, 0, 0], wr: [1.55, 0, 0], al: [-1.3, 0.8, 0], fl: [-0.2, 0, 0], ...LUNGE, y: -0.2 }, 0.34, 0.54),
  gsL: k({ torso: [-0.05, 1.1, 0], ar: [-1.5, 1.3, 0], fr: [-0.5, 0, 0], wr: [1.4, 0, 0], al: [-1.5, 1.0, 0], ...LUNGE, y: -0.2 }, { torso: [0.2, -1.0, 0], ar: [-1.2, -1.8, 0], fr: [-0.1, 0, 0], wr: [1.55, 0, 0], al: [-1.3, -1.2, 0], ...LUNGE, y: -0.2 }, 0.34, 0.54),
  gsSlam: k({ torso: [-0.45, 0, 0], head: [-0.2, 0, 0], ar: [-3.2, 0, 0], fr: [-0.6, 0, 0], wr: [0.7, 0, 0], al: [-3.1, -0.3, 0], fl: [-0.6, 0, 0], y: 0.35, ll: [-0.3, 0, 0], sl: [0.5, 0, 0] }, { torso: [0.75, 0, 0], ar: [-0.7, 0.1, 0], fr: [0, 0, 0], wr: [1.25, 0, 0], al: [-0.8, -0.45, 0], fl: [-0.1, 0, 0], ...CROUCH }, 0.4, 0.53),
  gsLeap: [[0, {}], [0.2, { torso: [0.35, -0.5, 0], ar: [-0.4, -0.9, 0], wr: [1.5, 0, 0], al: [-0.6, -0.9, 0], ...CROUCH }, 'out'],
    [0.45, { pitch: -0.35, torso: [-0.4, 0, 0], ar: [-3.1, 0, 0], fr: [-0.7, 0, 0], wr: [0.6, 0, 0], al: [-3.0, -0.3, 0], fl: [-0.7, 0, 0], ll: [-1.2, 0, 0], sl: [1.7, 0, 0], lr: [-0.5, 0, 0], sr: [1.5, 0, 0], y: 2.3 }, 'out'],
    [0.6, { pitch: 0.15, torso: [0.85, 0, 0], ar: [-0.65, 0.1, 0], fr: [0, 0, 0], wr: [1.3, 0, 0], al: [-0.75, -0.45, 0], fl: [-0.1, 0, 0], ...CROUCH, y: -0.5 }, 'in'],
    [0.8, { torso: [0.8, 0, 0], ar: [-0.65, 0.1, 0], wr: [1.3, 0, 0], al: [-0.75, -0.45, 0], ...CROUCH, y: -0.45 }], [1, {}, 'io']],
  spin: [[0, {}], [0.18, { torso: [0, -1, 0], ar: [-1.5, -1.6, 0], fr: [-0.1, 0, 0], wr: [1.5, 0, 0], al: [-1.3, 1.5, 0], ...CROUCH, spin: -0.6 }, 'out'],
    [0.7, { torso: [0.15, 0.2, 0], ar: [-1.55, -1.55, 0], fr: [0, 0, 0], wr: [1.55, 0, 0], al: [-1.3, 1.5, 0], ...LUNGE, spin: Math.PI * 4 }, 'io'], [1, { spin: Math.PI * 4 }, 'io']],
  sweep: [[0, {}], [0.22, { torso: [0.2, -1.2, 0], ar: [-1.2, -1.8, 0], fr: [-0.2, 0, 0], wr: [1.35, 0, 0], al: [-1.2, -0.8, 0], ...CROUCH, spin: -0.7 }, 'out'],
    [0.65, { torso: [0.1, 0.4, 0], ar: [-1.45, -1.2, 0], fr: [0, 0, 0], wr: [1.5, 0, 0], al: [-0.8, 1.4, 0], ...CROUCH, spin: Math.PI * 2 }, 'io'], [1, { spin: Math.PI * 2 }, 'io']],
  thrust: k({ torso: [0.05, -0.8, 0], ar: [0.35, -0.5, -0.2], fr: [-1.5, 0, 0], wr: [1.2, 0, 0], al: [-1.3, -0.4, 0], fl: [-0.5, 0, 0], ...LUNGE }, { torso: [0.2, 0.45, 0], ar: [-1.55, -0.15, 0], fr: [0, 0, 0], wr: [1.55, 0, 0], al: [-0.9, -0.3, 0.2], fl: [-0.8, 0, 0], ...LUNGE }, 0.26, 0.42),
  thrustHigh: k({ torso: [-0.1, -0.8, 0], ar: [-1.8, -1.0, 0], fr: [-1.4, 0, 0], wr: [3.2, 0, 0], ...LUNGE }, { torso: [0.35, 0.4, 0], ar: [-1.35, -0.1, 0], fr: [0, 0, 0], wr: [1.5, 0, 0], al: [0.4, 0, 0.5], ...LUNGE }, 0.26, 0.42),
  thrustBig: k({ torso: [-0.15, -1.2, 0], ar: [0.7, -0.6, -0.2], fr: [-1.7, 0, 0], wr: [1.0, 0, 0], al: [-1.55, -0.3, 0], ...CROUCH }, { torso: [0.4, 0.7, 0], ar: [-1.6, -0.1, 0], fr: [0, 0, 0], wr: [1.55, 0, 0], al: [0.6, 0, 0.6], ...LUNGE, y: -0.3 }, 0.34, 0.5),
  shootR: [[0, {}], [0.2, { torso: [0, 0.3, 0], ar: [-1.55, 0.05, 0], fr: [0, 0, 0], wr: [1.55, 0, 0], al: [-0.8, 0, 0.2], ...LUNGE }, 'out'], [0.45, { torso: [-0.1, 0.25, 0], ar: [-1.9, 0.05, 0], fr: [-0.3, 0, 0], wr: [1.5, 0, 0], ...LUNGE }, 'out'], [1, {}, 'io']],
  shootL: [[0, {}], [0.2, { torso: [0, -0.3, 0], al: [-1.55, -0.05, 0], fl: [0, 0, 0], wl: [1.55, 0, 0], ar: [-0.8, 0, -0.2], ...LUNGE }, 'out'], [0.45, { torso: [-0.1, -0.25, 0], al: [-1.9, -0.05, 0], fl: [-0.3, 0, 0], wl: [1.5, 0, 0], ...LUNGE }, 'out'], [1, {}, 'io']],
  flip: [[0, {}], [0.12, { ...CROUCH, ar: [-1.5, -0.2, 0], wr: [1.55, 0, 0], al: [-1.5, 0.2, 0], wl: [1.55, 0, 0] }, 'out'],
    [0.7, { pitch: -Math.PI * 2, y: 1.2, ar: [-1.6, -0.35, 0], fr: [0, 0, 0], wr: [1.55, 0, 0], al: [-1.6, 0.35, 0], fl: [0, 0, 0], wl: [1.55, 0, 0], ll: [-1.4, 0, 0], sl: [1.8, 0, 0], lr: [-1.0, 0, 0], sr: [1.6, 0, 0] }],
    [0.82, { pitch: -Math.PI * 2, ...CROUCH, ar: [-1.5, 0, 0], al: [-1.5, 0, 0] }, 'out'], [1, { pitch: -Math.PI * 2 }, 'io']],
  storm: [[0, {}], [0.1, { ar: [-1.5, -1.55, 0], fr: [0, 0, 0], wr: [1.55, 0, 0], al: [-1.5, 1.55, 0], fl: [0, 0, 0], wl: [1.55, 0, 0], y: 0.7, ll: [-0.8, 0, 0], sl: [1.4, 0, 0] }, 'out'], [0.88, { ar: [-1.5, -1.55, 0], fr: [0, 0, 0], wr: [1.55, 0, 0], al: [-1.5, 1.55, 0], fl: [0, 0, 0], wl: [1.55, 0, 0], y: 0.7, ll: [-0.8, 0, 0], sl: [1.4, 0, 0], spin: Math.PI * 8 }], [1, { spin: Math.PI * 8 }]],
  cast: k({ torso: [-0.1, -0.5, 0], ar: [-0.8, -0.8, 0], fr: [-1.0, 0, 0], wr: [0.6, 0, 0], al: [-1.0, 0, 0.3], ...LUNGE }, { torso: [0.15, 0.4, 0], ar: [-1.55, 0, 0], fr: [0, 0, 0], wr: [1.3, 0, 0], al: [0.3, 0, 0.6], ...LUNGE }),
  castB: k({ torso: [0, 0.6, 0], ar: [-1.4, 0.8, 0], fr: [-0.8, 0, 0], wr: [0.6, 0, 0], ...LUNGE }, { torso: [0.15, -0.35, 0], ar: [-1.6, -0.2, 0], fr: [0, 0, 0], wr: [1.3, 0, 0], al: [-0.3, 0, 0.8], ...LUNGE }),
  castBig: k({ torso: [-0.35, 0, 0], ar: [-2.9, 0, -0.2], wr: [1.0, 0, 0], al: [-2.8, 0, 0.2], y: 0.2 }, { torso: [0.45, 0, 0], ar: [-1.3, 0, 0], fr: [0, 0, 0], wr: [1.4, 0, 0], al: [-1.3, -0.4, 0], ...CROUCH }, 0.32, 0.5),
  charge: k({ torso: [0.1, -0.6, 0], ar: [-0.5, -0.7, 0], fr: [-1.2, 0, 0], wr: [1.0, 0, 0], al: [-1.4, -0.7, 0], fl: [-0.6, 0, 0], ...CROUCH }, { torso: [0.1, 0.35, 0], ar: [-1.55, 0, 0], fr: [0, 0, 0], wr: [1.5, 0, 0], al: [-1.5, -0.45, 0], ...LUNGE }, 0.2, 0.4),
  chargeHold: [[0, { torso: [0.1, -0.6, 0], ar: [-0.5, -0.7, 0], fr: [-1.2, 0, 0], wr: [1.0, 0, 0], al: [-1.4, -0.7, 0], fl: [-0.6, 0, 0], ...CROUCH }], [1, { torso: [0.1, -0.6, 0], ar: [-0.5, -0.7, 0], fr: [-1.2, 0, 0], wr: [1.0, 0, 0], al: [-1.4, -0.7, 0], fl: [-0.6, 0, 0], ...CROUCH }]],
  skyCast: k({ torso: [0.3, 0, 0], ar: [-0.5, 0, -0.5], al: [-0.5, 0, 0.5], ...CROUCH }, { torso: [-0.3, 0, 0], head: [-0.35, 0, 0], ar: [-2.85, 0, -0.3], fr: [0, 0, 0], wr: [1.25, 0, 0], al: [-2.4, 0, 0.6], y: 0.3 }, 0.25, 0.45),
  groundCast: k({ torso: [-0.3, 0, 0], ar: [-2.8, 0, -0.5], al: [-2.8, 0, 0.5], y: 0.4, ll: [-0.6, 0, 0], sl: [1.0, 0, 0] }, { torso: [0.6, 0, 0], ar: [-0.3, 0, -1.3], al: [-0.3, 0, 1.3], ...CROUCH }, 0.3, 0.45),
  forwardCast: k({ torso: [0, -0.7, 0], al: [-0.6, 0.8, 0.4], fl: [-1.4, 0, 0], ...LUNGE }, { torso: [0.1, -0.2, 0], al: [-1.55, 0, 0], fl: [0, 0, 0], ar: [0.5, 0, -0.5], ...LUNGE }, 0.3, 0.45),
  dodge: [[0, {}], [0.15, { pitch: 1.2, y: -0.35, torso: [0.6, 0, 0], head: [0.3, 0, 0], ll: [-1.5, 0, 0], sl: [2, 0, 0], lr: [-1.5, 0, 0], sr: [2, 0, 0], ar: [-0.9, 0, -0.3], al: [-0.9, 0, 0.3] }, 'out'],
    [0.72, { pitch: Math.PI * 2 - 0.3, y: -0.45, torso: [0.6, 0, 0], ll: [-1.5, 0, 0], sl: [2, 0, 0], lr: [-1.5, 0, 0], sr: [2, 0, 0], ar: [-0.9, 0, -0.3], al: [-0.9, 0, 0.3] }], [1, { pitch: Math.PI * 2 }, 'out']],
  hit: [[0, {}], [0.25, { torso: [-0.5, 0.25, 0], head: [-0.4, 0, 0], ar: [-0.5, 0, -1.0], al: [-0.5, 0, 1.0], pitch: -0.18 }, 'out'], [1, {}, 'io']],
  victory: [[0, {}], [0.4, { torso: [-0.2, 0.2, 0], head: [-0.25, 0, 0], ar: [-2.9, 0, -0.25], fr: [0, 0, 0], wr: [1.3, 0, 0], al: [0.1, 0, 0.6], fl: [-1.2, 0, 0], ll: [0, 0, 0.14], lr: [0, 0, -0.14] }, 'out'], [1, { torso: [-0.2, 0.2, 0], head: [-0.25, 0, 0], ar: [-2.9, 0, -0.25], fr: [0, 0, 0], wr: [1.3, 0, 0], al: [0.1, 0, 0.6], fl: [-1.2, 0, 0], ll: [0, 0, 0.14], lr: [0, 0, -0.14] }]],
  death: [[0, {}], [0.3, { torso: [-0.4, 0, 0], head: [-0.4, 0, 0], ar: [-1, 0, -1.2], al: [-1, 0, 1.2], y: -0.3, sl: [1.2, 0, 0], sr: [1.2, 0, 0], ll: [-0.6, 0, 0] }, 'out'], [0.75, { pitch: -HALF, y: -0.75, torso: [-0.1, 0, 0], ar: [-0.3, 0, -1.4], al: [-0.3, 0, 1.4], ll: [-0.2, 0, 0.2], lr: [0, 0, -0.2] }, 'in'], [1, { pitch: -HALF, y: -0.75, ar: [-0.3, 0, -1.4], al: [-0.3, 0, 1.4], ll: [-0.2, 0, 0.2], lr: [0, 0, -0.2] }]],
};

const ease = (t: number, e?: string) => (e === 'out' ? 1 - (1 - t) * (1 - t) : e === 'in' ? t * t * (0.4 + 0.6 * t) : t * t * (3 - 2 * t));
const EXTRA = ['y', 'spin', 'pitch', 'roll'] as const;

/** Writes `over` on top of `target` (in place). */
export function overlay(target: Pose, over: Pose) {
  return Object.assign(target, over);
}

export function sampleClip(name: string, t: number, base: Pose): Pose {
  const keys = CLIPS[name];
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t0, p0] = keys[i];
  const [t1, p1, e] = keys[i + 1];
  const u = ease(Math.min(1, Math.max(0, (t - t0) / (t1 - t0 || 1))), e);
  const out: Pose = {};
  for (const j of JOINTS) {
    const a = p0[j] ?? base[j] ?? [0, 0, 0];
    const b = p1[j] ?? base[j] ?? [0, 0, 0];
    out[j] = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  }
  for (const k2 of EXTRA) {
    const a = p0[k2] ?? base[k2] ?? 0;
    const b = p1[k2] ?? base[k2] ?? 0;
    out[k2] = a + (b - a) * u;
  }
  return out;
}

/** Procedural idle/walk/run pose layered on a stance. */
export function locomotion(stance: Pose, phase: number, amount: number, run: number, time: number): Pose {
  const p: Pose = { ...stance };
  const br = Math.sin(time * 2.2);
  const s = Math.sin(phase), c = Math.cos(phase);
  const amp = (0.55 + run * 0.45) * amount;
  const t = stance.torso ?? [0, 0, 0];
  p.torso = [t[0] + br * 0.025 + run * 0.26 * amount, t[1] + s * 0.12 * amount, 0];
  p.head = [-run * 0.16 * amount - br * 0.02, -s * 0.08 * amount, 0];
  p.ll = [s * amp - run * 0.12 * amount, 0, 0.05 * (1 - amount)];
  p.lr = [-s * amp - run * 0.12 * amount, 0, -0.05 * (1 - amount)];
  p.sl = [Math.max(0, c) * amp * 1.5 + 0.06, 0, 0];
  p.sr = [Math.max(0, -c) * amp * 1.5 + 0.06, 0, 0];
  p.y = Math.abs(c) * 0.09 * amount + br * 0.012 * (1 - amount) - 0.02;
  const swing = s * 0.5 * amp;
  const al = stance.al ?? [0, 0, 0], ar = stance.ar ?? [0, 0, 0];
  p.al = [al[0] - swing + br * 0.03, al[1], al[2] + br * 0.02];
  p.ar = [ar[0] + swing * 0.6 + br * 0.03, ar[1], ar[2] - br * 0.02];
  p.cape = [0.14 + amount * (0.5 + run * 0.55) + Math.sin(time * (3 + amount * 9)) * (0.05 + amount * 0.12), 0, Math.sin(time * 2.7) * 0.05];
  return p;
}

/** Smoothly blends the rig toward `pose`. `rate` controls blend speed. */
export function applyPose(rig: Rig, pose: Pose, dt: number, rate: number) {
  const a = 1 - Math.exp(-rate * dt);
  const cur = rig.cur;
  for (const j of JOINTS) {
    const t = pose[j];
    const r = rig.j[j].rotation;
    const tx = t ? t[0] : j === 'cape' ? 0.2 : 0, ty = t ? t[1] : 0, tz = t ? t[2] : 0;
    r.x += (tx - r.x) * a;
    r.y += (ty - r.y) * a;
    r.z += (tz - r.z) * a;
  }
  // body transforms follow exactly once blended in, so full spins/rolls don't unwind
  const wrap = (v: number) => Math.atan2(Math.sin(v), Math.cos(v));
  for (const k2 of EXTRA) {
    const tv = pose[k2] ?? 0;
    let v = cur[k2] ?? 0;
    if (k2 === 'y') v += (tv - v) * (1 - Math.exp(-Math.max(rate, 22) * dt));
    else v = wrap(v) + wrap(tv - wrap(v)) * (1 - Math.exp(-Math.max(rate, 30) * dt));
    cur[k2] = v;
  }
  rig.body.position.y = rig.hip + cur.y;
  rig.body.rotation.set(cur.pitch, cur.spin, cur.roll);
}
