import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Appearance, WeaponId } from "../types";

// ---------- shared materials ----------
let gradient: THREE.DataTexture | null = null;
function gradientMap() {
  if (!gradient) {
    const d = new Uint8Array([70, 70, 70, 255, 140, 140, 140, 255, 215, 215, 215, 255, 255, 255, 255, 255]);
    gradient = new THREE.DataTexture(d, 4, 1, THREE.RGBAFormat);
    gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
    gradient.needsUpdate = true;
  }
  return gradient;
}

const toonCache = new Map<string, THREE.MeshToonMaterial>();
export function toon(color: string): THREE.MeshToonMaterial {
  let m = toonCache.get(color);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: gradientMap() });
    m.emissive = new THREE.Color(color).multiplyScalar(0.12);
    toonCache.set(color, m);
  }
  return m;
}
const glowCache = new Map<string, THREE.MeshBasicMaterial>();
export function glow(color: string, intensity = 2): THREE.MeshBasicMaterial {
  const key = `${color}:${intensity}`;
  let m = glowCache.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), toneMapped: false });
    glowCache.set(key, m);
  }
  return m;
}
const outlineMat = new THREE.MeshBasicMaterial({ color: "#07040f", side: THREE.BackSide });

const geoCache = new Map<string, THREE.BufferGeometry>();
function geo(key: string, make: () => THREE.BufferGeometry) {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}
export const box = (w: number, h: number, d: number) => geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
export const capsule = (r: number, l: number) => geo(`c${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 4, 10));
export const sphere = (r: number) => geo(`s${r}`, () => new THREE.SphereGeometry(r, 16, 12));
export const cone = (r: number, h: number, s = 6) => geo(`k${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s));
export const cyl = (a: number, b: number, h: number, s = 10) => geo(`y${a},${b},${h},${s}`, () => new THREE.CylinderGeometry(a, b, h, s));
export const torus = (r: number, t: number) => geo(`t${r},${t}`, () => new THREE.TorusGeometry(r, t, 8, 32));

export function mesh(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, outline = 0): THREE.Mesh {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  parent.add(o);
  if (outline) {
    const e = new THREE.Mesh(g, outlineMat);
    e.scale.setScalar(1 + outline);
    o.add(e);
  }
  return o;
}

// ---------- humanoid rig ----------
export const JOINTS = ["hips", "spine", "chest", "neck", "armL", "foreL", "handL", "armR", "foreR", "handR", "legL", "shinL", "legR", "shinR"] as const;
export type Joint = (typeof JOINTS)[number];

export interface Humanoid {
  root: THREE.Group;
  body: THREE.Group;
  joints: Record<Joint, THREE.Group>;
  head: THREE.Group;
  weapon: THREE.Group;
  offhand: THREE.Group;
  bladeBase: THREE.Object3D;
  bladeTip: THREE.Object3D;
  flashMeshes: THREE.Mesh[];
}

export interface HumanoidStyle {
  suit: string;
  trim: string;
  skin: string;
  hairColor: string;
  eyeColor: string;
  energy: string;
  hair: number;
  outfit: number;
  armor: number;
  accessory: number;
  helmet?: boolean;
  bulk?: number;
}

const faceCache = new Map<string, THREE.CanvasTexture>();
function faceTexture(eye: string) {
  let t = faceCache.get(eye);
  if (t) return t;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  for (const cx of [40, 88]) {
    g.fillStyle = "#fff";
    g.beginPath();
    g.ellipse(cx, 62, 15, 13, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = eye;
    g.beginPath();
    g.ellipse(cx, 64, 9, 12, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#0b0716";
    g.beginPath();
    g.ellipse(cx, 65, 4, 6, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(cx + 4, 58, 3.5, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#1a1024";
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(cx - 17, 54);
    g.quadraticCurveTo(cx, 43, cx + 17, 53);
    g.stroke();
  }
  g.strokeStyle = "#8a4a50";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(56, 100);
  g.quadraticCurveTo(64, 103, 72, 100);
  g.stroke();
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  faceCache.set(eye, t);
  return t;
}

function spike(parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, rx: number, rz: number, len: number, r = 0.065) {
  const s = mesh(parent, cone(r, len, 5), mat, x, y, z, 0.12);
  s.rotation.set(rx, 0, rz);
  return s;
}

function buildHair(head: THREE.Group, style: number, color: string) {
  const m = toon(color);
  const cap = mesh(head, sphere(0.172), m, 0, 0.035, -0.022, 0.07);
  cap.scale.set(1.02, 0.98, 1.02);
  // bangs
  for (let i = -2; i <= 2; i++) spike(head, m, i * 0.055, 0.135 - Math.abs(i) * 0.012, 0.135, Math.PI - 0.25, i * 0.22, 0.13, 0.045);
  if (style === 0) {
    // spiky
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      spike(head, m, Math.sin(a) * 0.11, 0.16, Math.cos(a) * 0.09 - 0.04, Math.cos(a) * 0.9 - 0.3, -Math.sin(a) * 0.9, 0.2);
    }
  } else if (style === 1) {
    // long flowing
    for (let i = -2; i <= 2; i++) spike(head, m, i * 0.065, -0.2, -0.13, Math.PI + 0.12, i * 0.06, 0.6, 0.085);
    for (const s of [-1, 1]) spike(head, m, s * 0.155, -0.08, 0.04, Math.PI, s * 0.08, 0.34, 0.045);
  } else if (style === 2) {
    // high ponytail
    mesh(head, sphere(0.06), m, 0, 0.13, -0.16, 0.1);
    spike(head, m, 0, -0.06, -0.27, Math.PI + 0.5, 0, 0.5, 0.11);
  } else if (style === 3) {
    // bob
    for (const s of [-1, 1]) {
      const b = mesh(head, capsule(0.065, 0.14), m, s * 0.13, -0.05, -0.02, 0.1);
      b.rotation.z = s * -0.12;
    }
    mesh(head, capsule(0.11, 0.1), m, 0, -0.05, -0.09, 0.08);
  } else {
    // mohawk
    for (let i = 0; i < 6; i++) spike(head, m, 0, 0.19 - Math.max(0, i - 3) * 0.04, 0.1 - i * 0.055, -i * 0.18, 0, 0.19, 0.05);
  }
}

const mergedCache = new Map<string, THREE.BufferGeometry>();

/**
 * Collapses the meshes under each joint into one mesh per material (plus one outline shell).
 * Geometry is cached per style, so identical characters share buffers.
 */
function compact(groups: [string, THREE.Object3D][], styleKey: string): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  for (const [name, group] of groups) {
    const buckets = new Map<THREE.Material, { mesh: THREE.Mesh; matrix: THREE.Matrix4 }[]>();
    const put = (mat: THREE.Material, entry: { mesh: THREE.Mesh; matrix: THREE.Matrix4 }) => {
      const list = buckets.get(mat);
      if (list) list.push(entry);
      else buckets.set(mat, [entry]);
    };
    const meshes = group.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh);
    for (const m of meshes) {
      m.updateMatrix();
      put(m.material as THREE.Material, { mesh: m, matrix: m.matrix.clone() });
      for (const child of m.children as THREE.Mesh[]) {
        child.updateMatrix();
        put(child.material as THREE.Material, { mesh: child, matrix: m.matrix.clone().multiply(child.matrix) });
      }
      group.remove(m);
    }
    let i = 0;
    for (const [mat, list] of buckets) {
      const key = `${styleKey}|${name}|${i++}`;
      let g = mergedCache.get(key);
      if (!g) {
        g = mergeGeometries(list.map((e) => e.mesh.geometry.clone().applyMatrix4(e.matrix)));
        mergedCache.set(key, g);
      }
      const merged = new THREE.Mesh(g, mat);
      merged.castShadow = mat !== outlineMat;
      group.add(merged);
      if (mat !== outlineMat && !mat.transparent) out.push(merged);
    }
  }
  return out;
}

export function createHumanoid(st: HumanoidStyle): Humanoid {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const j = {} as Record<Joint, THREE.Group>;
  const bulk = st.bulk ?? 1;
  const mk = (name: Joint, parent: THREE.Object3D, x: number, y: number, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.order = "YXZ";
    parent.add(g);
    j[name] = g;
    return g;
  };
  const suit = toon(st.suit);
  const trim = toon(st.trim);
  const skin = toon(st.skin);
  const lit = glow(st.energy, 1.8);
  const add = (p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, o = 0.09) => {
    return mesh(p, g, m, x, y, z, o);
  };

  const hips = mk("hips", body, 0, 0.98);
  add(hips, box(0.3 * bulk, 0.16, 0.19), suit);
  add(hips, box(0.32 * bulk, 0.045, 0.21), trim, 0, 0.07);
  const spine = mk("spine", hips, 0, 0.08);
  add(spine, cyl(0.135, 0.12, 0.24), suit, 0, 0.1).scale.set(bulk, 1, 0.75 * bulk);
  const chest = mk("chest", spine, 0, 0.22);
  add(chest, cyl(0.2, 0.135, 0.3), suit, 0, 0.13).scale.set(bulk, 1, 0.68 * bulk);
  mesh(chest, sphere(0.035), lit, 0, 0.16, 0.13 * bulk);
  mesh(chest, box(0.018, 0.2, 0.012), lit, 0.085, 0.09, 0.118 * bulk).rotation.z = -0.35;
  mesh(chest, box(0.018, 0.2, 0.012), lit, -0.085, 0.09, 0.118 * bulk).rotation.z = 0.35;
  if (st.armor >= 1) {
    add(chest, box(0.34 * bulk, 0.11, 0.26 * bulk), trim, 0, 0.235, 0, 0.07);
    mesh(chest, box(0.2, 0.012, 0.01), lit, 0, 0.235, 0.135 * bulk);
  }
  if (st.armor >= 2) add(chest, box(0.2, 0.26, 0.08), trim, 0, 0.11, -0.15 * bulk);

  const neck = mk("neck", chest, 0, 0.3);
  add(neck, cyl(0.048, 0.055, 0.1), skin, 0, 0.04);
  const head = new THREE.Group();
  head.position.set(0, 0.21, 0);
  neck.add(head);
  if (st.helmet) {
    add(head, sphere(0.15), trim, 0, 0, 0, 0.08);
    mesh(head, box(0.2, 0.04, 0.05), glow(st.eyeColor, 3), 0, 0.01, 0.125);
    add(head, box(0.05, 0.1, 0.22), suit, 0, 0.13, -0.02);
  } else {
    const h = add(head, sphere(0.155), skin, 0, 0, 0, 0.07);
    h.scale.set(0.95, 1.05, 0.95);
    const face = new THREE.Mesh(
      geo("face", () => new THREE.SphereGeometry(0.1575, 20, 16, Math.PI / 2 - 0.85, 1.7, Math.PI / 2 - 0.85, 1.7)),
      new THREE.MeshBasicMaterial({ map: faceTexture(st.eyeColor), transparent: true, depthWrite: false }),
    );
    face.scale.set(0.95, 1.05, 0.95);
    head.add(face);
    add(head, cone(0.07, 0.09, 8), skin, 0, -0.125, 0.04, 0).rotation.x = Math.PI;
    buildHair(head, st.hair, st.hairColor);
  }
  if (st.accessory === 1) {
    mesh(head, box(0.012, 0.05, 0.09), lit, 0.157, 0, 0.02);
    mesh(head, box(0.04, 0.06, 0.06), trim, 0.16, -0.01, -0.02);
  } else if (st.accessory === 2) {
    mesh(head, box(0.27, 0.045, 0.02), glow(st.energy, 1.2), 0, 0.015, 0.162);
  } else if (st.accessory === 3) {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 32, Math.PI * 1.6), glow(st.energy, 2.5));
    halo.position.set(0, 0.27, -0.03);
    halo.rotation.x = Math.PI / 2 - 0.2;
    head.add(halo);
  }

  for (const [side, s] of [["L", 1], ["R", -1]] as const) {
    const arm = mk(`arm${side}` as Joint, chest, s * 0.235 * bulk, 0.22);
    add(arm, sphere(0.075 * bulk), trim, 0, 0, 0);
    add(arm, capsule(0.052 * bulk, 0.2), st.outfit === 1 ? skin : suit, 0, -0.15);
    const fore = mk(`fore${side}` as Joint, arm, 0, -0.3);
    add(fore, capsule(0.048 * bulk, 0.18), suit, 0, -0.12);
    add(fore, cyl(0.066 * bulk, 0.055 * bulk, 0.14), trim, 0, -0.17, 0, 0.08);
    mesh(fore, box(0.012, 0.11, 0.012), lit, s * 0.068 * bulk, -0.17, 0);
    const hand = mk(`hand${side}` as Joint, fore, 0, -0.28);
    add(hand, box(0.065, 0.085, 0.075), skin, 0, -0.03, 0, 0.1);

    const leg = mk(`leg${side}` as Joint, hips, s * 0.095 * bulk, -0.05);
    add(leg, capsule(0.078 * bulk, 0.3), suit, 0, -0.21);
    if (st.armor >= 1) add(leg, box(0.1, 0.2, 0.05), trim, 0, -0.22, 0.075 * bulk, 0.07);
    const shin = mk(`shin${side}` as Joint, leg, 0, -0.44);
    add(shin, capsule(0.062 * bulk, 0.3), suit, 0, -0.19);
    add(shin, box(0.12 * bulk, 0.22, 0.13), trim, 0, -0.32, 0, 0.07);
    add(shin, box(0.12, 0.085, 0.24), trim, 0, -0.45, 0.04, 0.08);
    mesh(shin, box(0.124, 0.012, 0.244), lit, 0, -0.48, 0.04);
  }

  // outfit silhouettes
  if (st.outfit === 0) {
    const collar = add(chest, cyl(0.11, 0.14, 0.09, 8), trim, 0, 0.29, -0.01, 0.06);
    collar.scale.z = 0.85;
    for (const s of [-1, 1]) add(hips, box(0.12, 0.34, 0.025), suit, s * 0.095, -0.2, -0.12).rotation.x = 0.18;
  } else if (st.outfit === 2) {
    for (const s of [-1, 0, 1]) add(hips, box(0.14, 0.68, 0.025), suit, s * 0.125, -0.34, -0.14 + Math.abs(s) * 0.02).rotation.set(0.14, 0, s * 0.08);
    for (const s of [-1, 1]) add(chest, box(0.09, 0.19, 0.03), trim, s * 0.09, 0.34, -0.08).rotation.z = s * -0.25;
  } else if (st.outfit === 3) {
    for (const s of [-1, 1]) {
      mesh(chest, box(0.012, 0.34, 0.012), lit, s * 0.16, 0.05, 0.08);
      mesh(j[s > 0 ? "legL" : "legR"], box(0.012, 0.36, 0.012), lit, s * 0.08, -0.21, 0);
    }
  }

  const solid = compact([...JOINTS.map((n): [string, THREE.Object3D] => [n, j[n]]), ["head", head]], JSON.stringify(st));

  const weapon = new THREE.Group();
  j.handR.add(weapon);
  weapon.position.set(0, -0.035, 0);
  const offhand = new THREE.Group();
  j.handL.add(offhand);
  offhand.position.set(0, -0.035, 0);
  const bladeBase = new THREE.Object3D();
  const bladeTip = new THREE.Object3D();
  j.handR.add(bladeBase, bladeTip);

  return { root, body, joints: j, head, weapon, offhand, bladeBase, bladeTip, flashMeshes: solid };
}

export function playerStyle(a: Appearance, armorId: string): HumanoidStyle {
  const outfits = [
    ["#1c2440", "#e8ecf6"],
    ["#2a1830", "#ff4f8b"],
    ["#14141c", "#b8323f"],
    ["#0d0f18", "#3a3f5c"],
  ];
  const [suit, trim0] = outfits[a.outfit % 4];
  const armorTrim: Record<string, string> = { aegis: "#4fc3ff", wraith: "#5a3c80", sovereign: "#e8c872" };
  return {
    suit,
    trim: armorTrim[armorId] ?? trim0,
    skin: "#ffd9c2",
    hairColor: a.hairColor,
    eyeColor: a.eyeColor,
    energy: a.energyColor,
    hair: a.hair,
    outfit: a.outfit,
    armor: a.armorStyle,
    accessory: a.accessory,
  };
}

/** Builds weapon meshes into the hands and sets blade trail markers. */
export function equipWeapon(h: Humanoid, id: WeaponId, skin: number, energy: string) {
  h.weapon.clear();
  h.offhand.clear();
  const frames = [
    ["#2b3150", energy],
    ["#4a0d18", "#ff3355"],
    ["#e9e4d8", "#ffd166"],
  ];
  const [frameC, edgeC] = frames[skin % 3];
  const frame = toon(frameC);
  const edge = glow(edgeC, 2.2);
  const core = glow(edgeC, 3.5);
  const dir = new THREE.Vector3(0, -0.3, 1).normalize();
  const rot = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  const holder = (p: THREE.Group) => {
    const g = new THREE.Group();
    g.quaternion.copy(rot);
    p.add(g);
    return g;
  };
  const g = holder(h.weapon);
  let base = 0.15;
  let tip = 1.3;
  if (id === "katana") {
    mesh(g, box(0.035, 0.045, 0.24), frame, 0, 0, 0);
    mesh(g, box(0.1, 0.12, 0.025), frame, 0, 0, 0.13);
    mesh(g, box(0.02, 0.085, 1.05), frame, 0, 0, 0.67);
    mesh(g, box(0.024, 0.022, 1.08), edge, 0, -0.05, 0.69);
  } else if (id === "dual") {
    for (const hand of [g, holder(h.offhand)]) {
      mesh(hand, box(0.04, 0.05, 0.16), frame);
      mesh(hand, box(0.025, 0.1, 0.55), edge, 0, 0, 0.36);
      mesh(hand, box(0.04, 0.02, 0.6), frame, 0, 0.06, 0.34);
    }
    tip = 0.75;
  } else if (id === "heavy") {
    mesh(g, box(0.06, 0.07, 0.42), frame, 0, 0, 0.02);
    mesh(g, box(0.16, 0.3, 0.12), frame, 0, 0, 0.27);
    mesh(g, box(0.07, 0.3, 1.25), frame, 0, 0, 0.95, 0.04);
    mesh(g, box(0.075, 0.035, 1.25), edge, 0, -0.165, 0.95);
    mesh(g, box(0.085, 0.025, 0.9), core, 0, 0.02, 0.9);
    tip = 1.6;
  } else if (id === "pistols") {
    for (const hand of [g, holder(h.offhand)]) {
      mesh(hand, box(0.06, 0.1, 0.3), frame, 0, 0, 0.1, 0.08);
      mesh(hand, box(0.064, 0.02, 0.22), edge, 0, 0.035, 0.14);
    }
    tip = 0.3;
  } else if (id === "rifle") {
    mesh(g, box(0.09, 0.14, 0.55), frame, 0, 0, 0.12, 0.05);
    mesh(g, cyl(0.028, 0.028, 0.7), frame, 0, 0.03, 0.72).rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) mesh(g, torus(0.055, 0.012), edge, 0, 0.03, 0.55 + i * 0.16);
    mesh(g, box(0.095, 0.02, 0.45), core, 0, 0.05, 0.12);
    tip = 1.05;
  } else {
    mesh(g, cyl(0.03, 0.03, 1.6), frame, 0, 0, 0.45, 0.1).rotation.x = Math.PI / 2;
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const seg = mesh(g, box(0.02, 0.17 - t * 0.12, 0.16), i % 2 ? edge : core, 0, -0.08 - t * t * 0.55, 1.22 - t * 0.24);
      seg.rotation.x = t * 1.3;
    }
    base = 0.6;
    tip = 1.45;
  }
  h.bladeBase.position.copy(dir).multiplyScalar(base);
  h.bladeTip.position.copy(dir).multiplyScalar(tip);
}

// ---------- animation ----------
export type Pose = Partial<Record<Joint, [number, number, number]>> & { y?: number; tilt?: number };

export interface AnimState {
  t: number;
  phase: number;
  spin: number;
}

/** Blend the rig toward a target pose with frame-rate independent damping. */
export function applyPose(h: Humanoid, p: Pose, dt: number, sharp = 16) {
  const k = 1 - Math.exp(-sharp * dt);
  for (const name of JOINTS) {
    const target = p[name];
    const r = h.joints[name].rotation;
    r.x += ((target?.[0] ?? 0) - r.x) * k;
    r.y += ((target?.[1] ?? 0) - r.y) * k;
    r.z += ((target?.[2] ?? 0) - r.z) * k;
  }
  h.body.position.y += ((p.y ?? 0) - h.body.position.y) * k;
  h.body.rotation.x += ((p.tilt ?? 0) - h.body.rotation.x) * k;
}

export function idlePose(t: number): Pose {
  const b = Math.sin(t * 2);
  return {
    spine: [0.02 + b * 0.015, 0, 0],
    chest: [b * 0.02, 0, 0],
    armL: [0.05, 0, 0.16 + b * 0.02],
    armR: [0.05, 0, -0.16 - b * 0.02],
    foreL: [-0.25, 0, 0],
    foreR: [-0.35, 0, 0],
    legL: [0, 0, 0.05],
    legR: [0, 0, -0.05],
    neck: [-b * 0.015, 0, 0],
  };
}

export function runPose(phase: number, amount: number, sprint: boolean): Pose {
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const a = amount * (sprint ? 1.05 : 0.8);
  return {
    hips: [0, s * 0.1 * a, 0],
    spine: [(sprint ? 0.34 : 0.14) * amount, -s * 0.12 * a, 0],
    chest: [0, -s * 0.1 * a, 0],
    neck: [(sprint ? -0.22 : -0.08) * amount, s * 0.08 * a, 0],
    armL: [s * 0.9 * a, 0, 0.14],
    armR: [-s * 0.9 * a, 0, -0.14],
    foreL: [-0.4 - 0.8 * amount, 0, 0],
    foreR: [-0.4 - 0.8 * amount, 0, 0],
    legL: [-s * 0.95 * a - 0.1 * amount, 0, 0.02],
    legR: [s * 0.95 * a - 0.1 * amount, 0, -0.02],
    shinL: [Math.max(0, c) * 1.5 * a + 0.1, 0, 0],
    shinR: [Math.max(0, -c) * 1.5 * a + 0.1, 0, 0],
    y: Math.abs(c) * 0.07 * a - 0.04 * a,
  };
}

export const airPose = (vy: number): Pose => ({
  spine: [vy > 0 ? 0.05 : 0.15, 0, 0],
  armL: [-0.3, 0, vy > 0 ? 0.5 : 1.0],
  armR: [-0.3, 0, vy > 0 ? -0.5 : -1.0],
  foreL: [-0.6, 0, 0],
  foreR: [-0.6, 0, 0],
  legL: [vy > 0 ? -0.9 : -0.35, 0, 0],
  shinL: [vy > 0 ? 1.5 : 0.5, 0, 0],
  legR: [0.15, 0, 0],
  shinR: [vy > 0 ? 0.8 : 0.4, 0, 0],
});

export const STATIC_POSES: Record<string, Pose> = {
  slide: { spine: [-0.25, 0, 0], hips: [-0.9, 0, 0], legL: [-0.55, 0, 0.1], legR: [0, 0, -0.2], shinR: [1.3, 0, 0], armL: [0.8, 0, 0.6], armR: [-0.5, 0, -0.9], neck: [0.8, 0, 0], y: -0.6 },
  land: { spine: [0.45, 0, 0], legL: [-0.9, 0, 0.1], legR: [-0.6, 0, -0.1], shinL: [1.5, 0, 0], shinR: [1.3, 0, 0], armL: [0.2, 0, 0.6], armR: [0.2, 0, -0.6], y: -0.34 },
  hurt: { spine: [-0.4, 0.2, 0], neck: [-0.4, 0, 0], armL: [0.4, 0, 0.8], armR: [0.3, 0, -0.8], legL: [-0.3, 0, 0], shinL: [0.6, 0, 0] },
  dead: { tilt: -1.45, y: -0.82, armL: [0, 0, 1.3], armR: [0, 0, -1.3], legL: [-0.1, 0, 0.2], neck: [-0.3, 0.4, 0] },
  parry: { spine: [0.1, 0.35, 0], armR: [-1.5, 0.5, -0.2], foreR: [-0.7, 0, 0], handR: [0, 0, 1.4], armL: [-1.2, -0.4, 0.2], foreL: [-1.0, 0, 0], legL: [-0.45, 0, 0.1], shinL: [0.5, 0, 0], legR: [0.35, 0, -0.1], y: -0.08 },
  guard: { spine: [0.15, 0, 0], armR: [-1.0, 0.3, -0.3], foreR: [-1.2, 0, 0], armL: [-1.0, -0.3, 0.3], foreL: [-1.4, 0, 0] },
  wallL: { spine: [0.2, 0, 0.3], armL: [-0.4, 0, 1.5], armR: [-0.6, 0, -0.5], foreR: [-1, 0, 0] },
  wallR: { spine: [0.2, 0, -0.3], armR: [-0.4, 0, -1.5], armL: [-0.6, 0, 0.5], foreL: [-1, 0, 0] },
  grapple: { armL: [-2.8, 0, 0.1], armR: [0.3, 0, -0.5], legL: [-0.5, 0, 0], shinL: [1.0, 0, 0], legR: [0.3, 0, 0], shinR: [0.5, 0, 0], spine: [-0.1, 0, 0] },
  climb: { armL: [-2.7, 0, 0.2], armR: [-2.7, 0, -0.2], foreL: [-0.3, 0, 0], foreR: [-0.3, 0, 0], legL: [-1.4, 0, 0], shinL: [1.8, 0, 0] },
  swim: { tilt: 1.25, y: -0.1, neck: [-1, 0, 0], armL: [-2.4, 0, 0.5], armR: [-0.6, 0, -0.5] },
  dodge: { spine: [0.5, 0, 0], legL: [-1.0, 0, 0], shinL: [1.3, 0, 0], legR: [0.5, 0, 0], shinR: [0.9, 0, 0], armL: [0.9, 0, 0.5], armR: [0.9, 0, -0.5], y: -0.28 },
  cast: { spine: [0.1, -0.3, 0], armL: [-1.55, 0, 0.05], handL: [-0.6, 0, 0], armR: [0.5, 0, -0.5], legL: [-0.4, 0, 0.1], shinL: [0.4, 0, 0], legR: [0.3, 0, -0.1] },
  overdrive: { spine: [-0.25, 0, 0], neck: [-0.3, 0, 0], armL: [-0.3, 0, 1.1], armR: [-0.3, 0, -1.1], foreL: [-1.3, 0, 0], foreR: [-1.3, 0, 0], legL: [0, 0, 0.3], legR: [0, 0, -0.3] },
  victory: { spine: [-0.1, 0.2, 0], armR: [-2.7, 0, -0.3], foreR: [-0.2, 0, 0], armL: [0.2, 0, 0.4], foreL: [-1.4, 0, 0], neck: [-0.15, -0.2, 0], legL: [0, 0, 0.15], legR: [0, 0, -0.15] },
  ride: { spine: [0.55, 0, 0], neck: [-0.5, 0, 0], legL: [-1.4, 0, 0.35], legR: [-1.4, 0, -0.35], shinL: [1.5, 0, 0], shinR: [1.5, 0, 0], armL: [-1.1, 0, 0.15], armR: [-1.1, 0, -0.15], foreL: [-0.4, 0, 0], foreR: [-0.4, 0, 0], y: -0.25 },
};

interface Swing {
  a: Pose;
  b: Pose;
  spin?: number;
}

const lunge: Pose = { legL: [-0.75, 0, 0.08], shinL: [0.8, 0, 0], legR: [0.55, 0, -0.08], shinR: [0.35, 0, 0], y: -0.13 };
const swing = (a: Pose, b: Pose, spin = 0): Swing => ({ a: { ...lunge, ...a }, b: { ...lunge, ...b }, spin });

export const SWINGS: Record<string, Swing> = {
  slashR: swing(
    { spine: [0, -0.7, 0], chest: [0, -0.3, 0], armR: [-1.45, -1.4, 0], handR: [1.3, 0, 0], armL: [-0.6, 0, 0.4] },
    { spine: [0.2, 0.7, 0], chest: [0, 0.35, 0], armR: [-1.35, 1.1, 0], handR: [1.3, 0, 0], armL: [0.4, 0, 0.8] },
  ),
  slashL: swing(
    { spine: [0, 0.7, 0], chest: [0, 0.3, 0], armR: [-1.5, 1.2, 0], handR: [1.3, 0, -0.5], armL: [0.2, 0, 0.5] },
    { spine: [0.15, -0.7, 0], chest: [0, -0.35, 0], armR: [-1.35, -1.3, 0], handR: [1.3, 0, 0], armL: [-0.7, 0, 0.5] },
  ),
  slashDown: swing(
    { spine: [-0.35, -0.15, 0], armR: [-3.0, 0, -0.15], foreR: [-0.4, 0, 0], armL: [-2.6, 0, 0.2], foreL: [-0.8, 0, 0] },
    { spine: [0.55, 0.1, 0], armR: [-0.65, 0.2, 0], handR: [0.7, 0, 0], armL: [-0.5, 0, 0.4] },
  ),
  slashUp: swing(
    { spine: [0.45, -0.4, 0], armR: [0.3, -0.5, -0.3], handR: [0.6, 0, 0], armL: [-0.5, 0, 0.3] },
    { spine: [-0.4, 0.3, 0], armR: [-2.9, 0.2, -0.1], armL: [0.5, 0, 0.6] },
  ),
  thrust: swing(
    { spine: [0.1, -0.8, 0], armR: [0.35, 0, -0.3], foreR: [-2.0, 0, 0], handR: [0.4, 0, 0], armL: [-1.4, 0, 0.1] },
    { spine: [0.35, 0.4, 0], armR: [-1.55, 0.1, 0], handR: [1.55, 0, 0], armL: [0.8, 0, 0.5] },
  ),
  spin: swing(
    { spine: [0.2, -0.6, 0], armR: [-1.4, -1.2, 0], handR: [1.3, 0, 0], armL: [-1.4, 1.2, 0] },
    { spine: [0.1, 0.4, 0], armR: [-1.5, -0.6, 0], handR: [1.4, 0, 0], armL: [-1.5, 0.6, 0] },
    Math.PI * 2,
  ),
  cross: swing(
    { spine: [-0.15, 0, 0], armR: [-2.2, -1.0, 0], armL: [-2.2, 1.0, 0], handR: [0.8, 0, 0], handL: [0.8, 0, 0] },
    { spine: [0.4, 0, 0], armR: [-0.9, 0.7, 0], armL: [-0.9, -0.7, 0], handR: [1.3, 0, 0], handL: [1.3, 0, 0] },
  ),
  jabL: swing(
    { spine: [0, 0.5, 0], armL: [-0.4, 0.8, 0], foreL: [-1.6, 0, 0], armR: [-1.2, 0, -0.4] },
    { spine: [0.15, -0.6, 0], armL: [-1.5, -0.9, 0], handL: [1.3, 0, 0], armR: [0.3, 0, -0.7] },
  ),
  smash: swing(
    { spine: [-0.5, 0, 0], armR: [-3.1, 0, 0], armL: [-3.1, 0, 0], foreR: [-0.9, 0, 0], foreL: [-0.9, 0, 0], y: 0.05 },
    { spine: [0.85, 0, 0], armR: [-0.7, 0.2, 0], armL: [-0.8, -0.2, 0], handR: [0.5, 0, 0], legL: [-1.2, 0, 0.2], shinL: [1.5, 0, 0], y: -0.38 },
  ),
  shoot: swing(
    { spine: [0, -0.15, 0], armR: [-1.6, 0.1, 0], handR: [1.55, 0, 0], armL: [-1.3, -0.35, 0], handL: [1.2, 0, 0] },
    { spine: [-0.06, -0.1, 0], armR: [-1.75, 0.1, 0], handR: [1.6, 0, 0], armL: [-1.3, -0.35, 0], handL: [1.2, 0, 0] },
  ),
  shootL: swing(
    { spine: [0, 0.15, 0], armL: [-1.6, -0.1, 0], handL: [1.55, 0, 0], armR: [-1.4, 0.2, 0], handR: [1.4, 0, 0] },
    { spine: [-0.06, 0.1, 0], armL: [-1.8, -0.1, 0], handL: [1.6, 0, 0], armR: [-1.4, 0.2, 0], handR: [1.4, 0, 0] },
  ),
  rifle: swing(
    { spine: [0, -0.55, 0], armR: [-1.45, 0.45, 0], handR: [1.45, 0, 0], armL: [-1.45, -0.45, 0], foreL: [-0.2, 0, 0], neck: [0, 0.5, 0] },
    { spine: [-0.18, -0.55, 0], armR: [-1.6, 0.45, 0], handR: [1.55, 0, 0], armL: [-1.5, -0.45, 0], neck: [0, 0.5, 0] },
  ),
  finisher: swing(
    { spine: [-0.5, -0.9, 0], armR: [-2.8, -1.0, 0], armL: [-1.6, 0.6, 0], y: 0.1 },
    { spine: [0.7, 0.8, 0], armR: [-0.7, 0.9, 0], handR: [1.0, 0, 0], armL: [0.7, 0, 0.9], y: -0.3 },
    Math.PI * 2,
  ),
};

function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const out: Pose = {};
  for (const n of JOINTS) {
    const x = a[n] ?? [0, 0, 0];
    const y = b[n] ?? [0, 0, 0];
    out[n] = [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t];
  }
  out.y = (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * t;
  out.tilt = (a.tilt ?? 0) + ((b.tilt ?? 0) - (a.tilt ?? 0)) * t;
  return out;
}

/** t in 0..1 of the whole attack; hit = normalized moment of impact. */
export function swingPose(name: string, t: number, hit: number): { pose: Pose; spin: number } {
  const s = SWINGS[name] ?? SWINGS.slashR;
  const start = hit * 0.6;
  const end = Math.min(0.9, hit + 0.2);
  let k = 0;
  if (t > start) k = Math.min(1, (t - start) / (end - start));
  const eased = 1 - Math.pow(1 - k, 3);
  return { pose: lerpPose(s.a, s.b, eased), spin: (s.spin ?? 0) * eased };
}

// ---------- enemy & boss models ----------
export interface EnemyModel {
  root: THREE.Group;
  humanoid?: Humanoid;
  parts: THREE.Object3D[];
  flashMeshes: THREE.Mesh[];
  animate: (t: number, dt: number, state: { speed: number; windup: number; strike: number; hurt: boolean }) => void;
}

function humanoidEnemy(st: HumanoidStyle, scale: number, weapon: "blade" | "heavy" | "twin" | "gun" | "none", energy: string): EnemyModel {
  const h = createHumanoid(st);
  h.root.scale.setScalar(scale);
  if (weapon !== "none") equipWeapon(h, weapon === "blade" ? "katana" : weapon === "heavy" ? "heavy" : weapon === "twin" ? "dual" : "rifle", weapon === "blade" ? 1 : 0, energy);
  let phase = Math.random() * 6;
  return {
    root: h.root,
    humanoid: h,
    parts: [],
    flashMeshes: h.flashMeshes,
    animate(t, dt, s) {
      let pose: Pose = idlePose(t);
      if (s.speed > 0.4) {
        phase += dt * (4 + s.speed * 1.1);
        pose = runPose(phase, Math.min(1, s.speed / 5), s.speed > 7);
      }
      if (s.windup > 0 || s.strike > 0) {
        const name = weapon === "heavy" ? "smash" : weapon === "gun" ? "rifle" : weapon === "twin" ? "cross" : "slashDown";
        const sw = SWINGS[name];
        pose = s.strike > 0 ? { ...pose, ...sw.b } : { ...pose, ...sw.a };
      }
      if (s.hurt) pose = STATIC_POSES.hurt;
      applyPose(h, pose, dt, s.strike > 0 ? 26 : 10);
    },
  };
}

export function createEnemyModel(type: string): EnemyModel {
  if (type === "drone") {
    const root = new THREE.Group();
    const core = new THREE.Group();
    core.position.y = 1.5;
    root.add(core);
    const flash: THREE.Mesh[] = [mesh(core, sphere(0.34), toon("#39415c"), 0, 0, 0, 0.08)];
    flash.push(mesh(core, box(0.95, 0.07, 0.2), toon("#8b93ad"), 0, 0.02, -0.05, 0.08));
    mesh(core, sphere(0.12), glow("#ff3355", 3), 0, 0, 0.28);
    const r1 = mesh(core, torus(0.2, 0.025), glow("#ff8a5c", 1.5), 0.52, 0.05, 0);
    const r2 = mesh(core, torus(0.2, 0.025), glow("#ff8a5c", 1.5), -0.52, 0.05, 0);
    r1.rotation.x = r2.rotation.x = Math.PI / 2;
    return {
      root,
      parts: [core],
      flashMeshes: flash,
      animate(t, dt, s) {
        core.position.y = 1.5 + Math.sin(t * 3) * 0.14;
        r1.rotation.z += dt * 20;
        r2.rotation.z -= dt * 20;
        core.rotation.x = s.windup > 0 ? -0.25 : s.speed * 0.04;
        core.rotation.z = s.hurt ? Math.sin(t * 40) * 0.3 : 0;
        core.scale.setScalar(1 + s.windup * 0.15);
      },
    };
  }
  const base = { skin: "#b8a8a0", hairColor: "#222222", eyeColor: "#ff3355", hair: 0, outfit: 0, armor: 2, accessory: 0, helmet: true };
  if (type === "soldier") return humanoidEnemy({ ...base, suit: "#2b3048", trim: "#77809c", energy: "#ff3b5c" }, 1.02, "blade", "#ff3b5c");
  if (type === "enforcer") return humanoidEnemy({ ...base, suit: "#3a2a20", trim: "#c08030", energy: "#ffb347", eyeColor: "#ffb347", bulk: 1.55 }, 1.45, "heavy", "#ffb347");
  if (type === "assassin") return humanoidEnemy({ ...base, suit: "#160d24", trim: "#3d2266", energy: "#c77dff", eyeColor: "#c77dff", bulk: 0.88, armor: 0, outfit: 2 }, 1, "twin", "#c77dff");
  if (type === "hunter") return humanoidEnemy({ ...base, suit: "#101820", trim: "#1f7a78", energy: "#4ff2c8", eyeColor: "#4ff2c8", outfit: 2 }, 1.1, "gun", "#4ff2c8");
  // mutant
  const m = humanoidEnemy({ ...base, helmet: false, suit: "#3c5a40", trim: "#6a7a4a", skin: "#9ab890", energy: "#8dff6a", eyeColor: "#ff2222", hair: 4, hairColor: "#506040", armor: 0, bulk: 1.25 }, 1.1, "none", "#8dff6a");
  const h = m.humanoid!;
  for (const s of ["foreL", "foreR"] as const) {
    h.joints[s].scale.set(1.5, 1.45, 1.5);
    for (let i = 0; i < 3; i++) mesh(h.joints[s], cone(0.025, 0.18), toon("#d8e0b0"), (i - 1) * 0.045, -0.4, 0.03).rotation.x = Math.PI;
  }
  mesh(h.joints.chest, sphere(0.13), glow("#8dff6a", 1.3), 0.14, 0.2, -0.13);
  mesh(h.joints.chest, sphere(0.08), glow("#c9ff6a", 1.3), -0.15, 0.05, -0.12);
  const inner = m.animate;
  m.animate = (t, dt, s) => {
    inner(t, dt, s);
    h.joints.spine.rotation.x += 0.45;
    h.joints.neck.rotation.x = -0.4 + Math.sin(t * 9) * 0.08;
  };
  return m;
}

export function createBossModel(id: string): EnemyModel {
  const flash: THREE.Mesh[] = [];
  if (id === "titan") {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    const hull = toon("#5a4634");
    const dark = toon("#262230");
    const hot = glow("#ff7a2a", 2.5);
    const legs: THREE.Group[] = [];
    const arms: THREE.Group[] = [];
    for (const s of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(s * 1.7, 4.2, 0);
      body.add(leg);
      flash.push(mesh(leg, box(1.2, 2.3, 1.4), hull, 0, -1, 0, 0.05));
      flash.push(mesh(leg, box(1, 2, 1.1), dark, 0, -2.9, 0, 0.05));
      mesh(leg, box(1.6, 0.5, 2.3), hull, 0, -3.95, 0.3, 0.05);
      legs.push(leg);
      const arm = new THREE.Group();
      arm.position.set(s * 3.3, 7.4, 0);
      body.add(arm);
      flash.push(mesh(arm, sphere(1.05), hull, 0, 0, 0, 0.05));
      flash.push(mesh(arm, box(0.9, 2.6, 0.9), dark, s * 0.2, -1.7, 0, 0.06));
      flash.push(mesh(arm, box(1.6, 2.2, 1.7), hull, s * 0.3, -3.8, 0, 0.05));
      mesh(arm, box(1.65, 0.18, 1.75), hot, s * 0.3, -3.4, 0);
      arms.push(arm);
    }
    flash.push(mesh(body, box(4.6, 3.2, 3), hull, 0, 6.6, 0, 0.04));
    flash.push(mesh(body, box(2.8, 1.2, 2.2), dark, 0, 4.6, 0, 0.05));
    flash.push(mesh(body, box(1.5, 1.1, 1.4), dark, 0, 8.8, 0.4, 0.07));
    mesh(body, box(1.2, 0.25, 0.1), glow("#ff2222", 3), 0, 8.9, 1.13);
    const core = mesh(body, sphere(0.75), glow("#ffd166", 2.5), 0, 6.5, 1.35);
    const plate = mesh(body, box(2.2, 2.2, 0.5), dark, 0, 6.5, 1.85, 0.05);
    for (const s of [-1, 1]) mesh(body, cyl(0.45, 0.55, 2.2), dark, s * 1.5, 9, -1.1, 0.08);
    let ph = 0;
    return {
      root,
      parts: [core, plate, legs[0], legs[1]],
      flashMeshes: flash,
      animate(t, dt, s) {
        ph += dt * s.speed * 1.2;
        legs[0].rotation.x = Math.sin(ph) * 0.35 * Math.min(1, s.speed);
        legs[1].rotation.x = -Math.sin(ph) * 0.35 * Math.min(1, s.speed);
        body.position.y = Math.abs(Math.sin(ph)) * 0.3;
        const k = 1 - Math.exp(-10 * dt);
        const target = s.strike > 0 ? -0.5 : s.windup > 0 ? -2.7 : Math.sin(t) * 0.08;
        for (const a of arms) a.rotation.x += (target - a.rotation.x) * k;
        core.scale.setScalar(1 + Math.sin(t * 6) * 0.08);
      },
    };
  }
  if (id === "mother") {
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.position.y = 3.2;
    root.add(body);
    const flesh = toon("#6a1f34");
    flash.push(mesh(body, sphere(1.9), flesh, 0, 0, -0.6, 0.04));
    flash.push(mesh(body, sphere(1.05), toon("#b9566a"), 0, 1.6, 0.8, 0.05));
    flash.push(mesh(body, sphere(0.65), toon("#e8c8c0"), 0, 3.0, 1.2, 0.07));
    for (const s of [-1, 1]) mesh(body, sphere(0.11), glow("#ff2244", 4), s * 0.22, 3.1, 1.78);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      mesh(body, sphere(0.25 + (i % 3) * 0.1), glow("#ff3864", 1.4), Math.sin(a) * 1.7, Math.cos(a * 2) * 0.8, Math.cos(a) * 1.7 - 0.6);
    }
    const legs: THREE.Group[] = [];
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      g.rotation.y = (i / 6) * Math.PI * 2 + 0.5;
      body.add(g);
      const upper = mesh(g, capsule(0.22, 2.2), flesh, 0, 0.1, 2.3, 0.07);
      upper.rotation.x = Math.PI / 2 - 0.45;
      const lower = mesh(g, cone(0.25, 3.4), toon("#2a0c16"), 0, -1.45, 3.75, 0.07);
      lower.rotation.x = Math.PI - 0.15;
      flash.push(upper);
      legs.push(g);
    }
    const hair = Array.from({ length: 9 }, (_, i) => {
      const s = mesh(body, cone(0.16, 2.2), toon("#20060c"), Math.sin(i) * 0.5, 2.6, 0.5 - (i % 3) * 0.3, 0.1);
      s.rotation.x = -2.2;
      s.rotation.z = (i - 4) * 0.2;
      return s;
    });
    return {
      root,
      parts: [body],
      flashMeshes: flash,
      animate(t, dt, s) {
        legs.forEach((l, i) => (l.rotation.x = Math.sin(t * (2 + s.speed) + i * 2.1) * 0.12));
        hair.forEach((h, i) => (h.rotation.z = (i - 4) * 0.2 + Math.sin(t * 2 + i) * 0.15));
        const k = 1 - Math.exp(-9 * dt);
        const ty = s.windup > 0 ? 4.2 : s.strike > 0 ? 2.2 : 3.2 + Math.sin(t * 1.7) * 0.2;
        body.position.y += (ty - body.position.y) * k;
        body.rotation.x += ((s.windup > 0 ? -0.35 : s.strike > 0 ? 0.3 : 0) - body.rotation.x) * k;
      },
    };
  }
  if (id === "seraph") {
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.position.y = 2.2;
    root.add(body);
    const white = toon("#e8ecf8");
    flash.push(mesh(body, cyl(0.55, 0.15, 2.2), white, 0, 0, 0, 0.06));
    flash.push(mesh(body, box(1.5, 0.45, 0.7), toon("#8895c0"), 0, 0.9, 0, 0.07));
    flash.push(mesh(body, sphere(0.42), white, 0, 1.6, 0, 0.08));
    mesh(body, box(0.55, 0.09, 0.1), glow("#4fc3ff", 4), 0, 1.62, 0.4);
    mesh(body, sphere(0.22), glow("#4fc3ff", 3), 0, 0.55, 0.5);
    const halo = mesh(body, torus(0.9, 0.05), glow("#ffd166", 3), 0, 2.15, -0.2);
    halo.rotation.x = Math.PI / 2 - 0.3;
    const wings: THREE.Group[] = [];
    for (const s of [-1, 1]) {
      const w = new THREE.Group();
      w.position.set(s * 0.6, 0.9, -0.4);
      body.add(w);
      for (let i = 0; i < 6; i++) {
        const f = mesh(w, box(3.4 - i * 0.3, 0.16, 0.06), i % 2 ? glow("#4fc3ff", 1.6) : white, s * (1.8 - i * 0.1), 0.9 - i * 0.42, -i * 0.04);
        f.rotation.z = s * (0.5 - i * 0.17);
        flash.push(f);
      }
      wings.push(w);
    }
    return {
      root,
      parts: [body, halo],
      flashMeshes: flash,
      animate(t, dt, s) {
        const flap = Math.sin(t * (s.windup > 0 ? 9 : 3)) * 0.35;
        wings[0].rotation.y = flap;
        wings[1].rotation.y = -flap;
        halo.rotation.z += dt * 2;
        body.rotation.x += ((s.strike > 0 ? 0.6 : s.windup > 0 ? -0.3 : 0) - body.rotation.x) * (1 - Math.exp(-8 * dt));
        body.position.y = 2.2 + Math.sin(t * 2) * 0.25;
      },
    };
  }
  if (id === "ren") {
    const m = humanoidEnemy({ suit: "#1a0a0e", trim: "#a81e2e", skin: "#f2c8b0", hairColor: "#c8102e", eyeColor: "#ffcc00", energy: "#ff2a3c", hair: 2, outfit: 2, armor: 1, accessory: 1 }, 1.18, "blade", "#ff2a3c");
    return m;
  }
  // AXIOM
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 5;
  root.add(body);
  const shell = toon("#2a2048");
  flash.push(mesh(body, sphere(1.5), shell, 0, 0, 0, 0.04));
  flash.push(mesh(body, sphere(0.9), toon("#f4e8ff"), 0, 0.1, 0.8, 0.05));
  for (const s of [-1, 1]) mesh(body, box(0.34, 0.09, 0.08), glow("#ff4fd8", 4), s * 0.33, 0.25, 1.67);
  const rings = [2.6, 3.3, 4.1].map((r, i) => mesh(body, torus(r, 0.09), glow(["#d6b3ff", "#4ff2ff", "#ff4fd8"][i], 2), 0, 0, 0));
  const hands = [-1, 1].map((s) => {
    const g = new THREE.Group();
    g.position.set(s * 4.4, -1.5, 1);
    body.add(g);
    flash.push(mesh(g, box(1.3, 1.5, 0.5), shell, 0, 0, 0, 0.06));
    for (let i = 0; i < 4; i++) mesh(g, box(0.22, 1.1, 0.3), toon("#f4e8ff"), (i - 1.5) * 0.33, -1.25, 0, 0.1);
    mesh(g, sphere(0.3), glow("#ff4fd8", 2.5), 0, 0, 0.3);
    return g;
  });
  for (let i = 0; i < 8; i++) mesh(body, cone(0.2, 2), glow("#d6b3ff", 1.2), Math.sin((i / 8) * 6.28) * 1.7, Math.cos((i / 8) * 6.28) * 1.7, -0.6).rotation.z = -(i / 8) * 6.28;
  return {
    root,
    parts: [body],
    flashMeshes: flash,
    animate(t, dt, s) {
      rings.forEach((r, i) => {
        r.rotation.x += dt * (0.3 + i * 0.25) * (1 + s.windup * 3);
        r.rotation.y += dt * (0.5 - i * 0.2);
      });
      const k = 1 - Math.exp(-9 * dt);
      hands.forEach((h, i) => {
        const side = i ? 1 : -1;
        const tx = side * (s.windup > 0 ? 5.4 : s.strike > 0 ? 2 : 4.4);
        const ty = s.windup > 0 ? 2.5 : s.strike > 0 ? -3.6 : -1.5 + Math.sin(t * 1.5 + i * 3) * 0.5;
        h.position.x += (tx - h.position.x) * k;
        h.position.y += (ty - h.position.y) * k;
      });
      body.position.y = 5 + Math.sin(t) * 0.4;
    },
  };
}
