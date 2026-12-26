import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

let gradient: THREE.DataTexture | null = null;
function grad() {
  if (!gradient) {
    const data = new Uint8Array([90, 90, 90, 255, 160, 160, 160, 255, 225, 225, 225, 255, 255, 255, 255, 255]);
    gradient = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
    gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
    gradient.needsUpdate = true;
  }
  return gradient;
}

const toonCache = new Map<string, THREE.MeshToonMaterial>();
export function toon(color: number, emissive = 0, emissiveIntensity = 1) {
  const key = `${color}-${emissive}-${emissiveIntensity}`;
  let m = toonCache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, emissive, emissiveIntensity, gradientMap: grad() });
    toonCache.set(key, m);
  }
  return m;
}
export const glow = (color: number) => toon(color, color, 0.9);
export const outlineMat = new THREE.MeshBasicMaterial({ color: 0x120c18, side: THREE.BackSide });

const geoCache = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}
const k = (...n: number[]) => n.map((v) => v.toFixed(3)).join(",");
export const box = (x: number, y: number, z: number) => cached(`b${k(x, y, z)}`, () => new THREE.BoxGeometry(x, y, z));
export const sphere = (r: number, seg = 10) => cached(`s${k(r, seg)}`, () => new THREE.SphereGeometry(r, seg, Math.max(6, seg - 2)));
export const cone = (r: number, h: number, seg = 7) => cached(`c${k(r, h, seg)}`, () => new THREE.ConeGeometry(r, h, seg));
export const cyl = (rt: number, rb: number, h: number, seg = 8) => cached(`y${k(rt, rb, h, seg)}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
export const capsule = (r: number, len: number) => cached(`p${k(r, len)}`, () => new THREE.CapsuleGeometry(r, len, 3, 8));
export const ico = (r: number, d = 0) => cached(`i${k(r, d)}`, () => new THREE.IcosahedronGeometry(r, d));
export const torus = (r: number, t: number, arc = Math.PI * 2) => cached(`t${k(r, t, arc)}`, () => new THREE.TorusGeometry(r, t, 6, 28, arc));

export type V3 = [number, number, number];
export function part(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 | number = 1, outline = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  if (typeof scale === "number") m.scale.setScalar(scale);
  else m.scale.set(...scale);
  m.castShadow = true;
  if (outline) {
    const o = new THREE.Mesh(geo, outlineMat);
    o.scale.setScalar(1 + outline);
    m.add(o);
  }
  parent.add(m);
  return m;
}
export function joint(parent: THREE.Object3D, pos: V3 = [0, 0, 0]) {
  const g = new THREE.Group();
  g.position.set(...pos);
  g.rotation.order = "YXZ";
  parent.add(g);
  return g;
}

let vertexToon: THREE.MeshToonMaterial | null = null;
const merged = new Map<string, THREE.BufferGeometry>();

/**
 * Collapse the static meshes hanging off each joint into as few draw calls as possible.
 * Plain toon colours are baked into vertex colours; results are cached so identical models share geometry.
 * Only use on hierarchies whose animation moves groups (joints), never individual meshes.
 */
export function mergeRig(root: THREE.Object3D) {
  vertexToon ??= new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad() });
  const nodes: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) nodes.push(o);
  });
  for (const node of nodes) {
    const buckets = new Map<THREE.Material, { geo: THREE.BufferGeometry; m: THREE.Matrix4; color: THREE.Color }[]>();
    const used: THREE.Object3D[] = [];
    for (const child of node.children) {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || !mesh.visible || mesh.children.some((c) => (c as THREE.Mesh).material !== outlineMat)) continue;
      mesh.updateMatrix();
      const mat = mesh.material as THREE.MeshToonMaterial;
      const plain = mat.isMeshToonMaterial && mat.emissive.getHex() === 0 && !mat.transparent && mat.side === THREE.FrontSide;
      const push = (key: THREE.Material, m: THREE.Matrix4) => {
        let list = buckets.get(key);
        if (!list) buckets.set(key, (list = []));
        list.push({ geo: mesh.geometry, m, color: mat.color });
      };
      push(plain ? vertexToon! : mat, mesh.matrix);
      for (const outline of mesh.children) {
        outline.updateMatrix();
        push(outlineMat, mesh.matrix.clone().multiply(outline.matrix));
      }
      used.push(mesh);
    }
    for (const mesh of used) node.remove(mesh);
    for (const [mat, list] of buckets) {
      const bake = mat === vertexToon;
      const key = `${bake ? "v" : "p"}|${list.map((e) => `${e.geo.id}:${bake ? e.color.getHex() : ""}:${e.m.elements.map((v) => v.toFixed(3)).join(",")}`).join(";")}`;
      let geo = merged.get(key);
      if (!geo) {
        const parts = list.map((e) => {
          const g = e.geo.index ? e.geo.toNonIndexed() : e.geo.clone();
          g.deleteAttribute("uv");
          g.applyMatrix4(e.m);
          if (bake) {
            const n = g.attributes.position.count;
            const col = new Float32Array(n * 3);
            for (let i = 0; i < n; i++) col.set([e.color.r, e.color.g, e.color.b], i * 3);
            g.setAttribute("color", new THREE.BufferAttribute(col, 3));
          }
          return g;
        });
        geo = mergeGeometries(parts)!;
        parts.forEach((g) => g.dispose());
        merged.set(key, geo);
      }
      const out = new THREE.Mesh(geo, mat);
      out.castShadow = mat !== outlineMat;
      node.add(out);
    }
  }
}
