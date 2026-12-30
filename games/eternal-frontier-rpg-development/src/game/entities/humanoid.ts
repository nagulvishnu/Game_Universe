import * as THREE from "three";
import type { WeaponType } from "../data/items";
import { addOutlines, bake, ball, box, cone, cyl, flat, mesh, sphere, toon } from "../render/geo";

export interface Look {
  skin?: number;
  hair?: number;
  hairStyle?: number;
  tunic?: number;
  trim?: number;
  pants?: number;
  boots?: number;
  cape?: number;
  armor?: number;
  eyes?: string;
  helmet?: number;
}

type V3 = [number, number, number];
export interface Pose {
  hips?: V3; torso?: V3; head?: V3; armL?: V3; armR?: V3; foreL?: V3; foreR?: V3; legL?: V3; legR?: V3; shinL?: V3; shinR?: V3; hand?: V3;
  y?: number;
}
type JointName = Exclude<keyof Pose, "y">;
const JOINTS: JointName[] = ["hips", "torso", "head", "armL", "armR", "foreL", "foreR", "legL", "legR", "shinL", "shinR", "hand"];

const bakedMaterial = toon({ vertexColors: true });
const faceCache = new Map<string, THREE.Texture>();
function faceTexture(eyes: string): THREE.Texture | null {
  if (typeof document === "undefined") return null;
  let tex = faceCache.get(eyes);
  if (tex) return tex;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  for (const x of [38, 90]) {
    g.fillStyle = "#fff";
    g.beginPath(); g.ellipse(x, 62, 14, 17, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = eyes;
    g.beginPath(); g.ellipse(x, 65, 10, 14, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#1b1020";
    g.beginPath(); g.ellipse(x, 67, 5, 8, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#fff";
    g.beginPath(); g.arc(x + 4, 59, 4.5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#2a1a22"; g.lineWidth = 5; g.lineCap = "round";
    g.beginPath(); g.moveTo(x - 15, 50); g.quadraticCurveTo(x, 40, x + 15, 50); g.stroke();
  }
  g.strokeStyle = "#8a4a48"; g.lineWidth = 3;
  g.beginPath(); g.moveTo(56, 100); g.quadraticCurveTo(64, 105, 72, 100); g.stroke();
  g.fillStyle = "rgba(255,120,120,0.35)";
  for (const x of [22, 106]) { g.beginPath(); g.ellipse(x, 86, 10, 5, 0, 0, Math.PI * 2); g.fill(); }
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  faceCache.set(eyes, tex);
  return tex;
}

export function weaponModel(type: WeaponType, color: number, energy = false): THREE.Group {
  const g = new THREE.Group();
  const grip = flat(0x4a3024), gold = flat(0xe8bd55), blade = flat(color, energy ? 0.9 : 0.18);
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, z: number, y = 0) => mesh(geo, m, [0, y, z], g);
  const zcyl = (r: number, len: number, seg = 6) => cyl(r, r, len, seg).rotateX(Math.PI / 2);
  if (type === "sword" || type === "greatsword" || type === "dagger") {
    const len = type === "sword" ? 0.95 : type === "greatsword" ? 1.5 : 0.45;
    const w = type === "greatsword" ? 0.2 : type === "dagger" ? 0.07 : 0.11;
    add(zcyl(0.028, 0.26), grip, 0);
    add(box(w * 2.6, 0.06, 0.06), gold, 0.15);
    add(box(w, 0.025, len), blade, 0.18 + len / 2);
    add(cone(w / 1.4, w * 1.8, 4).rotateX(Math.PI / 2).scale(1, 0.25, 1), blade, 0.18 + len + w * 0.9);
    add(ball(0.045, 0), gold, -0.15);
  } else if (type === "spear") {
    add(zcyl(0.028, 2), grip, 0.35);
    add(cone(0.09, 0.45, 4).rotateX(Math.PI / 2), blade, 1.55);
    add(ball(0.07, 0), flat(0xd4483c), 1.3);
  } else if (type === "bow") {
    add(new THREE.TorusGeometry(0.6, 0.028, 5, 20, Math.PI * 0.8).rotateZ(Math.PI * 0.6).rotateY(Math.PI / 2), flat(0x8a5c34), 0.22);
    add(box(0.008, 1.14, 0.008), flat(0xf4efe0), 0.04);
    add(ball(0.05, 0), blade, -0.38);
  } else if (type === "katana") {
    const len = 1.1, w = 0.09;
    add(zcyl(0.028, 0.3), grip, 0);
    add(box(0.12, 0.05, 0.05), gold, 0.15);
    add(box(w, 0.02, len), blade, 0.18 + len / 2);
    add(cone(w / 1.6, w * 2, 3).rotateX(Math.PI / 2).scale(1, 0.2, 1), blade, 0.18 + len + w * 0.8);
  } else if (type === "hammer") {
    add(zcyl(0.04, 1.0), grip, 0.4);
    add(box(0.22, 0.2, 0.4), blade, 1.0);
    add(box(0.12, 0.12, 0.18), gold, 1.0);
  } else if (type === "pistol") {
    add(box(0.12, 0.16, 0.22), blade, 0.1);
    add(box(0.1, 0.22, 0.1), grip, 0.02, -0.14);
    add(box(0.06, 0.05, 0.22), gold, 0.3);
  } else if (type === "rifle") {
    add(box(0.12, 0.16, 0.9), blade, 0.45);
    add(box(0.08, 0.08, 0.4), grip, 0.95, 0.02);
    add(box(0.12, 0.2, 0.3), grip, -0.12, -0.02);
    add(box(0.04, 0.04, 0.5), gold, 1.2);
  } else if (type === "sniper") {
    add(box(0.08, 0.12, 1.5), blade, 0.75);
    add(box(0.12, 0.2, 0.4), grip, -0.3, -0.02);
    add(box(0.1, 0.22, 0.12), grip, 0.15, -0.14);
    add(zcyl(0.06, 0.45, 8), flat(0x1c2630), 0.55, 0.14);
    add(zcyl(0.075, 0.05, 8), gold, 0.33, 0.14);
  } else {
    add(zcyl(0.03, 1.45), grip, 0.25);
    add(new THREE.TorusGeometry(0.14, 0.025, 5, 14).rotateY(Math.PI / 2), gold, 1.02);
    add(new THREE.OctahedronGeometry(0.11), toon({ color, emissive: color, emissiveIntensity: 0.9 }), 1.02);
  }
  return g;
}

export class Humanoid {
  root = new THREE.Group();
  joints = {} as Record<JointName, THREE.Group>;
  private body = new THREE.Group();
  private cape: THREE.Mesh | null = null;
  private weapon: THREE.Group | null = null;
  private tip = 1;

  constructor(look: Look = {}, outline = true) {
    const skin = flat(look.skin ?? 0xffdcc2), hair = flat(look.hair ?? 0x3b2a55), tunic = flat(look.tunic ?? 0x2f6fd0);
    const trim = flat(look.trim ?? 0xf2c14e), pants = flat(look.pants ?? 0x37324a), boots = flat(look.boots ?? 0x6b432c);
    const armor = look.armor !== undefined ? flat(look.armor) : null;
    const j = (name: JointName, parent: THREE.Object3D, pos: V3) => {
      const g = new THREE.Group();
      g.position.set(...pos);
      parent.add(g);
      this.joints[name] = g;
      return g;
    };
    this.root.add(this.body);
    const hips = j("hips", this.body, [0, 0.94, 0]);
    mesh(box(0.34, 0.18, 0.22), pants, [0, 0, 0], hips);
    mesh(box(0.38, 0.07, 0.25), trim, [0, 0.08, 0], hips);
    const torso = j("torso", hips, [0, 0.1, 0]);
    mesh(cyl(0.22, 0.16, 0.5, 8).scale(1, 1, 0.68), tunic, [0, 0.26, 0], torso);
    mesh(cyl(0.165, 0.24, 0.2, 8).scale(1, 1, 0.75), tunic, [0, -0.02, 0], torso);
    mesh(box(0.07, 0.42, 0.02), trim, [0, 0.24, 0.135], torso);
    if (armor) {
      mesh(cyl(0.235, 0.19, 0.32, 8).scale(1, 1, 0.74), armor, [0, 0.33, 0], torso);
      for (const s of [-1, 1]) mesh(sphere(0.11, 8, 6).scale(1.1, 0.75, 1), armor, [s * 0.25, 0.47, 0], torso);
    }
    mesh(cyl(0.055, 0.065, 0.1), skin, [0, 0.54, 0], torso);
    const head = j("head", torso, [0, 0.58, 0]);
    mesh(sphere(0.19, 18, 14).scale(1, 1.05, 0.96), skin, [0, 0.16, 0], head);
    const tex = faceTexture(look.eyes ?? "#2b7fd8");
    if (tex) {
      const face = new THREE.Mesh(
        new THREE.SphereGeometry(0.193, 14, 12, Math.PI * 0.22, Math.PI * 0.56, Math.PI * 0.26, Math.PI * 0.55),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: 0xf2ece8 }),
      );
      face.scale.set(1, 1.05, 0.975);
      face.position.set(0, 0.16, 0);
      face.userData.noOutline = true;
      face.userData.ownMaterial = true;
      head.add(face);
    }
    // layered anime hair
    mesh(new THREE.SphereGeometry(0.208, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), hair, [0, 0.175, -0.008], head).rotation.x = -0.18;
    mesh(new THREE.SphereGeometry(0.205, 12, 8, Math.PI, Math.PI, 0, Math.PI * 0.72), hair, [0, 0.165, -0.012], head);
    const lock = (pos: V3, rot: V3, r: number, len: number) => mesh(cone(r, len, 5), hair, pos, head).rotation.set(...rot);
    for (let i = -2; i <= 2; i++) lock([i * 0.066, 0.29, 0.162 - Math.abs(i) * 0.018], [Math.PI - 0.32, 0, i * 0.22], 0.047, 0.15);
    for (const s of [-1, 1]) lock([s * 0.175, 0.13, 0.06], [Math.PI, 0, s * 0.12], 0.05, 0.27);
    const style = look.hairStyle ?? 0;
    if (style === 0) for (let i = 0; i < 7; i++) lock([Math.sin(i * 1.7) * 0.11, 0.33, -0.05 - (i % 3) * 0.05], [-0.9 - (i % 3) * 0.3, 0, Math.sin(i * 1.7) * -0.6], 0.07, 0.22);
    if (style === 1) lock([0, 0.07, -0.23], [Math.PI + 0.35, 0, 0], 0.11, 0.62);
    if (style === 2) mesh(sphere(0.1, 10, 8), hair, [0, 0.33, -0.15], head);
    if (look.helmet !== undefined) {
      const m = flat(look.helmet);
      mesh(new THREE.SphereGeometry(0.228, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.4), m, [0, 0.185, -0.01], head).rotation.x = -0.22;
      mesh(box(0.04, 0.12, 0.3), trim, [0, 0.4, -0.03], head);
    }
    for (const [s, A, F] of [[1, "armL", "foreL"], [-1, "armR", "foreR"]] as const) {
      const arm = j(A, torso, [s * 0.26, 0.44, 0]);
      mesh(cyl(0.065, 0.055, 0.3), tunic, [0, -0.14, 0], arm);
      const fore = j(F, arm, [0, -0.29, 0]);
      mesh(cyl(0.052, 0.045, 0.27), skin, [0, -0.13, 0], fore);
      mesh(cyl(0.062, 0.058, 0.13), armor ?? boots, [0, -0.18, 0], fore);
      mesh(ball(0.055, 1), skin, [0, -0.3, 0], fore);
      if (s === -1) j("hand", fore, [0, -0.3, 0.02]);
    }
    for (const [s, L, S] of [[1, "legL", "shinL"], [-1, "legR", "shinR"]] as const) {
      const leg = j(L, hips, [s * 0.1, -0.05, 0]);
      mesh(cyl(0.095, 0.07, 0.43), pants, [0, -0.21, 0], leg);
      const shin = j(S, leg, [0, -0.43, 0]);
      mesh(cyl(0.072, 0.052, 0.38), pants, [0, -0.19, 0], shin);
      mesh(cyl(0.085, 0.072, 0.26), boots, [0, -0.3, 0], shin);
      mesh(box(0.13, 0.09, 0.24), boots, [0, -0.43, 0.04], shin);
    }
    if (look.cape !== undefined) {
      const g = new THREE.PlaneGeometry(0.46, 0.82, 4, 6);
      g.translate(0, -0.41, 0);
      // gathered at the shoulders, flaring and curving toward the hem
      const cp = g.attributes.position;
      for (let i = 0; i < cp.count; i++) {
        const down = -cp.getY(i) / 0.82;
        const x = cp.getX(i) * (0.62 + down * 0.55);
        cp.setX(i, x);
        cp.setY(i, cp.getY(i) + Math.abs(x) * 0.22 * down);
      }
      g.computeVertexNormals();
      this.cape = mesh(g, toon({ color: look.cape, side: THREE.DoubleSide }), [0, 0.48, -0.17], torso);
      this.cape.userData.noOutline = true;
      this.cape.userData.ownMaterial = true;
    }
    bake(this.body, bakedMaterial);
    if (outline) addOutlines(this.body);
  }

  setWeapon(type: WeaponType | null, color = 0xdfe7f5, energy = false) {
    if (this.weapon) this.joints.hand.remove(this.weapon);
    this.weapon = null;
    if (!type) return;
    this.weapon = weaponModel(type, color, energy);
    this.tip = { sword: 1.2, greatsword: 1.75, dagger: 0.7, spear: 1.75, bow: 0.4, staff: 1.1, katana: 1.2, hammer: 1.1, pistol: 0.35, rifle: 1.2, sniper: 1.5 }[type];
    this.joints.hand.add(this.weapon);
  }

  weaponPoints(base: THREE.Vector3, tip: THREE.Vector3) {
    this.joints.hand.updateWorldMatrix(true, false);
    base.set(0, 0, this.tip * 0.35).applyMatrix4(this.joints.hand.matrixWorld);
    tip.set(0, 0, this.tip).applyMatrix4(this.joints.hand.matrixWorld);
  }

  /** Blend toward a target pose. Higher rate = snappier. */
  apply(pose: Pose, dt: number, rate = 14) {
    const k = 1 - Math.exp(-dt * rate);
    for (const name of JOINTS) {
      const target = pose[name] ?? [0, 0, 0];
      const r = this.joints[name].rotation;
      r.x += (target[0] - r.x) * k;
      r.y += (target[1] - r.y) * k;
      r.z += (target[2] - r.z) * k;
    }
    this.joints.hips.position.y += (0.94 + (pose.y ?? 0) - this.joints.hips.position.y) * k;
  }

  flutter(t: number, speed: number) {
    if (!this.cape) return;
    const p = this.cape.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = -p.getY(i);
      p.setZ(i, -p.getX(i) * p.getX(i) * -0.9 - y * Math.min(0.85, speed * 0.085) - Math.sin(t * (4 + speed) + y * 6) * y * (0.03 + speed * 0.012));
    }
    p.needsUpdate = true;
  }
}

export type Locomotion =
  | "idle" | "walk" | "run" | "sprint" | "jump" | "fall" | "land" | "dodge" | "swim" | "climb" | "crouch" | "block" | "interact" | "ride" | "hurt" | "dead" | "cast" | "talk" | "sit" | "work";

export function locomotionPose(state: Locomotion, t: number, phase: number, weapon: WeaponType | null): Pose {
  const s = Math.sin(phase), c = Math.cos(phase);
  const breathe = Math.sin(t * 2) * 0.02;
  const guard: Pose = weapon === "bow" ? { armL: [-0.15, 0, 0.14] } : weapon === "greatsword" || weapon === "spear" || weapon === "staff" || weapon === "hammer" || weapon === "rifle" || weapon === "sniper" ? { armR: [-0.35, 0, -0.18], foreR: [-0.75, 0, 0] } : weapon ? { armR: [-0.05, 0, -0.2], foreR: [-0.25, 0, 0] } : {};
  switch (state) {
    case "idle":
      return { torso: [breathe, 0, 0], head: [-breathe, Math.sin(t * 0.4) * 0.15, 0], armL: [0.05, 0, 0.12], armR: [0.05, 0, -0.12], foreL: [-0.15, 0, 0], foreR: [-0.15, 0, 0], legL: [0, 0, 0.04], legR: [0, 0, -0.04], ...guard };
    case "talk":
      return { head: [Math.sin(t * 3) * 0.06, 0, 0], armL: [-0.3 + Math.sin(t * 2.3) * 0.2, 0, 0.2], foreL: [-1 + Math.sin(t * 3.1) * 0.25, 0, 0], armR: [0, 0, -0.12] };
    case "work":
      return { torso: [0.15, 0, 0], armR: [-0.9 + Math.sin(t * 5) * 0.6, 0, -0.1], foreR: [-0.9, 0, 0], armL: [-0.6, 0, 0.15], foreL: [-0.8, 0, 0] };
    case "walk":
      return { y: Math.abs(c) * 0.035 - 0.02, torso: [0.05, s * 0.08, 0], armL: [s * 0.5, 0, 0.1], armR: [-s * 0.5, 0, -0.1], foreL: [-0.3, 0, 0], foreR: [-0.3, 0, 0], legL: [-s * 0.55, 0, 0], legR: [s * 0.55, 0, 0], shinL: [Math.max(0, c) * 0.8, 0, 0], shinR: [Math.max(0, -c) * 0.8, 0, 0], ...(weapon ? { armR: [-s * 0.25, 0, -0.16] as V3 } : {}) };
    case "run":
    case "sprint": {
      const f = state === "sprint" ? 1.25 : 1;
      return { y: Math.abs(c) * 0.09 - 0.07, torso: [0.2 * f, s * 0.16, 0], head: [-0.14 * f, 0, 0], armL: [s * 1.1 * f, 0, 0.18], armR: [-s * (weapon ? 0.6 : 1.1) * f, 0, -0.18], foreL: [-1.3, 0, 0], foreR: [weapon ? -0.6 : -1.3, 0, 0], legL: [-s * 1.0 * f - 0.1, 0, 0], legR: [s * 1.0 * f - 0.1, 0, 0], shinL: [Math.max(0, c) * 1.6 + 0.15, 0, 0], shinR: [Math.max(0, -c) * 1.6 + 0.15, 0, 0] };
    }
    case "jump":
      return { torso: [0.08, 0, 0], armL: [-0.7, 0, 0.6], armR: [-0.4, 0, -0.6], legL: [-1, 0, 0], shinL: [1.3, 0, 0], legR: [0.25, 0, 0], shinR: [0.5, 0, 0] };
    case "fall":
      return { torso: [-0.05, 0, 0], armL: [-0.3 + Math.sin(t * 9) * 0.1, 0, 1.2], armR: [-0.3, 0, -1.2], legL: [-0.45, 0, 0.1], shinL: [0.7, 0, 0], legR: [-0.15, 0, -0.1], shinR: [0.4, 0, 0] };
    case "land":
      return { y: -0.3, torso: [0.45, 0, 0], armL: [-0.3, 0, 0.6], armR: [-0.3, 0, -0.6], legL: [-1.1, 0, 0.1], shinL: [1.7, 0, 0], legR: [-0.7, 0, -0.1], shinR: [1.5, 0, 0] };
    case "crouch":
      return { y: -0.38, torso: [0.55, 0, 0], head: [-0.45, 0, 0], armL: [-0.4 + s * 0.2, 0, 0.2], armR: [-0.4 - s * 0.2, 0, -0.2], foreL: [-0.7, 0, 0], foreR: [-0.7, 0, 0], legL: [-1.2 - s * 0.35, 0, 0], shinL: [1.8 + Math.max(0, c) * 0.3, 0, 0], legR: [-0.9 + s * 0.35, 0, 0], shinR: [1.7 + Math.max(0, -c) * 0.3, 0, 0] };
    case "dodge":
      return { y: -0.45, hips: [phase, 0, 0], torso: [0.9, 0, 0], head: [0.4, 0, 0], armL: [-1.4, 0, 0.2], armR: [-1.4, 0, -0.2], foreL: [-1.4, 0, 0], foreR: [-1.4, 0, 0], legL: [-1.7, 0, 0], legR: [-1.5, 0, 0], shinL: [2.1, 0, 0], shinR: [2.1, 0, 0] };
    case "swim":
      return { y: -0.15, hips: [1.2, 0, s * 0.08], head: [-0.95, 0, 0], armL: [-2.2 - s * 0.9, 0, 0.3 + c * 0.6], armR: [-2.2 + s * 0.9, 0, -0.3 + c * 0.6], foreL: [-0.4, 0, 0], foreR: [-0.4, 0, 0], legL: [s * 0.45, 0, 0], legR: [-s * 0.45, 0, 0], shinL: [0.3, 0, 0], shinR: [0.3, 0, 0] };
    case "climb":
      return { torso: [0.1, s * 0.12, 0], head: [-0.45, 0, 0], armL: [-2.6 + s * 0.5, 0, 0.25], armR: [-2.6 - s * 0.5, 0, -0.25], foreL: [-0.5 - Math.max(0, -s), 0, 0], foreR: [-0.5 - Math.max(0, s), 0, 0], legL: [-0.8 - s * 0.6, 0, 0.2], legR: [-0.8 + s * 0.6, 0, -0.2], shinL: [1.3 + s * 0.4, 0, 0], shinR: [1.3 - s * 0.4, 0, 0] };
    case "block":
      return { y: -0.12, torso: [0.12, 0.25, 0], armR: [-1.25, 0.2, 0.45], foreR: [-1.25, 0, 0], armL: [-1, 0, -0.4], foreL: [-1.3, 0, 0], legL: [-0.45, 0, 0.1], shinL: [0.6, 0, 0], legR: [0.3, 0, -0.1], shinR: [0.3, 0, 0], hand: [-0.2, 0, 1.2] };
    case "cast":
      return { torso: [-0.1, 0, 0], head: [-0.15, 0, 0], armL: [-2.5, 0, 0.5], armR: [-2.5, 0, -0.5], foreL: [-0.3, 0, 0], foreR: [-0.3, 0, 0], legL: [-0.2, 0, 0.15], legR: [0.2, 0, -0.15] };
    case "interact":
      return { y: -0.2, torso: [0.5, 0, 0], armR: [-1.1, 0, -0.1], foreR: [-0.3, 0, 0], legL: [-0.7, 0, 0], shinL: [1.1, 0, 0], legR: [-0.3, 0, 0], shinR: [0.9, 0, 0] };
    case "ride":
    case "sit":
      return { y: state === "sit" ? -0.4 : 0, torso: [0.1 + Math.abs(c) * 0.04, 0, 0], armL: [-0.75, 0, 0.1], armR: [-0.75, 0, -0.1], foreL: [-0.7, 0, 0], foreR: [-0.7, 0, 0], legL: [-1.35, 0, 0.42], legR: [-1.35, 0, -0.42], shinL: [1.4, 0, 0], shinR: [1.4, 0, 0] };
    case "hurt":
      return { y: -0.08, torso: [-0.45, 0.2, 0], head: [-0.3, 0, 0], armL: [0.4, 0, 0.8], armR: [0.3, 0, -0.8], legL: [-0.35, 0, 0], shinL: [0.6, 0, 0] };
    case "dead":
      return { y: -0.78, hips: [-1.5, 0, 0], head: [0.2, 0.4, 0], armL: [-0.3, 0, 1.3], armR: [-0.2, 0, -1.2], legL: [0.05, 0, 0.15], legR: [-0.1, 0, -0.12] };
  }
}

/** Wind-up and strike keyframes for every weapon's combo chain. */
interface Swing { wind: Pose; hit: Pose }
const slashR: Swing = {
  wind: { torso: [0, -0.85, 0], head: [0, 0.55, 0], armR: [-1.5, -1.3, -0.5], foreR: [-0.7, 0, 0], armL: [-0.6, 0, 0.6], legL: [-0.5, 0, 0], shinL: [0.6, 0, 0], legR: [0.35, 0, 0], y: -0.08 },
  hit: { torso: [0.18, 0.95, 0], head: [0, -0.5, 0], armR: [-1.45, 1.1, 0.1], foreR: [-0.15, 0, 0], armL: [0.4, 0, 0.7], legL: [-0.7, 0, 0], shinL: [0.8, 0, 0], legR: [0.5, 0, 0], shinR: [0.2, 0, 0], y: -0.14, hand: [1.25, 0, 0] },
};
const slashL: Swing = {
  wind: { torso: [0.05, 0.9, 0], head: [0, -0.5, 0], armR: [-1.55, 1.2, 0.2], foreR: [-0.8, 0, 0], armL: [0.2, 0, 0.6], y: -0.08, legR: [-0.4, 0, 0], shinR: [0.6, 0, 0], legL: [0.3, 0, 0] },
  hit: { torso: [0.12, -0.9, 0], head: [0, 0.55, 0], armR: [-1.4, -1.25, -0.3], foreR: [-0.1, 0, 0], armL: [-0.5, 0, 0.8], y: -0.12, legR: [-0.65, 0, 0], shinR: [0.7, 0, 0], legL: [0.45, 0, 0], hand: [1.25, 0, 0] },
};
const overhead: Swing = {
  wind: { torso: [-0.35, 0, 0], head: [0.15, 0, 0], armR: [-3.0, 0, -0.15], foreR: [-0.7, 0, 0], armL: [-2.8, 0, -0.25], foreL: [-0.9, 0, 0], legL: [-0.3, 0, 0], legR: [0.3, 0, 0], y: 0.06 },
  hit: { torso: [0.75, 0, 0], head: [-0.4, 0, 0], armR: [-0.75, 0, 0], foreR: [-0.15, 0, 0], armL: [-0.7, 0, -0.35], foreL: [-0.4, 0, 0], legL: [-1, 0, 0], shinL: [1.2, 0, 0], legR: [0.5, 0, 0], shinR: [0.6, 0, 0], y: -0.32, hand: [0.75, 0, 0] },
};
const thrust: Swing = {
  wind: { torso: [0.05, -0.75, 0], head: [0, 0.6, 0], armR: [0.55, 0, -0.3], foreR: [-2, 0, 0], armL: [-1.2, 0, 0], y: -0.1, legL: [-0.4, 0, 0], legR: [0.4, 0, 0] },
  hit: { torso: [0.3, 0.55, 0], head: [-0.1, -0.4, 0], armR: [-1.6, 0.2, 0], foreR: [0, 0, 0], armL: [0.5, 0, 0.5], y: -0.25, legL: [-1.1, 0, 0], shinL: [1.2, 0, 0], legR: [0.75, 0, 0], shinR: [0.25, 0, 0], hand: [1.55, 0, 0] },
};
const spin: Swing = {
  wind: { hips: [0, -1.6, 0], torso: [0.15, -0.6, 0], armR: [-1.55, -1.3, -0.2], armL: [-1.2, 0, 1], y: -0.22, legL: [-0.7, 0, 0.2], shinL: [1, 0, 0], legR: [0.2, 0, -0.2], shinR: [0.6, 0, 0], hand: [1.3, 0, 0] },
  hit: { hips: [0, 4.7, 0], torso: [0.2, 0.3, 0], armR: [-1.5, -0.9, -0.2], armL: [-1.2, 0, 1.1], y: -0.18, legL: [-0.6, 0, 0.3], shinL: [0.8, 0, 0], legR: [0.3, 0, -0.3], hand: [1.4, 0, 0] },
};
const draw: Swing = {
  wind: { torso: [0, -1.2, 0], head: [0, 1.15, 0], armL: [-1.55, 1.2, 0], armR: [-1.45, 0.3, 0], foreR: [-2.3, 0, 0], legL: [-0.25, 0, 0.1], legR: [0.25, 0, -0.1], y: -0.05 },
  hit: { torso: [0, -1.05, 0], head: [0, 1, 0], armL: [-1.55, 1.05, 0], armR: [-1.3, -0.5, -0.5], foreR: [-1.2, 0, 0], legL: [-0.25, 0, 0.1], legR: [0.25, 0, -0.1], y: -0.05 },
};
const channel: Swing = {
  wind: { torso: [-0.2, -0.45, 0], armR: [-2.5, 0, -0.3], foreR: [-0.6, 0, 0], armL: [-1.4, 0, 0.6], foreL: [-1, 0, 0], y: -0.05 },
  hit: { torso: [0.3, 0.35, 0], armR: [-1.5, 0, 0], foreR: [-0.05, 0, 0], armL: [-0.4, 0, 0.9], legL: [-0.6, 0, 0], shinL: [0.6, 0, 0], legR: [0.4, 0, 0], y: -0.14, hand: [1.5, 0, 0] },
};

export const COMBOS: Record<WeaponType | "none", { swings: Swing[]; heavy: Swing }> = {
  sword: { swings: [slashR, slashL, overhead], heavy: spin },
  greatsword: { swings: [slashR, overhead], heavy: spin },
  dagger: { swings: [slashR, slashL, thrust, slashR, spin], heavy: thrust },
  spear: { swings: [thrust, thrust, spin], heavy: overhead },
  bow: { swings: [draw], heavy: draw },
  staff: { swings: [channel, slashL], heavy: overhead },
  katana: { swings: [slashR, slashL], heavy: thrust },
  hammer: { swings: [overhead], heavy: overhead },
  pistol: { swings: [draw], heavy: draw },
  rifle: { swings: [draw], heavy: draw },
  sniper: { swings: [draw], heavy: draw },
  none: { swings: [thrust], heavy: overhead },
};

/** t in 0..1: anticipate (0-0.38), strike (0.38-0.58), follow-through. */
export function attackPose(swing: Swing, t: number): { pose: Pose; rate: number } {
  if (t < 0.38) return { pose: swing.wind, rate: 18 };
  if (t < 0.58) {
    const k = Math.min(1, (t - 0.38) / 0.16);
    const e = k * k * (3 - 2 * k);
    const pose: Pose = { y: (swing.wind.y ?? 0) + ((swing.hit.y ?? 0) - (swing.wind.y ?? 0)) * e };
    for (const name of JOINTS) {
      const a = swing.wind[name] ?? [0, 0, 0], b = swing.hit[name] ?? [0, 0, 0];
      pose[name] = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e];
    }
    return { pose, rate: 45 };
  }
  return { pose: swing.hit, rate: 12 };
}
