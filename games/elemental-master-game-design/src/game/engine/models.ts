/* Procedural, articulated anime-styled models with pose-based animation. */
import * as THREE from "three";
import type { Rig } from "../data/creatures";
import type { WeaponType } from "../data/items";

const gradient = (() => {
  const t = new THREE.DataTexture(new Uint8Array([90, 160, 215, 255]), 4, 1, THREE.RedFormat);
  t.needsUpdate = true; t.magFilter = t.minFilter = THREE.NearestFilter; return t;
})();

const geoCache = new Map<string, THREE.BufferGeometry>();
const geo = (key: string, make: () => THREE.BufferGeometry) => { let g = geoCache.get(key); if (!g) { g = make(); geoCache.set(key, g); } return g; };
export const Box = (w: number, h: number, d: number) => geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
export const Ball = (r: number, s = 10) => geo(`s${r},${s}`, () => new THREE.SphereGeometry(r, s, Math.max(6, s - 2)));
export const Cone = (r: number, h: number, s = 7) => geo(`c${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s));
export const Cyl = (rt: number, rb: number, h: number, s = 8) => geo(`y${rt},${rb},${h},${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s));
export const Cap = (r: number, l: number) => geo(`p${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 3, 8));
export const Ico = (r: number, d = 0) => geo(`i${r},${d}`, () => new THREE.IcosahedronGeometry(r, d));
export const Torus = (r: number, t: number) => geo(`t${r},${t}`, () => new THREE.TorusGeometry(r, t, 6, 24));

export class Skin {
  mats: THREE.MeshToonMaterial[] = [];
  private map = new Map<string, THREE.MeshToonMaterial>();
  mat(color: number, glow = 0) {
    const k = color + ":" + glow;
    let m = this.map.get(k);
    if (!m) {
      m = new THREE.MeshToonMaterial({ color, gradientMap: gradient, emissive: color, emissiveIntensity: glow });
      m.userData.glow = glow; this.map.set(k, m); this.mats.push(m);
    }
    return m;
  }
  flash(amount: number, color = 0xffffff) {
    for (const m of this.mats) {
      if (amount > 0) { m.emissive.setHex(color); m.emissiveIntensity = Math.max(m.userData.glow, amount); }
      else { m.emissive.copy(m.color); m.emissiveIntensity = m.userData.glow; }
    }
  }
  opacity(o: number) { for (const m of this.mats) { m.transparent = o < 1; m.opacity = o; m.depthWrite = o > 0.5; } }
  dispose() { this.mats.forEach((m) => m.dispose()); }
}

export function part(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); mesh.scale.set(sx, sy, sz);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
export function pivot(parent: THREE.Object3D, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }

export type Action = "idle" | "windup" | "attack" | "cast" | "hurt" | "dead" | "swim" | "climb" | "air" | "dodge" | "victory" | "guard" | "sit" | "stunned";
export interface Anim { t: number; move: number; action: Action; k: number; pose?: string; step?: number }
export interface Model { group: THREE.Group; body: THREE.Group; skin: Skin; height: number; animate: (a: Anim, dt: number) => void; hand?: THREE.Group; offhand?: THREE.Group; dispose: () => void }

function finish(group: THREE.Group, body: THREE.Group, skin: Skin, height: number, anim: Model["animate"], hand?: THREE.Group, offhand?: THREE.Group): Model {
  return { group, body, skin, height, animate: anim, hand, offhand, dispose: () => { group.removeFromParent(); skin.dispose(); } };
}
const damp = (o: { x: number; y: number; z: number }, x: number, y: number, z: number, dt: number, s = 18) => {
  const k = 1 - Math.exp(-s * dt);
  o.x += (x - o.x) * k; o.y += (y - o.y) * k; o.z += (z - o.z) * k;
};
const ease = (k: number) => k * k * (3 - 2 * k);

export interface HumanoidOpts { cloth: number; trim: number; skin?: number; hair?: number; cape?: number; armored?: boolean; hood?: boolean; halo?: boolean; horns?: boolean; crown?: boolean; wings?: boolean; scale?: number; glowEyes?: number; hairStyle?: "spiky" | "long" | "none" }
export function humanoid(o: HumanoidOpts): Model {
  const s = new Skin();
  const group = new THREE.Group(), body = pivot(group);
  const skinM = s.mat(o.skin ?? 0xffd9bc), cloth = s.mat(o.cloth), trim = s.mat(o.trim), dark = s.mat(0x2b2430), hair = s.mat(o.hair ?? 0x3b2a55);
  const hips = pivot(body, 0, 1.0, 0);
  part(hips, Box(0.46, 0.22, 0.28), dark); part(hips, Box(0.5, 0.09, 0.32), trim, 0, 0.1, 0);
  const torso = pivot(hips, 0, 0.1, 0);
  part(torso, Cyl(0.3, 0.22, 0.62, 8), cloth, 0, 0.34, 0, 0, 0, 0, 1, 1, 0.7);
  part(torso, Box(0.1, 0.56, 0.03), trim, 0, 0.34, 0.2);
  part(torso, Cyl(0.24, 0.3, 0.2, 8), cloth, 0, -0.05, 0, 0, 0, 0, 1.05, 1, 0.8);
  if (o.armored) { part(torso, Box(0.62, 0.3, 0.42), trim, 0, 0.45, 0); part(torso, Ico(0.19), trim, -0.38, 0.6, 0); part(torso, Ico(0.19), trim, 0.38, 0.6, 0); }
  const head = pivot(torso, 0, 0.82, 0);
  part(head, Cyl(0.07, 0.08, 0.14), skinM, 0, -0.13, 0);
  part(head, Ball(0.23, 14), skinM, 0, 0.08, 0, 0, 0, 0, 1, 1.06, 0.98);
  const eye = o.glowEyes !== undefined ? s.mat(o.glowEyes, 1) : s.mat(0x2a6ad8, 0.4);
  for (const sx of [-1, 1]) { part(head, Box(0.07, 0.085, 0.02), eye, sx * 0.085, 0.08, 0.218); part(head, Box(0.028, 0.028, 0.012), s.mat(0xffffff, 0.8), sx * 0.085 + 0.015, 0.105, 0.232); part(head, Box(0.09, 0.02, 0.02), dark, sx * 0.085, 0.16, 0.215, 0, 0, sx * 0.1); }
  if ((o.hairStyle ?? "spiky") !== "none") {
    part(head, Ball(0.255, 12), hair, 0, 0.14, -0.035, 0, 0, 0, 1.04, 0.95, 1.02);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; part(head, Cone(0.085, 0.27, 5), hair, Math.sin(a) * 0.18, 0.27 - Math.abs(Math.cos(a)) * 0.03, Math.cos(a) * 0.14 - 0.06, Math.cos(a) * 0.9 - 0.3, 0, -Math.sin(a) * 1.1); }
    for (const x of [-0.11, 0, 0.11]) part(head, Cone(0.06, 0.2, 4), hair, x, 0.22, 0.19, Math.PI - 0.35, 0, x * 1.5);
    if (o.hairStyle === "long") part(head, Cone(0.22, 0.75, 8), hair, 0, -0.18, -0.17, Math.PI, 0, 0, 1.2, 1, 0.55);
  }
  if (o.hood) part(head, Cone(0.36, 0.55, 8), cloth, 0, 0.3, -0.06, -0.25);
  if (o.horns) for (const x of [-1, 1]) part(head, Cone(0.07, 0.5, 5), dark, x * 0.22, 0.37, 0, 0, 0, -x * 0.6);
  if (o.crown) for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; part(head, Cone(0.05, 0.3, 4), s.mat(0xffe070, 0.6), Math.sin(a) * 0.2, 0.42, Math.cos(a) * 0.2); }
  let halo: THREE.Mesh | null = null;
  if (o.halo) halo = part(head, Torus(0.42, 0.035), s.mat(0xffe070, 1), 0, 0.3, -0.28);
  const wings: THREE.Group[] = [];
  if (o.wings) for (const x of [-1, 1]) {
    const w = pivot(torso, x * 0.18, 0.5, -0.22); wings.push(w);
    for (let i = 0; i < 5; i++) part(w, Box(0.9 - i * 0.1, 0.11, 0.03), s.mat(0xffffff, 0.35), x * (0.5 - i * 0.05), 0.35 - i * 0.16, -i * 0.02, 0, 0, x * (0.55 - i * 0.22));
  }
  const limb = (parent: THREE.Object3D, x: number, y: number, up: number, low: number, r: number, m1: THREE.Material, m2: THREE.Material) => {
    const a = pivot(parent, x, y, 0);
    part(a, Cap(r, up - r), m1, 0, -up / 2, 0);
    const b = pivot(a, 0, -up, 0);
    part(b, Cap(r * 0.9, low - r), m2, 0, -low / 2, 0);
    return [a, b] as const;
  };
  const [armL, foreL] = limb(torso, -0.37, 0.58, 0.34, 0.32, 0.085, cloth, skinM);
  const [armR, foreR] = limb(torso, 0.37, 0.58, 0.34, 0.32, 0.085, cloth, skinM);
  part(foreL, Cyl(0.1, 0.09, 0.16), trim, 0, -0.2, 0); part(foreR, Cyl(0.1, 0.09, 0.16), trim, 0, -0.2, 0);
  const hand = pivot(foreR, 0, -0.34, 0); part(hand, Ball(0.085, 8), skinM);
  const off = pivot(foreL, 0, -0.34, 0); part(off, Ball(0.085, 8), skinM);
  const [legL, shinL] = limb(hips, -0.15, -0.05, 0.46, 0.46, 0.11, dark, dark);
  const [legR, shinR] = limb(hips, 0.15, -0.05, 0.46, 0.46, 0.11, dark, dark);
  part(shinL, Box(0.19, 0.22, 0.32), trim, 0, -0.42, 0.05); part(shinR, Box(0.19, 0.22, 0.32), trim, 0, -0.42, 0.05);
  let cape: THREE.Group | null = null;
  if (o.cape !== undefined) {
    cape = pivot(torso, 0, 0.62, -0.22);
    part(cape, geo("cape", () => { const g = new THREE.CylinderGeometry(0.26, 0.55, 1.15, 10, 3, true, Math.PI * 0.62, Math.PI * 0.76); g.translate(0, -0.575, 0.2); return g; }), (() => { const m = s.mat(o.cape!); m.side = THREE.DoubleSide; return m; })());
  }
  group.scale.setScalar(o.scale ?? 1);

  const animate = (a: Anim, dt: number) => {
    const t = a.t, m = Math.min(1.6, a.move), run = Math.sin(t * (6 + m * 5)), run2 = Math.cos(t * (6 + m * 5));
    let lL = 0, lR = 0, sL = 0, sR = 0, aLx = 0, aRx = 0, aLz = -0.12, aRz = 0.12, fL = -0.2, fR = -0.3, tx = 0, ty = 0, hy = 1.0 + Math.sin(t * 2) * 0.008, bx = 0, by = 0;
    if (m > 0.05) {
      const amp = 0.55 + m * 0.35;
      lL = run * amp * Math.min(1, m); lR = -lL; sL = Math.max(0, -run2) * 1.2 * m; sR = Math.max(0, run2) * 1.2 * m;
      aLx = -lL * 0.8; aRx = -lR * 0.55; fL = -0.5 * m; fR = -0.6 * m; tx = 0.12 * m; hy += Math.abs(run2) * 0.06 * m;
    } else { aLx = Math.sin(t * 2) * 0.04; aRx = -aLx; }
    const k = ease(Math.min(1, Math.max(0, a.k)));
    switch (a.action) {
      case "attack": case "windup": {
        const w = a.action === "windup" ? 0 : k;
        switch (a.pose) {
          case "slashR": ty = -1.1 + w * 2.2; aRx = -1.5; aRz = 1.2 - w * 1.9; fR = -0.2; break;
          case "slashL": ty = 1.0 - w * 2.0; aRx = -1.5; aRz = -0.8 + w * 2.0; fR = -0.2; break;
          case "over": aRx = -3.0 + w * 2.6; aLx = aRx; fR = -0.4; fL = -0.4; tx = -0.3 + w * 0.8; aRz = -0.2; aLz = 0.2; break;
          case "thrust": ty = -0.7 + w * 1.0; aRx = -0.6 - w * 1.0; fR = -1.6 + w * 1.6; tx = 0.25 * w; lL = -0.6 * w; lR = 0.5 * w; break;
          case "spin": by = w * Math.PI * 2; aRx = -1.5; aRz = 1.4; aLx = -1.2; aLz = -1.3; break;
          case "shoot": ty = -0.5; aRx = -1.55; aLx = -1.45; aRz = -0.1; aLz = 0.5; fR = -0.05 - w * 0.2; fL = -0.9 + w * 0.2; break;
          default: aRx = -1.3 - Math.sin(w * Math.PI) * 0.8; aLx = -0.6; fR = -0.3; ty = -0.3 + w * 0.5; break;
        }
        break;
      }
      case "cast": aLx = -1.7 - k * 0.3; aRx = -1.7 - k * 0.3; aLz = -0.3 + k * 0.5; aRz = 0.3 - k * 0.5; fL = -0.5; fR = -0.5; tx = -0.1 + k * 0.3; break;
      case "guard": aRx = -1.4; aRz = -0.6; fR = -1.3; aLx = -1.2; aLz = 0.5; fL = -1.4; hy -= 0.08; lL = -0.35; lR = 0.35; break;
      case "hurt": tx = -0.45; aLz = -0.9; aRz = 0.9; break;
      case "stunned": tx = 0.5; hy -= 0.2; aLx = 0.3; aRx = 0.3; break;
      case "air": lL = -0.9; sL = 1.4; lR = 0.2; sR = 0.6; aLz = -1.1; aRz = 1.1; break;
      case "dodge": bx = k * Math.PI * 2; lL = lR = -1.6; sL = sR = 2.2; aLx = aRx = -1.3; fL = fR = -1.5; hy = 0.7; break;
      case "swim": bx = 1.25; aLx = -Math.PI + Math.sin(t * 5) * 1.3; aRx = -Math.PI - Math.sin(t * 5) * 1.3; lL = Math.sin(t * 8) * 0.4; lR = -lL; hy = 0.7; break;
      case "climb": aLx = -2.7 + Math.sin(t * 7) * 0.5; aRx = -2.7 - Math.sin(t * 7) * 0.5; lL = -0.8 + Math.sin(t * 7) * 0.5; lR = -0.8 - Math.sin(t * 7) * 0.5; sL = sR = 1.2; break;
      case "victory": aRx = -3.0; aRz = 0.3; fR = -0.1; aLz = -0.5; hy += Math.abs(Math.sin(t * 4)) * 0.08; break;
      case "sit": hy = 0.75; lL = lR = -1.35; sL = sR = 1.4; aLx = aRx = -0.5; break;
      case "dead": bx = -Math.PI / 2 * Math.min(1, a.k * 1.6); hy = 1.0 - Math.min(1, a.k * 1.6) * 0.82; aLz = -1.2; aRz = 1.2; break;
    }
    hips.position.y = hy;
    damp(legL.rotation, lL, 0, 0, dt); damp(legR.rotation, lR, 0, 0, dt);
    damp(shinL.rotation, sL, 0, 0, dt); damp(shinR.rotation, sR, 0, 0, dt);
    damp(armL.rotation, aLx, 0, aLz, dt, 22); damp(armR.rotation, aRx, 0, aRz, dt, 22);
    damp(foreL.rotation, fL, 0, 0, dt); damp(foreR.rotation, fR, 0, 0, dt);
    damp(torso.rotation, tx, ty, 0, dt);
    if (a.action === "dodge" || a.action === "dead") body.rotation.x = bx; else body.rotation.x += (bx - body.rotation.x % (Math.PI * 2)) * Math.min(1, dt * 14);
    body.position.y = a.action === "dodge" ? Math.sin(k * Math.PI) * 0.2 : 0;
    if (a.action === "attack" && a.pose === "spin") body.rotation.y = by; else body.rotation.y = 0;
    if (cape) cape.rotation.x = 0.12 + m * 0.55 + Math.sin(t * 6) * 0.05 * (0.4 + m);
    if (halo) halo.rotation.z += dt;
    wings.forEach((w, i) => (w.rotation.y = (i ? -1 : 1) * (0.2 + Math.sin(t * 2.5) * 0.25)));
  };
  return finish(group, body, s, 1.9 * (o.scale ?? 1), animate, hand, off);
}

export function weaponMesh(type: WeaponType, color: number, glow = 0): { main: THREE.Group; off?: THREE.Group; skin: Skin; tip: number } {
  const s = new Skin(), main = new THREE.Group();
  const metal = s.mat(color, glow), grip = s.mat(0x3a2a20), gold = s.mat(0xd8b04a, 0.15);
  let off: THREE.Group | undefined, tip = 1.1;
  const blade = (g: THREE.Group, len: number, w: number) => {
    part(g, Cyl(0.035, 0.035, 0.24), grip); part(g, Box(w * 2.6, 0.06, 0.1), gold, 0, 0.13, 0);
    part(g, Box(w, len, 0.03), metal, 0, 0.14 + len / 2, 0); part(g, Cone(w * 0.707, w * 1.8, 4), metal, 0, 0.14 + len + w * 0.9, 0, 0, Math.PI / 4, 0, 1, 1, 0.3);
  };
  switch (type) {
    case "sword": blade(main, 0.95, 0.11); break;
    case "greatsword": blade(main, 1.7, 0.3); tip = 1.9; break;
    case "daggers": off = new THREE.Group(); blade(main, 0.42, 0.09); blade(off, 0.42, 0.09); tip = 0.6; break;
    case "spear": part(main, Cyl(0.035, 0.035, 2.4), grip, 0, 0.5, 0); part(main, Cone(0.11, 0.5, 4), metal, 0, 1.95, 0); part(main, Torus(0.07, 0.025), gold, 0, 1.68, 0, Math.PI / 2); tip = 2.2; break;
    case "staff": part(main, Cyl(0.04, 0.055, 1.9), grip, 0, 0.4, 0); part(main, Ico(0.17), metal, 0, 1.52, 0); part(main, Torus(0.25, 0.025), gold, 0, 1.52, 0); tip = 1.55; break;
    case "bow": part(main, geo("bow", () => new THREE.TorusGeometry(0.75, 0.035, 5, 20, Math.PI * 1.1)), metal, 0, 0, -0.55, 0, -Math.PI / 2, -Math.PI * 0.55); tip = 0.6; break;
    case "pistols": off = new THREE.Group(); for (const g of [main, off]) { part(g, Box(0.09, 0.12, 0.2), grip, 0, 0, -0.02, 0.3); part(g, Box(0.08, 0.5, 0.1), metal, 0, 0.24, 0.05); part(g, Cyl(0.03, 0.03, 0.14), gold, 0, 0.52, 0.05); } tip = 0.6; break;
  }
  main.rotation.x = Math.PI / 2;
  if (off) off.rotation.x = Math.PI / 2;
  return { main, off, skin: s, tip };
}

export interface CreatureLook { rig: Rig; size: number; color: number; accent: number; bossId?: string; corrupted?: boolean }
export function creatureModel(c: CreatureLook): Model {
  if (c.rig === "knight") {
    const b = c.bossId;
    return humanoid({
      cloth: c.color, trim: c.accent, skin: b === "seraph" ? 0xfff0e0 : c.color === 0x74483a ? 0xd9a077 : 0x54485e, hair: b === "seraph" ? 0xfff4c0 : 0x221a30,
      cape: b || c.size > 1.2 ? (b === "seraph" ? 0xffffff : 0x2a1030) : undefined, armored: c.size > 1.2, hood: !b && c.size <= 1, halo: b === "seraph" || b === "sealkeeper", wings: b === "seraph",
      horns: b === "executioner", crown: b === "sealkeeper", scale: c.size, glowEyes: c.accent, hairStyle: b === "seraph" || b === "sealkeeper" ? "long" : "spiky",
    });
  }
  const s = new Skin();
  const group = new THREE.Group(), body = pivot(group);
  const skin = s.mat(c.color), acc = s.mat(c.accent, 0.55), dark = s.mat(new THREE.Color(c.color).multiplyScalar(0.55).getHex()), eye = s.mat(c.accent, 1), bone = s.mat(0xe8e0cc);
  const legs: { hip: THREE.Group; knee?: THREE.Group; phase: number }[] = [];
  let head: THREE.Group | null = null, jaw: THREE.Group | null = null;
  const segs: THREE.Group[] = [], wings: THREE.Group[] = [], arms: THREE.Group[] = [], floaters: THREE.Object3D[] = [];
  let h = 1.6;
  const eyes = (p: THREE.Object3D, x: number, y: number, z: number, r: number) => { for (const sx of [-1, 1]) part(p, Ball(r, 6), eye, sx * x, y, z); };
  const leg = (x: number, y: number, z: number, len: number, r: number, phase: number) => {
    const hip = pivot(body, x, y, z); part(hip, Cap(r, len * 0.4), skin, 0, -len * 0.25, 0);
    const knee = pivot(hip, 0, -len * 0.5, 0); part(knee, Cap(r * 0.8, len * 0.4), dark, 0, -len * 0.24, 0); part(knee, Box(r * 2.2, r, r * 2.8), dark, 0, -len * 0.48, r * 0.5);
    legs.push({ hip, knee, phase });
  };
  switch (c.rig) {
    case "quad": case "deer": {
      const deer = c.rig === "deer";
      part(body, Cap(deer ? 0.28 : 0.36, 0.8), skin, 0, 0.92, -0.05, Math.PI / 2);
      part(body, Ball(deer ? 0.33 : 0.44, 9), skin, 0, 0.99, 0.32);
      head = pivot(body, 0, deer ? 1.4 : 1.12, deer ? 0.72 : 0.82);
      if (deer) part(body, Cap(0.14, 0.45), skin, 0, 1.22, 0.55, 0.6);
      part(head, Box(0.4, 0.36, 0.42), skin); part(head, Box(0.24, 0.18, 0.3), dark, 0, -0.04, 0.33);
      jaw = pivot(head, 0, -0.14, 0.14); part(jaw, Box(0.22, 0.07, 0.34), dark, 0, 0, 0.16);
      if (!deer) for (const x of [-0.07, 0.07]) part(jaw, Cone(0.025, 0.1, 4), bone, x, 0.06, 0.28);
      for (const x of [-1, 1]) { part(head, Cone(0.09, 0.28, 4), skin, x * 0.15, 0.28, -0.08, -0.2, 0, -x * 0.25); if (deer) { part(head, Cyl(0.025, 0.04, 0.6, 5), acc, x * 0.18, 0.5, -0.05, 0, 0, -x * 0.5); part(head, Cyl(0.018, 0.025, 0.3, 5), acc, x * 0.38, 0.66, -0.02, 0.3, 0, x * 0.4); } }
      eyes(head, 0.12, 0.07, 0.215, 0.045);
      const tail = pivot(body, 0, 1.05, -0.75); segs.push(tail); part(tail, Cone(deer ? 0.08 : 0.14, deer ? 0.25 : 0.75, 6), deer ? acc : skin, 0, 0, -0.3, -Math.PI / 2);
      if (!deer) for (let i = 0; i < 5; i++) part(body, Cone(0.09, 0.34, 4), c.corrupted || c.accent > 0 ? acc : dark, 0, 1.35 - i * 0.04, 0.42 - i * 0.24, -0.6);
      for (const [x, z, p] of [[-0.3, 0.42, 0], [0.3, 0.42, Math.PI], [-0.28, -0.45, Math.PI], [0.28, -0.45, 0]]) leg(x, 0.86, z, 0.86, deer ? 0.075 : 0.12, p);
      break;
    }
    case "spider": {
      part(body, Ball(0.62, 10), skin, 0, 0.75, -0.55, 0, 0, 0, 1, 0.85, 1.15); part(body, Ball(0.36, 9), dark, 0, 0.68, 0.18);
      head = pivot(body, 0, 0.66, 0.5); part(head, Ball(0.22, 8), skin);
      for (let i = 0; i < 6; i++) part(head, Ball(0.035, 5), eye, ((i % 3) - 1) * 0.09, 0.07 + (i > 2 ? 0.07 : 0), 0.2);
      for (const x of [-0.09, 0.09]) part(head, Cone(0.045, 0.26, 5), bone, x, -0.15, 0.18, Math.PI);
      for (let i = 0; i < 6; i++) part(body, Cone(0.07, 0.3, 4), acc, Math.sin(i * 2) * 0.25, 1.25, -0.55 + Math.cos(i * 2) * 0.3);
      for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
        const hip = pivot(body, side * 0.28, 0.72, 0.35 - i * 0.22);
        part(hip, Cyl(0.05, 0.07, 0.8, 5), dark, side * 0.33, 0.18, 0, 0, 0, -side * 1.05);
        part(hip, Cyl(0.02, 0.05, 1.05, 5), skin, side * 0.85, -0.14, 0, 0, 0, side * 0.3);
        legs.push({ hip, phase: i * 1.7 + (side > 0 ? Math.PI : 0) });
      }
      break;
    }
    case "brute": case "treant": {
      const tree = c.rig === "treant";
      h = 2.6;
      if (tree) { part(body, Cyl(0.42, 0.6, 1.5, 7), skin, 0, 1.7, 0); for (let i = 0; i < 7; i++) part(body, Ico(0.5 + (i % 3) * 0.12), s.mat(c.bossId ? 0x2f7a36 : 0x3f8a3a), Math.sin(i * 2.4) * 0.7, 2.75 + (i % 2) * 0.35, Math.cos(i * 2.4) * 0.5 - 0.2); }
      else { part(body, Ico(0.82), skin, 0, 1.85, 0, 0.3, 0.6, 0, 1.15, 1, 0.85); part(body, Ico(0.52), dark, 0, 1.15, 0); }
      const core = part(body, Ico(0.22, 1), s.mat(c.accent, 1), 0, 1.85, tree ? 0.45 : 0.66); floaters.push(core);
      head = pivot(body, 0, tree ? 2.5 : 2.62, 0.15);
      part(head, tree ? Cyl(0.26, 0.34, 0.5, 6) : Ico(0.36), tree ? skin : dark); eyes(head, 0.13, 0.04, tree ? 0.3 : 0.31, 0.065);
      for (const x of [-1, 1]) {
        part(head, Cone(0.11, 0.6, 5), tree ? skin : acc, x * 0.3, 0.34, -0.05, 0, 0, -x * 0.65);
        const arm = pivot(body, x * 0.95, 2.15, 0); arms.push(arm);
        part(arm, tree ? Cyl(0.16, 0.24, 0.85, 6) : Ico(0.36), skin, x * 0.08, tree ? -0.35 : -0.1, 0, 0, 0, x * 0.2);
        part(arm, Cyl(0.24, 0.17, 0.8, 6), dark, x * 0.2, -0.8, 0); part(arm, Ico(0.36), skin, x * 0.22, -1.3, 0.05);
        if (tree) for (let i = 0; i < 3; i++) part(arm, Cone(0.07, 0.45, 4), skin, x * 0.22 + (i - 1) * 0.18, -1.68, 0.12, Math.PI);
        else part(arm, Cone(0.13, 0.5, 5), acc, x * 0.22, 0.26, 0, 0, 0, -x * 0.5);
      }
      for (const [x, p] of [[-0.4, 0], [0.4, Math.PI]]) leg(x, 1.15, 0, 1.15, 0.22, p);
      if (c.bossId === "glacial") { for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; part(head, Cone(0.09, 0.62, 4), s.mat(0xe8ffff, 0.5), Math.sin(a) * 0.36, 0.52, Math.cos(a) * 0.36); } for (let i = 0; i < 6; i++) part(body, Cone(0.18, 0.9, 4), s.mat(0xbfeaff, 0.3), (i - 2.5) * 0.27, 2.35, -0.55, -0.7); }
      break;
    }
    case "serpent": case "fish": {
      const fish = c.rig === "fish";
      const n = fish ? 4 : 11;
      for (let i = 0; i < n; i++) {
        const seg = pivot(body, 0, 0.8, 0.5 - i * 0.42); segs.push(seg);
        const r = 0.42 * (1 - (i / n) * 0.7);
        part(seg, Ball(r, 9), i % 2 ? dark : skin, 0, 0, 0, 0, 0, 0, 1, 1, 1.35);
        part(seg, Cone(r * 0.35, r * 1.5, 4), acc, 0, r * 1.2, 0, -0.5);
      }
      head = pivot(body, 0, 1.0, 0.98);
      part(head, Cone(0.38, 0.95, 7), skin, 0, 0.06, 0.25, Math.PI / 2, 0, 0, 1, 1, 0.75);
      jaw = pivot(head, 0, -0.13, 0); part(jaw, Cone(0.25, 0.7, 6), dark, 0, -0.05, 0.32, Math.PI / 2, 0, 0, 1, 1, 0.4);
      for (let i = 0; i < 4; i++) part(head, Cone(0.03, 0.14, 4), bone, i % 2 ? 0.12 : -0.12, -0.08, 0.35 + Math.floor(i / 2) * 0.2, Math.PI);
      eyes(head, 0.2, 0.2, 0.28, 0.07);
      for (const x of [-1, 1]) { const f = pivot(head, x * 0.3, 0.05, -0.15); wings.push(f); part(f, Cone(0.24, 0.8, 3), acc, x * 0.3, 0, -0.15, 0, 0, -x * 1.7, 1, 1, 0.12); }
      if (c.bossId) for (let i = 0; i < 7; i++) part(head, Cone(0.07, 0.75 - Math.abs(i - 3) * 0.12, 4), s.mat(c.accent, 0.9), (i - 3) * 0.1, 0.5, -0.2, -0.45, 0, -(i - 3) * 0.2);
      break;
    }
    case "crab": {
      part(body, Ball(0.75, 10), skin, 0, 0.78, 0, 0, 0, 0, 1.3, 0.55, 1);
      for (let i = 0; i < 5; i++) part(body, Ico(0.18), dark, Math.sin(i * 1.3) * 0.55, 1.13, Math.cos(i * 1.3) * 0.35);
      head = pivot(body, 0, 0.85, 0.65); for (const x of [-0.18, 0.18]) { part(head, Cyl(0.03, 0.03, 0.3), dark, x, 0.2, 0); part(head, Ball(0.08, 6), eye, x, 0.37, 0); }
      for (const x of [-1, 1]) {
        const arm = pivot(body, x * 0.85, 0.8, 0.4); arms.push(arm);
        part(arm, Cap(0.11, 0.4), dark, x * 0.15, 0, 0.22, 1.2, 0, -x * 0.5); part(arm, Ball(0.3, 8), skin, x * 0.3, 0, 0.55, 0, 0, 0, 0.8, 0.6, 1.2);
        part(arm, Cone(0.11, 0.45, 5), acc, x * 0.36, 0.08, 0.95, Math.PI / 2); part(arm, Cone(0.08, 0.35, 5), acc, x * 0.2, -0.08, 0.9, Math.PI / 2);
        for (let i = 0; i < 3; i++) { const hip = pivot(body, x * 0.8, 0.68, 0.15 - i * 0.3); part(hip, Cyl(0.04, 0.08, 0.9, 5), skin, x * 0.3, -0.24, 0, 0, 0, x * 0.85); legs.push({ hip, phase: i * 2 + (x > 0 ? 1.5 : 0) }); }
      }
      break;
    }
    case "wyvern": {
      h = 2.2;
      part(body, Cap(0.45, 0.9), skin, 0, 1.3, -0.1, Math.PI / 2 - 0.2); part(body, Cap(0.3, 0.7), acc, 0, 1.14, 0, Math.PI / 2 - 0.2);
      for (let i = 0; i < 3; i++) part(body, Ball(0.22 - i * 0.02, 8), skin, 0, 1.55 + i * 0.22, 0.6 + i * 0.2);
      head = pivot(body, 0, 2.15, 1.2);
      part(head, Box(0.4, 0.3, 0.45), skin); part(head, Box(0.28, 0.16, 0.45), dark, 0, 0, 0.4);
      jaw = pivot(head, 0, -0.14, 0.1); part(jaw, Box(0.24, 0.08, 0.55), skin, 0, 0, 0.25);
      for (const x of [-1, 1]) { part(head, Cone(0.07, 0.6, 5), bone, x * 0.16, 0.25, -0.3, -1.1, 0, -x * 0.25); part(head, Cone(0.04, 0.16, 4), bone, x * 0.09, -0.12, 0.55, Math.PI); }
      eyes(head, 0.19, 0.07, 0.2, 0.055);
      for (let i = 0; i < 7; i++) { const seg = pivot(body, 0, 1.2 - i * 0.07, -0.8 - i * 0.32); segs.push(seg); part(seg, Ball(0.26 - i * 0.028, 7), skin, 0, 0, 0, 0, 0, 0, 1, 1, 1.5); part(seg, Cone(0.06, 0.24, 4), acc, 0, 0.26 - i * 0.02, 0); }
      part(segs[6], Cone(0.2, 0.55, 3), acc, 0, 0, -0.3, -Math.PI / 2, 0, 0, 1, 1, 0.3);
      for (const x of [-1, 1]) {
        const w = pivot(body, x * 0.35, 1.65, 0.1); wings.push(w);
        part(w, Cyl(0.05, 0.09, 1.5, 5), dark, x * 0.7, 0.2, 0, 0, 0, -x * 1.28);
        part(w, Cyl(0.02, 0.05, 1.5, 5), dark, x * 1.95, 0.15, -0.25, 0.3, 0, x * 1.3);
        const mem = geo(`wing${x}`, () => { const g = new THREE.BufferGeometry(); const v = [0, 0, 0, x * 1.4, 0.42, 0, x * 0.9, -0.1, -1.2, 0, 0, 0, x * 0.9, -0.1, -1.2, 0, -0.1, -0.7, x * 1.4, 0.42, 0, x * 2.75, 0, -0.5, x * 1.9, -0.05, -0.9, x * 1.4, 0.42, 0, x * 1.9, -0.05, -0.9, x * 0.9, -0.1, -1.2]; g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g; });
        const mm = s.mat(c.accent, 0.12); mm.side = THREE.DoubleSide; part(w, mem, mm);
      }
      for (const [x, p] of [[-0.35, 0], [0.35, Math.PI]]) leg(x, 1.05, -0.2, 1.05, 0.15, p);
      break;
    }
    case "wisp": {
      h = 2;
      const core = part(body, Ico(0.34, 2), s.mat(c.color, 0.9), 0, 1.4, 0); floaters.push(core);
      part(body, Cone(0.32, 0.9, 8), s.mat(c.accent, 0.6), 0, 0.8, -0.05, Math.PI);
      eyes(body, 0.11, 1.45, 0.31, 0.05);
      for (let i = 0; i < 6; i++) floaters.push(part(body, Ico(0.1), acc, 0, 1.4, 0));
      break;
    }
    case "horror": {
      h = 3;
      part(body, Ico(0.85, 1), skin, 0, 1.75, 0, 0, 0, 0, 1, 1.15, 0.95);
      const eyeBall = part(body, Ball(0.33, 12), s.mat(0xfff0f8, 0.7), 0, 1.95, 0.66); floaters.push(part(body, Ball(0.15, 8), eye, 0, 1.95, 0.95)); void eyeBall;
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; part(body, Cone(0.14, 0.9, 5), i % 2 ? acc : dark, Math.sin(a) * 0.72, 2.45 + Math.cos(a * 2) * 0.1, Math.cos(a) * 0.6, Math.cos(a) * 0.7, 0, -Math.sin(a) * 0.7); }
      head = pivot(body, 0, 1.35, 0.75); jaw = pivot(head, 0, -0.1, 0);
      for (let i = 0; i < 6; i++) { part(head, Cone(0.05, 0.24, 4), bone, (i - 2.5) * 0.14, 0, 0.08, Math.PI); part(jaw, Cone(0.05, 0.22, 4), bone, (i - 2.5) * 0.14, -0.14, 0.08); }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2; let parent: THREE.Object3D = body;
        for (let j = 0; j < 4; j++) { const seg = pivot(parent, j ? 0 : Math.sin(a) * 0.55, j ? -0.42 : 1.15, j ? 0 : Math.cos(a) * 0.55); part(seg, Cyl(0.14 - j * 0.03, 0.11 - j * 0.028, 0.48, 5), j % 2 ? dark : skin, 0, -0.21, 0); seg.userData = { a, j }; floaters.push(seg); parent = seg; }
      }
      break;
    }
  }
  const scale = c.size * (c.rig === "brute" || c.rig === "treant" || c.rig === "horror" ? 0.72 : 1);
  group.scale.setScalar(scale);
  const animate = (a: Anim, dt: number) => {
    const t = a.t, m = a.move, k = ease(Math.min(1, Math.max(0, a.k)));
    const windup = a.action === "windup" ? k : 0, attack = a.action === "attack" ? Math.sin(k * Math.PI) : 0;
    for (const l of legs) {
      const sw = Math.sin(t * (5 + m * 5) + l.phase) * Math.min(1, m);
      if (c.rig === "spider" || c.rig === "crab") { l.hip.rotation.y = sw * 0.35; l.hip.rotation.z = Math.max(0, Math.cos(t * 10 + l.phase)) * 0.25 * Math.min(1, m); }
      else { l.hip.rotation.x = sw * 0.6; if (l.knee) l.knee.rotation.x = Math.max(0, Math.cos(t * (5 + m * 5) + l.phase)) * 0.8 * Math.min(1, m); }
    }
    let bx = 0, by = Math.sin(t * 2) * 0.03, bz = 0;
    if (a.action === "windup") { bx = -0.22 * windup; bz = -0.3 * windup; }
    if (a.action === "attack") { bx = 0.3 * attack; bz = 0.55 * attack; }
    if (a.action === "hurt") bx = -0.18;
    if (a.action === "stunned") { bx = 0.28; by = -0.2; }
    if (a.action === "sit") by = c.rig === "quad" || c.rig === "deer" ? -0.45 : -0.2;
    if (a.action === "dead") { const d = Math.min(1, a.k * 1.4); body.rotation.z = d * 1.45; by = d * 0.25; }
    body.rotation.x += (bx - body.rotation.x) * Math.min(1, dt * 12);
    body.position.z += (bz - body.position.z) * Math.min(1, dt * 14);
    body.position.y = by;
    if (head) { head.rotation.x = a.action === "sit" ? 0.5 : a.pose === "feed" ? 0.9 : -windup * 0.45 + attack * 0.35 + Math.sin(t * 1.3) * 0.05; if (a.pose === "feed") head.rotation.x += Math.sin(t * 8) * 0.1; }
    if (jaw) jaw.rotation.x = windup * 0.6 + attack * 0.4;
    arms.forEach((arm, i) => {
      const slam = a.pose === "over" || i === 1;
      arm.rotation.x = Math.sin(t * (4 + m * 3) + i * Math.PI) * 0.4 * Math.min(1, m) + (a.action === "windup" && slam ? -2.4 * windup : 0) + (a.action === "attack" && slam ? -2.4 + k * 2.9 : 0);
      if (c.rig === "crab") arm.rotation.y = (i ? -1 : 1) * (windup * 0.6 - attack * 0.4);
    });
    segs.forEach((g, i) => { g.position.x = Math.sin(t * 3 - i * 0.6) * (c.rig === "wyvern" ? 0.07 : 0.1) * (1 + i * 0.15); if (c.rig === "serpent") g.position.y = 0.8 + Math.max(0, Math.sin(i * 0.45)) * 0.1 + Math.sin(t * 2 - i * 0.5) * 0.08; });
    wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * (Math.sin(t * (a.pose === "fly" ? 7 : 2)) * (a.pose === "fly" ? 0.7 : c.rig === "wyvern" ? 0.12 : 0.3) + (a.pose === "fly" ? 0.1 : c.rig === "wyvern" ? 0.35 : 0) + windup * 0.4)));
    floaters.forEach((f, i) => {
      if (c.rig === "wisp" && i) { const an = t * 2 + i; f.position.set(Math.cos(an) * (0.6 + windup * 0.4), 1.4 + Math.sin(an * 1.7) * 0.25, Math.sin(an) * 0.6); }
      else if (f.userData.j !== undefined) { const { a: an, j } = f.userData; const sw = Math.sin(t * 2.4 + an * 3 - j) * 0.25 + (j ? 0.12 : 0.55) - windup * 0.5 + attack * 0.6; f.rotation.x = -Math.cos(an) * sw; f.rotation.z = Math.sin(an) * sw; }
      else f.scale.setScalar(1 + Math.sin(t * 4) * 0.08 + windup * 0.4);
    });
  };
  return finish(group, body, s, h * scale, animate);
}

export function npcModel(color: number, seed: number) {
  const hairs = [0x3b2a20, 0xd8b060, 0x8a3020, 0xe8e8f0, 0x222233, 0x6a4a2a];
  return humanoid({ cloth: color, trim: 0xd8c8a0, hair: hairs[seed % hairs.length], cape: seed % 3 === 0 ? color : undefined, hairStyle: seed % 2 ? "long" : "spiky" });
}
