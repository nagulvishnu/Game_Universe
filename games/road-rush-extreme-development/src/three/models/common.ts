import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { optionOf, type Custom } from "../../game/vehicles";

export interface AnimState {
  steer: number;
  spin: number; // metres travelled
  roll: number;
  pitch: number;
  heave: number;
  lean: number;
  wheelie: number;
  braking: boolean;
  nitro: boolean;
  drift: number;
  time: number;
  view: "external" | "hood" | "cockpit";
  lightsOn: boolean;
}

export interface VehicleModel {
  root: THREE.Group;
  update(a: AnimState): void;
  hood: THREE.Vector3;
  cockpit: THREE.Vector3;
  rearWheels: THREE.Vector3[];
  dispose(): void;
}

export const std = (color: THREE.ColorRepresentation, roughness = 0.6, metalness = 0.1, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

export function paintMaterial(color: string, finish: string) {
  const p = {
    gloss: { roughness: 0.32, metalness: 0.25, clearcoat: 1 },
    metallic: { roughness: 0.3, metalness: 0.75, clearcoat: 1 },
    matte: { roughness: 0.82, metalness: 0.15, clearcoat: 0 },
    chrome: { roughness: 0.07, metalness: 1, clearcoat: 0.5 },
  }[finish as "gloss"] ?? { roughness: 0.32, metalness: 0.25, clearcoat: 1 };
  return new THREE.MeshPhysicalMaterial({ color, ...p, clearcoatRoughness: 0.08, side: THREE.DoubleSide });
}

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  parent.add(m);
  return m;
}

export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

const UP = new THREE.Vector3(0, 1, 0);
/** A capsule / tube stretched between two points. */
export function limb(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material, parent: THREE.Object3D, capsule = true) {
  const dir = b.clone().sub(a);
  const len = dir.length();
  const geo = capsule ? new THREE.CapsuleGeometry(r, len, 3, 8) : new THREE.CylinderGeometry(r, r, len, 10);
  const m = mesh(geo, mat, parent);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, dir.normalize());
  return m;
}

let glowTex: THREE.CanvasTexture | null = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.5, "rgba(255,255,255,0.45)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.userData.shared = true;
  return glowTex;
}

export function glowPlane(color: THREE.ColorRepresentation, w: number, l: number, opacity: number, parent: THREE.Object3D, y = 0.04, shadow = false) {
  const mat = new THREE.MeshBasicMaterial({
    color, map: glowTexture(), transparent: true, opacity, depthWrite: false,
    blending: shadow ? THREE.NormalBlending : THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  parent.add(m);
  return m;
}

export function makeFlame(parent: THREE.Object3D, pos: THREE.Vector3, size = 1) {
  const group = new THREE.Group();
  group.position.copy(pos);
  const layer = (r: number, l: number, color: string, op: number) => {
    const g = new THREE.ConeGeometry(r * size, l * size, 10, 1, true);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, (-l * size) / 2);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    group.add(m);
  };
  layer(0.11, 0.9, "#2f7bff", 0.6);
  layer(0.065, 0.55, "#bfe4ff", 0.9);
  group.visible = false;
  parent.add(group);
  return group;
}

/** Wheel = pivot (steering) > spinner (rolling) */
export function makeWheel(radius: number, width: number, style: string, bike = false) {
  const pivot = new THREE.Group();
  const spinner = new THREE.Group();
  pivot.add(spinner);
  const tireMat = std("#141416", 0.92, 0);
  const rimMat = std(style === "goldr" ? "#c9a54a" : style === "aero" ? "#3a3f47" : "#c3c8d0", 0.25, 0.9);
  if (bike) {
    const t = new THREE.TorusGeometry(radius - 0.075, 0.075, 12, 28);
    t.rotateY(Math.PI / 2);
    t.scale(width / 0.15, 1, 1);
    mesh(t, tireMat, spinner);
  } else {
    const hw = width / 2;
    const pts = [[0.66, -hw * 0.9], [0.9, -hw], [1, -hw * 0.7], [1, hw * 0.7], [0.9, hw], [0.66, hw * 0.9]].map(([r, y]) => new THREE.Vector2(r * radius, y));
    const t = new THREE.LatheGeometry(pts, 24);
    t.rotateZ(Math.PI / 2);
    mesh(t, tireMat, spinner);
  }
  const rimR = bike ? radius - 0.12 : radius * 0.67;
  const parts: THREE.BufferGeometry[] = [];
  const ring = new THREE.TorusGeometry(rimR, radius * 0.045, 6, 28);
  ring.rotateY(Math.PI / 2);
  const faces = bike ? [0] : [-width * 0.4, width * 0.4];
  for (const fx of faces) {
    parts.push(ring.clone().translate(fx, 0, 0));
    const hub = new THREE.CylinderGeometry(rimR * 0.22, rimR * 0.22, 0.05, 12);
    hub.rotateZ(Math.PI / 2);
    parts.push(hub.translate(fx, 0, 0));
    const spoke = (angle: number, w: number, offset = 0) => {
      const s = new THREE.BoxGeometry(0.035, rimR * 0.98, w);
      s.translate(0, rimR * 0.49, offset);
      s.rotateX(angle);
      s.translate(fx, 0, 0);
      parts.push(s);
    };
    if (style === "multi" || style === "goldr") for (let i = 0; i < (style === "goldr" ? 7 : 12); i++) spoke((i / (style === "goldr" ? 7 : 12)) * Math.PI * 2, style === "goldr" ? rimR * 0.17 : rimR * 0.08);
    else if (style === "mesh") for (let i = 0; i < 8; i++) for (const o of [-0.3, 0.3]) spoke((i / 8) * Math.PI * 2 + o, rimR * 0.06);
    else if (style === "aero") {
      const disc = new THREE.CylinderGeometry(rimR, rimR, 0.03, 24);
      disc.rotateZ(Math.PI / 2);
      parts.push(disc.translate(fx, 0, 0));
      for (let i = 0; i < 3; i++) {
        const s = new THREE.BoxGeometry(0.045, rimR * 0.5, rimR * 0.12);
        s.translate(0, rimR * 0.6, 0);
        s.rotateX((i / 3) * Math.PI * 2);
        parts.push(s.translate(fx, 0, 0));
      }
    } else for (let i = 0; i < 5; i++) spoke((i / 5) * Math.PI * 2, rimR * 0.2);
  }
  mesh(mergeGeometries(parts)!, rimMat, spinner);
  // brake disc
  const disc = new THREE.CylinderGeometry(rimR * 0.7, rimR * 0.7, 0.02, 20);
  disc.rotateZ(Math.PI / 2);
  mesh(disc, std("#5c6068", 0.4, 0.9), spinner, 0, 0, 0, false);
  if (!bike) mesh(box(0.06, rimR * 0.5, rimR * 0.3), std("#c81e1e", 0.4, 0.4), pivot, 0, rimR * 0.45, -rimR * 0.2, false);
  return { pivot, spinner };
}

export function headlightColor(custom: Custom) {
  return optionOf("headlights", custom).color ?? "#eaf4ff";
}

export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh && !(o as THREE.Points).isPoints) return;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) {
      const map = (mat as THREE.MeshBasicMaterial).map;
      if (map && !map.userData.shared) map.dispose();
      mat.dispose();
    }
  });
}

const signature = (m: THREE.Material) => {
  const s = m as THREE.MeshStandardMaterial;
  if (s.type !== "MeshStandardMaterial" || s.map || s.transparent || s.emissive.getHex() !== 0) return m.uuid;
  return `${s.color.getHex()}|${s.roughness}|${s.metalness}|${s.side}|${s.polygonOffset}`;
};

/** Collapse sibling meshes that share a material into one draw call. Animated groups stay separate. */
export function mergeStatic(node: THREE.Object3D) {
  const buckets = new Map<string, THREE.Mesh[]>();
  for (const child of [...node.children]) {
    mergeStatic(child);
    const m = child as THREE.Mesh;
    if (!m.isMesh || m.children.length || Array.isArray(m.material) || m.material.transparent) continue;
    const key = `${signature(m.material)}|${m.castShadow}`;
    buckets.set(key, [...(buckets.get(key) ?? []), m]);
  }
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const parts = list.map((m) => {
      m.updateMatrix();
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(m.matrix);
      for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
      if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      return g;
    });
    const merged = mergeGeometries(parts);
    parts.forEach((g) => g.dispose());
    if (!merged) continue;
    const out = new THREE.Mesh(merged, list[0].material);
    out.castShadow = list[0].castShadow;
    list.forEach((m) => {
      node.remove(m);
      m.geometry.dispose();
    });
    node.add(out);
  }
}
