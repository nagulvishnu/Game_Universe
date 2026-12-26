import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

function paint(g: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const geo = g.index ? g.toNonIndexed() : g;
  geo.scale(sx, sy, sz);
  if (rx) geo.rotateX(rx);
  if (rz) geo.rotateZ(rz);
  geo.translate(x, y, z);
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const shade = 0.86 + ((i * 7919) % 100) / 360;
    arr.set([c.r * shade, c.g * shade, c.b * shade], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  geo.deleteAttribute("uv");
  return geo;
}
const C = (r: number, h: number, s = 7) => new THREE.ConeGeometry(r, h, s);
const Y = (a: number, b: number, h: number, s = 6) => new THREE.CylinderGeometry(a, b, h, s);
const I = (r: number, d = 0) => new THREE.IcosahedronGeometry(r, d);
const B = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);

export interface PropKind {
  geo: THREE.BufferGeometry;
  radius: number; // collider radius, 0 for none
  height: number;
  double?: boolean;
  emissive?: boolean;
  shadow?: boolean;
  wood?: boolean;
  scale: [number, number];
}

let cache: Record<string, PropKind> | null = null;

export function propKinds(): Record<string, PropKind> {
  if (cache) return cache;
  const m = (...g: THREE.BufferGeometry[]) => mergeGeometries(g)!;
  const grassBlades: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, r = 0.08 + i * 0.045;
    grassBlades.push(paint(C(0.045, 0.42 + (i % 3) * 0.16, 3), i % 2 ? 0x7fbf52 : 0x5c9c3e, Math.cos(a) * r, 0.2, Math.sin(a) * r, Math.sin(a) * 0.25, -Math.cos(a) * 0.25));
  }
  const flowers: THREE.BufferGeometry[] = [];
  [0xffd1e8, 0xfff29a, 0xa8c8ff, 0xffffff].forEach((c, i) => {
    const x = Math.cos(i * 1.7) * 0.3, z = Math.sin(i * 1.7) * 0.3;
    flowers.push(paint(Y(0.01, 0.01, 0.3, 3), 0x4f8a3a, x, 0.15, z), paint(I(0.075), c, x, 0.33, z, 0, 0, 1, 0.5, 1));
  });
  cache = {
    oak: { geo: m(paint(Y(0.2, 0.38, 2.6), 0x6e4a2e, 0, 1.3), paint(Y(0.07, 0.13, 1.4), 0x6e4a2e, 0.45, 2.4, 0, 0, -0.75), paint(I(1.45), 0x4f9440, 0, 3.6, 0), paint(I(1.05), 0x64a845, 1.05, 3.1, 0.3), paint(I(0.95), 0x458338, -0.95, 3.3, -0.3), paint(I(0.8), 0x7fbc52, 0.1, 4.6, 0.2)), radius: 0.4, height: 5, shadow: true, wood: true, scale: [0.8, 1.7] },
    pine: { geo: m(paint(Y(0.16, 0.27, 1.6), 0x5a3d2a, 0, 0.8), paint(C(1.5, 2.2), 0x2e6b45, 0, 2.3), paint(C(1.15, 1.9), 0x377a4d, 0, 3.4), paint(C(0.75, 1.6), 0x418a56, 0, 4.4)), radius: 0.35, height: 5, shadow: true, wood: true, scale: [0.8, 1.6] },
    snowpine: { geo: m(paint(Y(0.16, 0.27, 1.6), 0x4a3a34, 0, 0.8), paint(C(1.5, 2.2), 0x3d6a70, 0, 2.3), paint(C(1.1, 0.8), 0xf4f9ff, 0, 3.05), paint(C(1.15, 1.9), 0x4a7a80, 0, 3.6), paint(C(0.72, 1.3), 0xffffff, 0, 4.5)), radius: 0.35, height: 5, shadow: true, wood: true, scale: [0.8, 1.6] },
    palm: { geo: m(paint(Y(0.2, 0.3, 1.8), 0x9a7248, 0.05, 0.9, 0, 0, -0.08), paint(Y(0.15, 0.2, 1.8), 0x9a7248, 0.3, 2.6, 0, 0, -0.22), ...[0, 1, 2, 3, 4, 5].map((i) => paint(C(0.35, 2.3, 4), 0x45a050, 0, 0, 0, 0, 0, 1, 1, 0.18).rotateZ(-1.85).translate(1, -0.1, 0).rotateY(i * 1.047).translate(0.5, 3.6, 0)), paint(I(0.22), 0x8a5a30, 0.5, 3.35, 0.15)), radius: 0.3, height: 4, shadow: true, wood: true, scale: [0.8, 1.4] },
    blossom: { geo: m(paint(Y(0.16, 0.3, 2.2), 0xd8c8b0, 0, 1.1), paint(I(1.3, 1), 0xffc4dc, 0, 3, 0, 0, 0, 1, 0.75, 1), paint(I(0.9, 1), 0xffe0ee, 0.9, 2.7, 0.2), paint(I(0.8, 1), 0xf5a8cc, -0.8, 2.6, -0.3)), radius: 0.3, height: 4, shadow: true, wood: true, scale: [0.8, 1.5] },
    deadtree: { geo: m(paint(Y(0.12, 0.33, 3), 0x3a2e34, 0, 1.5), paint(Y(0.04, 0.11, 1.7), 0x3a2e34, 0.55, 2.7, 0, 0, -0.8), paint(Y(0.03, 0.09, 1.4), 0x3a2e34, -0.45, 2.2, 0.1, 0.2, 0.9), paint(Y(0.02, 0.07, 1.1), 0x3a2e34, 0, 3.3, -0.3, -0.7, 0)), radius: 0.3, height: 4, shadow: true, wood: true, scale: [0.8, 1.6] },
    bush: { geo: m(paint(I(0.6), 0x4a8a3c, 0, 0.35), paint(I(0.42), 0x66a648, 0.45, 0.25, 0.2), paint(I(0.38), 0x3c7434, -0.4, 0.22, -0.2)), radius: 0, height: 1, scale: [0.6, 1.3] },
    grass: { geo: m(...grassBlades), radius: 0, height: 0.6, scale: [0.7, 1.4] },
    flower: { geo: m(...flowers), radius: 0, height: 0.4, scale: [0.8, 1.3] },
    rock: { geo: m(paint(I(0.9), 0x8c8a86, 0, 0.3, 0, 0, 0, 1.2, 0.7, 1), paint(I(0.45), 0x77756f, 0.85, 0.15, 0.3)), radius: 0.85, height: 1, shadow: true, scale: [0.5, 1.8] },
    coral: { geo: m(paint(Y(0.08, 0.15, 0.9), 0xff7a8a, 0, 0.4), paint(Y(0.05, 0.09, 0.6), 0xff9a6a, 0.25, 0.55, 0, 0, -0.8), paint(Y(0.05, 0.09, 0.6), 0xd86ac8, -0.22, 0.5, 0.1, 0, 0.8), paint(I(0.18), 0xffb0a0, 0, 0.9), paint(I(0.3), 0x5ad0c0, 0.5, 0.08, 0.2, 0, 0, 1, 0.5, 1)), radius: 0, height: 1, scale: [0.6, 1.5] },
    spire: { geo: m(paint(C(1.1, 5, 5), 0x2c2426, 0, 2.3), paint(C(0.6, 2.8, 4), 0x3c302c, 0.9, 1.2, 0.2, 0, -0.2), paint(C(0.5, 2, 4), 0x241c20, -0.8, 0.8, -0.3, 0, 0.25)), radius: 0.9, height: 5, shadow: true, scale: [0.6, 1.8] },
    emberrock: { geo: m(paint(I(0.6), 0x2a2022, 0, 0.3), paint(I(0.22), 0xff6a20, 0.3, 0.55, 0.3), paint(I(0.16), 0xffa030, -0.35, 0.45, 0.2)), radius: 0.6, height: 0.9, emissive: true, scale: [0.6, 1.4] },
    grave: { geo: m(paint(B(0.6, 0.9, 0.18), 0x6a6878, 0, 0.45, 0, 0, 0.08), paint(Y(0.3, 0.3, 0.18, 8), 0x6a6878, -0.035, 0.9, 0, Math.PI / 2), paint(B(0.8, 0.18, 0.9), 0x3a3448, 0, 0.05, 0.35)), radius: 0.35, height: 1.2, shadow: true, scale: [0.8, 1.3] },
    mushroom: { geo: m(paint(Y(0.07, 0.12, 0.6), 0xd8d0e8, 0, 0.3), paint(C(0.45, 0.3, 8), 0x8a4dd8, 0, 0.7), paint(Y(0.04, 0.06, 0.3), 0xd8d0e8, 0.35, 0.15, 0.2), paint(C(0.22, 0.16, 8), 0x4ac8e8, 0.35, 0.36, 0.2)), radius: 0, height: 1, emissive: true, scale: [0.6, 1.8] },
    crystal: { geo: m(paint(new THREE.OctahedronGeometry(0.4), 0x9ad8ff, 0, 0.9, 0, 0, 0.12, 1, 2.8, 1), paint(new THREE.OctahedronGeometry(0.25), 0xc0a0ff, 0.45, 0.45, 0.1, 0, -0.4, 1, 2.4, 1), paint(new THREE.OctahedronGeometry(0.2), 0x80f0e0, -0.35, 0.35, 0.2, 0.3, 0.5, 1, 2, 1)), radius: 0.45, height: 2, emissive: true, scale: [0.6, 1.7] },
    icespike: { geo: m(paint(C(0.55, 3, 5), 0xc8ecff, 0, 1.4, 0, 0, 0.1), paint(C(0.3, 1.6, 5), 0xa8dcff, 0.5, 0.7, 0, 0, -0.4), paint(C(0.25, 1.2, 5), 0xe8f8ff, -0.45, 0.5, 0.2, 0.3, 0.35)), radius: 0.5, height: 3, shadow: true, scale: [0.6, 1.8] },
    stalagmite: { geo: m(paint(C(0.8, 3.4, 6), 0x2e2440, 0, 1.6), paint(C(0.4, 1.7, 5), 0x3a2e50, 0.65, 0.75, 0.2), paint(I(0.1), 0xb050ff, -0.3, 0.6, 0.5)), radius: 0.65, height: 3.4, shadow: true, scale: [0.6, 1.8] },
    stalactite: { geo: m(paint(C(1.4, 7, 6), 0x1c1428, 0, 0, 0, Math.PI), paint(I(2.2), 0x161020, 0, 3.6, 0, 0, 0, 1.6, 0.6, 1.6)), radius: 0, height: 7, scale: [0.7, 2] },
    pillar: { geo: m(paint(B(1.3, 0.4, 1.3), 0xd8d0bc, 0, 0.2), paint(Y(0.42, 0.48, 3.6, 8), 0xece6d4, 0, 2.2), paint(B(1.15, 0.3, 1.15), 0xd8d0bc, 0, 4.1), paint(I(0.22), 0xffe28a, 0, 4.55)), radius: 0.55, height: 4.3, shadow: true, scale: [0.7, 1.4] },
  };
  return cache;
}
