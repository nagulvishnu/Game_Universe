import * as THREE from "three";
import type { SwingKind, WeaponId } from "../data/combat";
import { box, capsule, cone, cyl, glow, ico, joint, mergeRig, part, sphere, toon, torus } from "./kit";

export interface HumanoidOpts {
  skin?: number;
  hair?: number;
  cloth: number;
  trim: number;
  armor?: number;
  cape?: number;
  eyes?: number;
  hairStyle?: "spiky" | "long" | "hood" | "helm" | "bald" | "horns" | "crown";
  bulk?: number;
}

export interface Humanoid {
  root: THREE.Group;
  body: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  foreL: THREE.Group;
  foreR: THREE.Group;
  handL: THREE.Group;
  handR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  shinL: THREE.Group;
  shinR: THREE.Group;
  cape: THREE.Group | null;
}

export function makeHumanoid(o: HumanoidOpts): Humanoid {
  const skin = toon(o.skin ?? 0xffd9bd), cloth = toon(o.cloth), trim = toon(o.trim), dark = toon(0x2a2433);
  const armor = toon(o.armor ?? o.trim), hair = toon(o.hair ?? 0xe8e4ff);
  const b = o.bulk ?? 1;
  const root = new THREE.Group();
  const body = joint(root, [0, 0.98, 0]);
  const hips = joint(body);
  part(hips, box(0.34 * b, 0.18, 0.22 * b), dark, [0, 0, 0], [0, 0, 0], 1, 0.08);
  part(hips, box(0.37 * b, 0.07, 0.25 * b), trim, [0, 0.07, 0]);
  // coat tails
  for (const s of [-1, 1]) part(hips, box(0.15, 0.36, 0.05), cloth, [s * 0.13 * b, -0.14, -0.13 * b], [0.18, 0, s * 0.12]);
  const spine = joint(hips, [0, 0.09, 0]);
  part(spine, cyl(0.23 * b, 0.16 * b, 0.46, 8), cloth, [0, 0.25, 0], [0, 0, 0], [1, 1, 0.68], 0.07);
  part(spine, box(0.3 * b, 0.2, 0.08), armor, [0, 0.33, 0.13 * b], [0, 0, 0], 1, 0.08);
  part(spine, ico(0.045), glow(o.eyes ?? 0x66e0ff), [0, 0.33, 0.18 * b]);
  part(spine, box(0.05, 0.3, 0.02), trim, [0, 0.16, 0.135 * b]);
  const head = joint(spine, [0, 0.52, 0]);
  part(head, cyl(0.06, 0.07, 0.1), skin, [0, 0.02, 0]);
  part(head, sphere(0.165, 14), skin, [0, 0.19, 0], [0, 0, 0], [0.94, 1.02, 0.94], 0.07);
  part(head, cone(0.11, 0.1, 8), skin, [0, 0.09, 0.025], [Math.PI, 0, 0]);
  for (const s of [-1, 1]) {
    part(head, sphere(0.034, 8), toon(0xffffff, 0xffffff, 0.3), [s * 0.058, 0.19, 0.138], [0, 0, 0], [1, 1.15, 0.5]);
    part(head, sphere(0.022, 8), glow(o.eyes ?? 0x3aa0ff), [s * 0.056, 0.187, 0.152], [0, 0, 0], [1, 1.25, 0.45]);
    part(head, box(0.065, 0.012, 0.02), dark, [s * 0.06, 0.238, 0.15], [0, 0, s * 0.12]);
  }
  const style = o.hairStyle ?? "spiky";
  if (style === "spiky" || style === "long") {
    part(head, sphere(0.18, 12), hair, [0, 0.235, -0.025], [0, 0, 0], [1.03, 0.92, 1.02], 0.06);
    const spikes: [number, number, number, number, number][] = [[0, 0.4, 0.02, -0.3, 0], [0.11, 0.37, 0, -0.2, -0.7], [-0.11, 0.37, 0, -0.2, 0.7], [0.06, 0.33, 0.14, 1.9, -0.3], [-0.05, 0.32, 0.15, 2.1, 0.25], [0.15, 0.25, -0.06, -1.2, -1.3], [-0.15, 0.25, -0.06, -1.2, 1.3], [0, 0.3, -0.18, -1.5, 0], [0.09, 0.2, -0.17, -2.2, -0.3], [-0.09, 0.2, -0.17, -2.2, 0.3], [0, 0.34, 0.11, 1.5, 0.1]];
    for (const [x, y, z, rx, rz] of spikes) part(head, cone(0.065, 0.2, 5), hair, [x, y, z], [rx, 0, rz]);
    if (style === "long") part(head, cone(0.16, 0.6, 7), hair, [0, -0.02, -0.14], [Math.PI + 0.12, 0, 0], [1, 1, 0.5], 0.05);
  } else if (style === "hood") {
    part(head, sphere(0.2, 10), cloth, [0, 0.24, -0.04], [0, 0, 0], [1.05, 1, 1], 0.06);
    part(head, cone(0.14, 0.24, 6), cloth, [0, 0.36, -0.13], [-1, 0, 0]);
  } else if (style === "helm") {
    part(head, sphere(0.195, 10), armor, [0, 0.23, -0.005], [0, 0, 0], [1, 1.05, 1], 0.06);
    part(head, box(0.26, 0.035, 0.05), glow(o.eyes ?? 0x66ffdd), [0, 0.19, 0.17]);
    part(head, cone(0.05, 0.3, 4), trim, [0, 0.45, -0.02], [-0.3, 0, 0]);
  } else if (style === "horns") {
    for (const s of [-1, 1]) {
      part(head, cone(0.05, 0.26, 5), toon(0xe8dcc0), [s * 0.14, 0.36, 0], [0, 0, -s * 0.7]);
      part(head, cone(0.04, 0.2, 4), skin, [s * 0.2, 0.2, -0.02], [0, 0, -s * 1.5]);
    }
  } else if (style === "crown") {
    part(head, sphere(0.18, 10), hair, [0, 0.23, -0.03], [0, 0, 0], [1, 0.95, 1], 0.05);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      part(head, cone(0.03, 0.18, 4), glow(o.trim), [Math.sin(a) * 0.14, 0.4, Math.cos(a) * 0.14]);
    }
  }
  const arm = (s: number) => {
    const a = joint(spine, [s * 0.27 * b, 0.42, 0]);
    part(a, sphere(0.11 * b), armor, [s * 0.02, 0.01, 0], [0, 0, 0], [1.15, 0.85, 1.1], 0.09);
    part(a, capsule(0.062 * b, 0.2), cloth, [0, -0.15, 0], [0, 0, 0], 1, 0.12);
    const f = joint(a, [0, -0.29, 0]);
    part(f, capsule(0.055 * b, 0.18), skin, [0, -0.12, 0], [0, 0, 0], 1, 0.12);
    part(f, cyl(0.075 * b, 0.062 * b, 0.15), armor, [0, -0.17, 0], [0, 0, 0], 1, 0.09);
    const h = joint(f, [0, -0.29, 0]);
    part(h, box(0.085, 0.1, 0.085), dark, [0, 0, 0]);
    return { a, f, h };
  };
  const leg = (s: number) => {
    const l = joint(hips, [s * 0.11 * b, -0.06, 0]);
    part(l, capsule(0.085 * b, 0.28), dark, [0, -0.2, 0], [0, 0, 0], 1, 0.1);
    const sh = joint(l, [0, -0.43, 0]);
    part(sh, capsule(0.065 * b, 0.26), dark, [0, -0.18, 0], [0, 0, 0], 1, 0.1);
    part(sh, cyl(0.095 * b, 0.075 * b, 0.26), armor, [0, -0.28, 0], [0, 0, 0], 1, 0.08);
    part(sh, box(0.14 * b, 0.1, 0.25), trim, [0, -0.44, 0.045], [0, 0, 0], 1, 0.08);
    part(sh, sphere(0.06), armor, [0, 0, 0.06]);
    return { l, sh };
  };
  const L = arm(1), R = arm(-1), LL = leg(1), LR = leg(-1);
  let cape: THREE.Group | null = null;
  if (o.cape !== undefined) {
    cape = joint(spine, [0, 0.45, -0.15]);
    const geo = new THREE.PlaneGeometry(0.55, 0.9, 1, 4);
    geo.translate(0, -0.45, 0);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) * (1 - pos.getY(i) * 0.45));
    const mat = toon(o.cape).clone();
    mat.side = THREE.DoubleSide;
    part(cape, geo, mat);
  }
  mergeRig(root);
  return { root, body, hips, spine, head, armL: L.a, armR: R.a, foreL: L.f, foreR: R.f, handL: L.h, handR: R.h, legL: LL.l, legR: LR.l, shinL: LL.sh, shinR: LR.sh, cape };
}

export interface AnimInput {
  state: "idle" | "move" | "sprint" | "jump" | "fall" | "dodge" | "swim" | "climb" | "attack" | "cast" | "hit" | "death" | "victory" | "block" | "ride";
  t: number; // running clock
  speed: number; // m/s
  p: number; // action progress 0..1
  swing?: SwingKind;
}

type R = [number, number, number];
interface Pose { armL: R; armR: R; foreL: R; foreR: R; legL: R; legR: R; shinL: R; shinR: R; spine: R; head: R; y: number; pitch: number; yaw: number }

const rest = (): Pose => ({ armL: [0, 0, 0.14], armR: [0, 0, -0.14], foreL: [-0.2, 0, 0], foreR: [-0.3, 0, 0], legL: [0, 0, 0.03], legR: [0, 0, -0.03], shinL: [0.02, 0, 0], shinR: [0.02, 0, 0], spine: [0, 0, 0], head: [0, 0, 0], y: 0, pitch: 0, yaw: 0 });
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (p: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 3);

export function poseFor(a: AnimInput): Pose {
  const P = rest();
  const t = a.t;
  switch (a.state) {
    case "idle": {
      const b = Math.sin(t * 2);
      P.spine = [0.02 + b * 0.015, 0, 0];
      P.y = b * 0.008;
      P.armL = [0.03, 0, 0.16 + b * 0.02];
      P.armR = [-0.05, 0, -0.16 - b * 0.02];
      P.head = [0, Math.sin(t * 0.4) * 0.15, 0];
      break;
    }
    case "move":
    case "sprint": {
      const sprint = a.state === "sprint";
      const walk = a.speed < 3.5;
      const f = sprint ? 13 : walk ? 7 : 10.5;
      const s = Math.sin(t * f), c = Math.cos(t * f);
      const amp = sprint ? 1.05 : walk ? 0.5 : 0.85;
      P.legL = [-s * amp - (sprint ? 0.2 : 0), 0, 0.03];
      P.legR = [s * amp - (sprint ? 0.2 : 0), 0, -0.03];
      P.shinL = [Math.max(0, c) * amp * 1.5 + 0.1, 0, 0];
      P.shinR = [Math.max(0, -c) * amp * 1.5 + 0.1, 0, 0];
      P.armL = [s * amp * 0.8 + (sprint ? 0.55 : 0), 0, 0.16];
      P.armR = [-s * amp * 0.8 + (sprint ? 0.55 : 0), 0, -0.16];
      P.foreL = [walk ? -0.3 : -1.2, 0, 0];
      P.foreR = [walk ? -0.3 : -1.2, 0, 0];
      P.spine = [sprint ? 0.45 : walk ? 0.05 : 0.2, s * 0.1, 0];
      P.head = [sprint ? -0.3 : -0.08, -s * 0.06, 0];
      P.y = Math.abs(c) * (sprint ? 0.1 : 0.06) - 0.04;
      break;
    }
    case "jump":
      P.legL = [-1, 0, 0.05]; P.shinL = [1.5, 0, 0]; P.legR = [0.15, 0, -0.05]; P.shinR = [0.5, 0, 0];
      P.armL = [-0.6, 0, 0.9]; P.armR = [-0.6, 0, -0.9]; P.spine = [0.1, 0, 0];
      break;
    case "fall":
      P.legL = [-0.4, 0, 0.1]; P.shinL = [0.6, 0, 0]; P.legR = [-0.1, 0, -0.1]; P.shinR = [0.4, 0, 0];
      P.armL = [-0.2, 0, 1.3 + Math.sin(t * 9) * 0.15]; P.armR = [-0.2, 0, -1.3 - Math.sin(t * 9) * 0.15];
      break;
    case "dodge":
      P.pitch = ease(a.p) * Math.PI * 2;
      P.legL = [-1.7, 0, 0]; P.legR = [-1.5, 0, 0]; P.shinL = [2.1, 0, 0]; P.shinR = [2, 0, 0];
      P.armL = [-1.1, 0, 0.3]; P.armR = [-1.1, 0, -0.3]; P.foreL = [-1.4, 0, 0]; P.foreR = [-1.4, 0, 0];
      P.spine = [0.8, 0, 0]; P.head = [0.4, 0, 0]; P.y = -0.35;
      break;
    case "swim": {
      const s = Math.sin(t * 5);
      P.pitch = a.speed > 0.5 ? 1.2 : 0.3;
      P.armL = [-2.6 + s * 0.9, 0, 0.4 + Math.cos(t * 5) * 0.4]; P.armR = [-2.6 - s * 0.9, 0, -0.4 + Math.cos(t * 5) * 0.4];
      P.legL = [s * 0.45, 0, 0]; P.legR = [-s * 0.45, 0, 0]; P.head = [-0.8, 0, 0];
      break;
    }
    case "climb": {
      const s = Math.sin(t * 7) * (a.speed > 0.1 ? 1 : 0);
      P.armL = [-2.7 + s * 0.45, 0, 0.2]; P.armR = [-2.7 - s * 0.45, 0, -0.2];
      P.legL = [-0.7 - s * 0.5, 0, 0.1]; P.legR = [-0.7 + s * 0.5, 0, -0.1];
      P.shinL = [1.2, 0, 0]; P.shinR = [1.2, 0, 0];
      break;
    }
    case "ride":
      P.legL = [-1.4, 0, 0.45]; P.legR = [-1.4, 0, -0.45]; P.shinL = [1.3, 0, 0]; P.shinR = [1.3, 0, 0];
      P.armL = [-0.8, 0, 0.1]; P.armR = [-0.8, 0, -0.1]; P.foreL = [-0.7, 0, 0]; P.foreR = [-0.7, 0, 0];
      P.spine = [0.12 + Math.sin(t * 10) * 0.04 * Math.min(1, a.speed), 0, 0];
      break;
    case "attack": {
      // windup for the first third, then a fast follow-through
      const w = Math.min(1, a.p / 0.33);
      const s = ease((a.p - 0.33) / 0.35);
      P.legL = [-0.5, 0, 0.1]; P.shinL = [0.45, 0, 0]; P.legR = [0.35, 0, -0.12]; P.shinR = [0.3, 0, 0];
      P.y = -0.08;
      switch (a.swing) {
        case "slashR":
          P.armR = [-1.45, mix(-1.9 * w, 1.3, s), -0.2]; P.foreR = [-0.15, 0, 0];
          P.spine = [0.15, mix(-0.7 * w, 0.65, s), 0]; P.armL = [0.4, 0, 0.6];
          break;
        case "slashL":
          P.armR = [-1.5, mix(1.3 * w, -1.7, s), -0.1]; P.foreR = [-0.25, 0, 0];
          P.spine = [0.15, mix(0.7 * w, -0.65, s), 0]; P.armL = [0.2, 0, 0.7];
          break;
        case "overhead":
          P.armR = [mix(-3.1 * w, -0.55, s), 0.1, -0.1]; P.armL = [mix(-3 * w, -0.6, s), -0.3, 0.1];
          P.foreR = [-0.4 * (1 - s), 0, 0]; P.foreL = [-0.5 * (1 - s), 0, 0];
          P.spine = [mix(-0.35 * w, 0.65, s), 0, 0]; P.y = -0.08 - s * 0.14;
          break;
        case "thrust":
          P.armR = [mix(0.5 * w, -1.55, s), mix(-0.4, 0, s), -0.15]; P.foreR = [mix(-1.7 * w, -0.05, s), 0, 0];
          P.armL = [mix(-1.2, -0.5, s), 0, 0.4]; P.spine = [0.2 + s * 0.15, mix(-0.55 * w, 0.3, s), 0];
          P.legL = [-0.5 - s * 0.4, 0, 0.1]; P.y = -0.1 - s * 0.08;
          break;
        case "spin":
          P.yaw = a.p < 0.2 ? -w * 0.5 : ease((a.p - 0.2) / 0.6) * Math.PI * 2;
          P.armR = [-1.5, -1.4, -0.1]; P.armL = [-1.3, 1.3, 0.1]; P.foreR = [0, 0, 0];
          P.spine = [0.15, 0, 0];
          break;
        case "shoot":
          P.armL = [-1.55, 0.05, 0.05]; P.foreL = [0, 0, 0];
          P.armR = [-1.45, mix(-0.2, -0.75, w) + s * -0.3, -0.1]; P.foreR = [mix(-0.3, -2.1, w) + s * 0.8, 0, 0];
          P.spine = [0, -0.15, 0]; P.legL = [-0.25, 0, 0.1]; P.legR = [0.2, 0, -0.15];
          break;
        case "dual": {
          const k = Math.sin(a.p * Math.PI);
          P.armL = [-1.55 - k * 0.2, -0.05, 0.05]; P.armR = [-1.55 - k * 0.2, 0.05, -0.05];
          P.foreL = [-k * 0.25, 0, 0]; P.foreR = [-k * 0.25, 0, 0]; P.spine = [0.08, 0, 0];
          break;
        }
        default:
          P.armR = [mix(-2.5 * w, -1.4, s), 0, -0.2]; P.foreR = [-0.3, 0, 0];
          P.armL = [mix(-0.9 * w, -1.45, s), -0.35, 0.2]; P.spine = [mix(-0.15, 0.2, s), mix(-0.3, 0.2, s), 0];
      }
      break;
    }
    case "cast": {
      const s = ease((a.p - 0.3) / 0.4);
      P.armL = [mix(-2.7, -1.5, s), 0.3, 0.5]; P.armR = [mix(-2.7, -1.5, s), -0.3, -0.5];
      P.foreL = [-0.3, 0, 0]; P.foreR = [-0.3, 0, 0]; P.spine = [mix(-0.25, 0.25, s), 0, 0];
      P.legL = [-0.4, 0, 0.15]; P.legR = [0.3, 0, -0.15]; P.shinL = [0.4, 0, 0]; P.y = -0.1;
      break;
    }
    case "block":
      P.armR = [-1.3, 0.8, -0.1]; P.foreR = [-1.2, 0, 0]; P.armL = [-1.1, -0.7, 0.1]; P.foreL = [-1.3, 0, 0];
      P.spine = [0.18, -0.25, 0]; P.legL = [-0.5, 0, 0.12]; P.shinL = [0.6, 0, 0]; P.legR = [0.3, 0, -0.14]; P.shinR = [0.4, 0, 0]; P.y = -0.14;
      break;
    case "hit": {
      const k = Math.sin(a.p * Math.PI);
      P.spine = [-0.55 * k, 0.25 * k, 0]; P.head = [-0.4 * k, 0, 0];
      P.armL = [0.3, 0, 0.2 + k * 0.8]; P.armR = [0.3, 0, -0.2 - k * 0.8];
      break;
    }
    case "death": {
      const s = ease(a.p);
      P.pitch = -1.5 * s; P.y = -0.82 * s;
      P.armL = [-0.3, 0, 1.2 * s]; P.armR = [-0.3, 0, -1.2 * s]; P.legL = [-0.25 * s, 0, 0.2]; P.shinL = [0.5 * s, 0, 0];
      break;
    }
    case "victory":
      P.armR = [-2.95, 0, -0.25]; P.foreR = [-0.1, 0, 0]; P.armL = [0, 0, 0.55]; P.foreL = [-1.5, 0, 0];
      P.spine = [-0.12, 0, 0]; P.head = [-0.15, 0, 0]; P.y = Math.abs(Math.sin(t * 3)) * 0.04;
      break;
  }
  return P;
}

const KEYS = ["armL", "armR", "foreL", "foreR", "legL", "legR", "shinL", "shinR", "spine", "head"] as const;

export function animateHumanoid(h: Humanoid, a: AnimInput, dt: number) {
  const P = poseFor(a);
  const snappy = a.state === "attack" || a.state === "dodge" || a.state === "cast" || a.state === "hit";
  const k = 1 - Math.exp(-dt * (snappy ? 30 : 13));
  for (const key of KEYS) {
    const r = h[key].rotation;
    const v = P[key];
    r.x += (v[0] - r.x) * k;
    r.y += (v[1] - r.y) * k;
    r.z += (v[2] - r.z) * k;
  }
  h.body.position.y += (0.98 + P.y - h.body.position.y) * k;
  if (a.state === "dodge") h.body.rotation.x = P.pitch;
  else {
    if (h.body.rotation.x > Math.PI) h.body.rotation.x -= Math.PI * 2;
    h.body.rotation.x += (P.pitch - h.body.rotation.x) * k;
  }
  if (a.state === "attack" && a.swing === "spin") h.body.rotation.y = P.yaw;
  else {
    if (h.body.rotation.y > Math.PI) h.body.rotation.y -= Math.PI * 2;
    h.body.rotation.y += (P.yaw - h.body.rotation.y) * k;
  }
  if (h.cape) {
    const flow = Math.min(1.25, a.speed * 0.13) + (a.state === "fall" ? 0.9 : 0);
    h.cape.rotation.x += (0.08 + flow + Math.sin(a.t * 7) * 0.05 * (1 + flow) - h.cape.rotation.x) * k;
  }
}

export interface WeaponModel {
  right: THREE.Group;
  left: THREE.Group | null;
  base: THREE.Object3D;
  tip: THREE.Object3D;
}

export function makeWeapon(id: WeaponId, color: number, rarityColor: number): WeaponModel {
  const steel = toon(0xdfe8f5, color, 0.18), grip = toon(0x3a2a22), gold = toon(rarityColor, rarityColor, 0.15), gem = glow(color);
  const right = new THREE.Group();
  let left: THREE.Group | null = null;
  const base = new THREE.Object3D(), tip = new THREE.Object3D();
  const blade = (g: THREE.Group, len: number, w: number, th = 0.028) => {
    part(g, cyl(0.026, 0.026, 0.2), grip, [0, 0, 0], [Math.PI / 2, 0, 0]);
    part(g, box(w * 3, 0.05, 0.05), gold, [0, 0, 0.12]);
    part(g, box(w, th, len), steel, [0, 0, 0.13 + len / 2], [0, 0, 0], 1, 0.12);
    part(g, cone(w * 0.72, w * 2.2, 4), steel, [0, 0, 0.13 + len + w], [Math.PI / 2, 0, 0], [1, 1, th / w]);
    part(g, ico(0.04), gem, [0, 0, 0.13]);
  };
  if (id === "sword") {
    blade(right, 0.85, 0.085);
    base.position.z = 0.2; tip.position.z = 1.15;
  } else if (id === "greatsword") {
    blade(right, 1.45, 0.22, 0.05);
    part(right, box(0.05, 0.06, 1.2), gem, [0, 0, 0.8]);
    base.position.z = 0.3; tip.position.z = 1.85;
  } else if (id === "daggers") {
    blade(right, 0.36, 0.07);
    left = new THREE.Group();
    blade(left, 0.36, 0.07);
    base.position.z = 0.15; tip.position.z = 0.62;
  } else if (id === "spear") {
    part(right, cyl(0.024, 0.028, 2.1), grip, [0, 0, 0.35], [Math.PI / 2, 0, 0], 1, 0.2);
    part(right, cone(0.09, 0.42, 4), steel, [0, 0, 1.6], [Math.PI / 2, 0, 0], [1, 1, 0.4], 0.1);
    part(right, torus(0.06, 0.018), gold, [0, 0, 1.36]);
    part(right, cone(0.05, 0.24, 5), gem, [0, 0, 1.25], [-Math.PI / 2, 0, 0]);
    base.position.z = 0.9; tip.position.z = 1.82;
  } else if (id === "bow") {
    left = new THREE.Group();
    part(left, torus(0.68, 0.028, Math.PI * 0.8), gold, [0, 0, -0.5], [0, -Math.PI / 2, -Math.PI * 0.4], 1, 0.1);
    part(left, cyl(0.004, 0.004, 1.28), gem, [0, 0, -0.29]);
    part(left, box(0.05, 0.18, 0.05), grip, [0, 0, 0.17]);
    base.position.z = 0.1; tip.position.z = 0.2;
  } else if (id === "pistols") {
    const gun = (g: THREE.Group) => {
      part(g, box(0.07, 0.09, 0.34), toon(0x3b4054), [0, -0.02, 0.16], [0, 0, 0], 1, 0.12);
      part(g, cyl(0.028, 0.028, 0.2), gold, [0, 0, 0.4], [Math.PI / 2, 0, 0]);
      part(g, box(0.05, 0.14, 0.07), grip, [0, -0.09, 0.02], [0.4, 0, 0]);
      part(g, ico(0.032), gem, [0, 0.035, 0.14]);
    };
    gun(right);
    left = new THREE.Group();
    gun(left);
    base.position.z = 0.35; tip.position.z = 0.52;
  } else {
    part(right, cyl(0.026, 0.032, 1.5), grip, [0, 0, 0.3], [Math.PI / 2, 0, 0], 1, 0.2);
    part(right, torus(0.14, 0.022, Math.PI * 1.6), gold, [0, 0, 1.15], [0, -Math.PI / 2, 0.5]);
    part(right, ico(0.09, 1), gem, [0, 0, 1.15]);
    part(right, ico(0.03), gem, [0, 0, -0.47]);
    base.position.z = 0.9; tip.position.z = 1.15;
  }
  // The blade rides angled out of the fist.
  const hold = id === "pistols" ? Math.PI / 2 : id === "bow" ? Math.PI / 2 : 0.95;
  right.rotation.x = hold;
  if (left) left.rotation.x = hold;
  right.add(base, tip);
  return { right, left, base, tip };
}
