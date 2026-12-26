import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

let grad: THREE.DataTexture | null = null;
export function gradientMap() {
  if (!grad) {
    grad = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 165, 165, 165, 255, 225, 225, 225, 255, 255, 255, 255, 255]), 4, 1, THREE.RGBAFormat);
    grad.minFilter = grad.magFilter = THREE.NearestFilter;
    grad.needsUpdate = true;
  }
  return grad;
}

export function toonMat(opts: THREE.MeshToonMaterialParameters = {}) {
  return new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradientMap(), ...opts });
}
export const sharedToon = toonMat();
export const sharedGlow = new THREE.MeshBasicMaterial({ vertexColors: true });

export const outlineMat = new THREE.MeshBasicMaterial({ color: 0x15101f, side: THREE.BackSide });
outlineMat.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * 0.022;');
};

type V3 = [number, number, number];
export interface PartOpts { p?: V3; r?: V3; s?: V3 | number }

/** Collects coloured primitives and merges them into one draw call. */
export class Geo {
  private parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: number | THREE.Color, o: PartOpts = {}) {
    const geo = g.index ? g.toNonIndexed() : g;
    if (geo !== g) g.dispose();
    geo.deleteAttribute('uv');
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.r ?? [0, 0, 0])));
    const s = typeof o.s === 'number' ? new THREE.Vector3(o.s, o.s, o.s) : new THREE.Vector3(...(o.s ?? [1, 1, 1]));
    m.compose(new THREE.Vector3(...(o.p ?? [0, 0, 0])), q, s);
    geo.applyMatrix4(m);
    const c = new THREE.Color(color as THREE.ColorRepresentation);
    const n = geo.getAttribute('position').count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push(geo);
    return this;
  }
  box(c: number, w: number, h: number, d: number, o: PartOpts = {}) { return this.add(new THREE.BoxGeometry(w, h, d), c, o); }
  cyl(c: number, rt: number, rb: number, h: number, o: PartOpts = {}, seg = 8) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), c, o); }
  cone(c: number, r: number, h: number, o: PartOpts = {}, seg = 8) { return this.add(new THREE.ConeGeometry(r, h, seg), c, o); }
  ball(c: number, r: number, o: PartOpts = {}, seg = 10) { return this.add(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 2)), c, o); }
  gem(c: number, r: number, o: PartOpts = {}) { return this.add(new THREE.OctahedronGeometry(r), c, o); }
  rock(c: number, r: number, o: PartOpts = {}) { return this.add(new THREE.DodecahedronGeometry(r), c, o); }
  cap(c: number, r: number, len: number, o: PartOpts = {}) { return this.add(new THREE.CapsuleGeometry(r, len, 3, 8), c, o); }
  torus(c: number, r: number, t: number, o: PartOpts = {}) { return this.add(new THREE.TorusGeometry(r, t, 6, 24), c, o); }
  get empty() { return this.parts.length === 0; }
  build() {
    const g = mergeGeometries(this.parts, false)!;
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    g.computeBoundingSphere();
    return g;
  }
  mesh(mat: THREE.Material = sharedToon, shadow = true) {
    const m = new THREE.Mesh(this.build(), mat);
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  }
}

export function addOutline(mesh: THREE.Mesh) {
  const o = new THREE.Mesh(mesh.geometry, outlineMat);
  o.name = 'outline';
  mesh.add(o);
}

export function disposeObject(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.geometry && c.name !== 'outline') m.geometry.dispose();
    const mat = m.material as THREE.Material | undefined;
    if (mat && mat !== sharedToon && mat !== sharedGlow && mat !== outlineMat && !Array.isArray(mat)) mat.dispose();
    if ((c as THREE.InstancedMesh).isInstancedMesh) (c as THREE.InstancedMesh).dispose();
  });
  o.removeFromParent();
}
