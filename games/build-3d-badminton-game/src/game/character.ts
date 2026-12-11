// Stylized 3D badminton athlete rig with articulated knees, ankles, elbows, wrist pronation,
// shuttle-tracking head/eyes, woven-string isometric racket, lunge, scissor-kick jump smash & celebrations.
import * as THREE from 'three';
import { COLORS, Look, RACKETS } from './storage';
import type { SimPlayer, ShuttleState } from './sim';

const SKINS = ['#f1c9a5', '#d9a577', '#a9744f', '#7a4b2e'];
const HAIR = ['#1a1a1f', '#3b2314', '#d6a24a', '#7c2d12', '#e5e7eb'];

const G = {
  torso: new THREE.CapsuleGeometry(0.185, 0.36, 5, 12),
  chestCollar: new THREE.CylinderGeometry(0.16, 0.19, 0.09, 12),
  shorts: new THREE.CylinderGeometry(0.195, 0.215, 0.22, 12),
  shortLeg: new THREE.CylinderGeometry(0.098, 0.092, 0.18, 10),
  thigh: new THREE.CylinderGeometry(0.082, 0.068, 0.38, 10),
  knee: new THREE.SphereGeometry(0.068, 8, 8),
  shin: new THREE.CylinderGeometry(0.066, 0.052, 0.38, 10),
  sock: new THREE.CylinderGeometry(0.058, 0.055, 0.11, 10),
  shoeUpper: new THREE.BoxGeometry(0.125, 0.072, 0.25),
  shoeSole: new THREE.BoxGeometry(0.135, 0.028, 0.268),
  neck: new THREE.CylinderGeometry(0.055, 0.062, 0.1, 8),
  head: new THREE.SphereGeometry(0.148, 14, 12),
  eye: new THREE.SphereGeometry(0.018, 8, 6),
  hairCap: new THREE.SphereGeometry(0.158, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
  hairTail: new THREE.ConeGeometry(0.055, 0.2, 8),
  band: new THREE.CylinderGeometry(0.156, 0.156, 0.042, 14),
  stripe: new THREE.CylinderGeometry(0.194, 0.194, 0.085, 14, 1, true),
  upperArm: new THREE.CylinderGeometry(0.058, 0.05, 0.29, 9),
  elbow: new THREE.SphereGeometry(0.048, 8, 6),
  foreArm: new THREE.CylinderGeometry(0.048, 0.04, 0.27, 9),
  wristBand: new THREE.CylinderGeometry(0.046, 0.045, 0.055, 9),
  hand: new THREE.SphereGeometry(0.054, 8, 8),
  buttCap: new THREE.CylinderGeometry(0.022, 0.024, 0.028, 8),
  handle: new THREE.CylinderGeometry(0.017, 0.018, 0.17, 8),
  coneTap: new THREE.CylinderGeometry(0.008, 0.017, 0.045, 8),
  shaft: new THREE.CylinderGeometry(0.0055, 0.006, 0.22, 6),
  throatBar: new THREE.CylinderGeometry(0.005, 0.005, 0.065, 6),
  ring: new THREE.TorusGeometry(0.105, 0.0095, 7, 26),
  sheen: new THREE.CircleGeometry(0.102, 20),
};

function buildStringGridGeo(): THREE.BufferGeometry {
  const pts: number[] = [];
  const rx = 0.098;
  const ry = 0.128;
  // 9 vertical mains
  for (let i = -4; i <= 4; i++) {
    const x = (i / 4.6) * rx;
    const spanY = Math.sqrt(Math.max(0, 1 - (x * x) / (rx * rx))) * ry;
    pts.push(x, -spanY, 0, x, spanY, 0);
  }
  // 11 horizontal crosses
  for (let j = -5; j <= 5; j++) {
    const y = (j / 5.6) * ry;
    const spanX = Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))) * rx;
    pts.push(-spanX, y, 0, spanX, y, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return geo;
}
const STRING_GRID_GEO = buildStringGridGeo();

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
const DOWN = new THREE.Vector3(0, -1, 0);
const ease = (u: number) => {
  const c = Math.max(0, Math.min(1, u));
  return c * c * (3 - 2 * c);
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

type Pose = { wind: THREE.Vector3; follow: THREE.Vector3; twist: number; snap: number };
const POSES: Record<string, Pose> = {
  overhead: { wind: V(0.28, 0.85, 0.88), follow: V(-0.48, -0.62, -0.9), twist: 0.78, snap: 0.95 },
  jump: { wind: V(0.32, 0.92, 0.82), follow: V(-0.55, -0.78, -0.9), twist: 0.92, snap: 1.25 },
  side: { wind: V(1, -0.08, 0.62), follow: V(-0.74, -0.18, -0.82), twist: 0.92, snap: 0.8 },
  under: { wind: V(0.32, -0.74, 0.72), follow: V(-0.12, 0.56, -1), twist: 0.25, snap: -0.65 },
  back: { wind: V(-0.92, -0.28, -0.18), follow: V(0.92, 0.24, -0.62), twist: -0.85, snap: 0.75 },
  serve: { wind: V(0.25, -0.92, 0.36), follow: V(0, 0.54, -1), twist: 0.18, snap: -0.55 },
};
const READY = V(0.24, 0.26, -1);

export class Character {
  root = new THREE.Group();
  hips = new THREE.Group();
  spine = new THREE.Group();
  headG = new THREE.Group();
  hairTail = new THREE.Group();
  legL = new THREE.Group();
  legR = new THREE.Group();
  shinL = new THREE.Group();
  shinR = new THREE.Group();
  ankleL = new THREE.Group();
  ankleR = new THREE.Group();
  armL = new THREE.Group();
  armR = new THREE.Group();
  foreL = new THREE.Group();
  foreR = new THREE.Group();
  wristR = new THREE.Group();
  racket = new THREE.Group();

  private eyeL: THREE.Mesh;
  private eyeR: THREE.Mesh;
  private mats: Record<string, THREE.MeshLambertMaterial>;
  private sleeveMats: THREE.MeshLambertMaterial[] = [];
  private stripe: THREE.Mesh;
  private band: THREE.Mesh;
  private hairM: THREE.Mesh;
  private frameMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  private shaftMat = new THREE.MeshLambertMaterial({ color: '#cbd5e1' });
  private stringLineMat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.72 });
  private stringSheenMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.14, side: THREE.DoubleSide });

  private runPh = 0;
  private dirR = READY.clone();
  private dirL = V(-0.3, -0.5, -0.8);
  private lean = new THREE.Vector2();
  private headRot = new THREE.Vector2();
  private hipY = 0.88;
  private prevGrounded = true;
  private landSquash = 0;
  private t = Math.random() * 10;
  private tmp = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private lookKey = '';
  bobTime = 0;

  constructor() {
    const m = (c: string) => new THREE.MeshLambertMaterial({ color: c });
    this.mats = {
      shirt: m('#ffffff'),
      shorts: m('#1e293b'),
      skin: m('#f1c9a5'),
      hair: m('#1f2937'),
      shoe: m('#f8fafc'),
      sole: m('#d97706'),
      trim: m('#ffd23f'),
      eye: m('#111827'),
      grip: m('#18181b'),
    };
    const { shirt, shorts, skin, hair, shoe, sole, trim, eye, grip } = this.mats;

    this.root.add(this.hips);
    this.hips.position.y = 0.88;

    // Torso, athletic collar, shorts & trim
    const torso = new THREE.Mesh(G.torso, shirt);
    torso.position.y = 0.34;
    const collar = new THREE.Mesh(G.chestCollar, trim);
    collar.position.y = 0.57;
    const sh = new THREE.Mesh(G.shorts, shorts);
    sh.position.y = 0.0;
    this.stripe = new THREE.Mesh(G.stripe, trim);
    this.stripe.position.y = 0.34;
    this.spine.add(torso, collar, sh, this.stripe);

    // Neck + Head + Eyes + Sweatband + Dynamic Ponytail
    const neck = new THREE.Mesh(G.neck, skin);
    neck.position.y = 0.66;
    this.spine.add(neck);

    this.headG.position.y = 0.82;
    const head = new THREE.Mesh(G.head, skin);
    this.hairM = new THREE.Mesh(G.hairCap, hair);
    this.hairM.position.y = 0.025;
    this.band = new THREE.Mesh(G.band, trim);
    this.band.position.y = 0.045;

    this.eyeL = new THREE.Mesh(G.eye, eye);
    this.eyeL.position.set(-0.048, 0.012, -0.132);
    this.eyeR = new THREE.Mesh(G.eye, eye);
    this.eyeR.position.set(0.048, 0.012, -0.132);

    this.hairTail.position.set(0, 0.04, 0.145);
    const tailCone = new THREE.Mesh(G.hairTail, hair);
    tailCone.position.set(0, -0.09, 0.03);
    tailCone.rotation.x = 2.55;
    this.hairTail.add(tailCone);

    this.headG.add(head, this.hairM, this.band, this.eyeL, this.eyeR, this.hairTail);
    this.spine.add(this.headG);
    this.hips.add(this.spine);

    // Articulated Legs: Thigh -> Knee Shin -> Ankle Court Shoe (Gum Sole + Sock + Accent)
    const legPairs: [THREE.Group, THREE.Group, THREE.Group, number][] = [
      [this.legL, this.shinL, this.ankleL, -1],
      [this.legR, this.shinR, this.ankleR, 1],
    ];
    for (const [leg, shin, ankle, sx] of legPairs) {
      leg.position.set(sx * 0.105, 0, 0);
      const shortCuff = new THREE.Mesh(G.shortLeg, shorts);
      shortCuff.position.y = -0.09;
      const thighM = new THREE.Mesh(G.thigh, skin);
      thighM.position.y = -0.2;
      const kneeM = new THREE.Mesh(G.knee, skin);
      kneeM.position.y = -0.39;
      leg.add(shortCuff, thighM, kneeM);

      shin.position.y = -0.39;
      const shinM = new THREE.Mesh(G.shin, skin);
      shinM.position.y = -0.19;
      const sockM = new THREE.Mesh(G.sock, shoe);
      sockM.position.y = -0.34;
      shin.add(shinM, sockM);

      ankle.position.y = -0.41;
      const shoeUp = new THREE.Mesh(G.shoeUpper, shoe);
      shoeUp.position.set(0, -0.035, -0.045);
      const shoeTrim = new THREE.Mesh(G.shoeSole, trim);
      shoeTrim.scale.set(0.96, 0.55, 0.72);
      shoeTrim.position.set(0, -0.03, -0.04);
      const gumSole = new THREE.Mesh(G.shoeSole, sole);
      gumSole.position.set(0, -0.075, -0.045);
      ankle.add(shoeUp, shoeTrim, gumSole);

      shin.add(ankle);
      leg.add(shin);
      this.hips.add(leg);
    }

    // Articulated Arms: Upper Arm -> Elbow Forearm -> Wristband & Hand
    const armPairs: [THREE.Group, THREE.Group, number][] = [
      [this.armL, this.foreL, -1],
      [this.armR, this.foreR, 1],
    ];
    for (const [arm, fore, sx] of armPairs) {
      arm.position.set(sx * 0.255, 0.56, 0);
      const sleeveMat = shirt.clone();
      this.sleeveMats.push(sleeveMat);
      const upA = new THREE.Mesh(G.upperArm, sleeveMat);
      upA.position.y = -0.145;
      const elb = new THREE.Mesh(G.elbow, skin);
      elb.position.y = -0.29;
      arm.add(upA, elb);

      fore.position.y = -0.29;
      const fa = new THREE.Mesh(G.foreArm, skin);
      fa.position.y = -0.135;
      const wb = new THREE.Mesh(G.wristBand, trim);
      wb.position.y = -0.245;
      const hd = new THREE.Mesh(G.hand, skin);
      hd.position.y = -0.295;
      fore.add(fa, wb, hd);
      arm.add(fore);
      this.spine.add(arm);
    }

    // Pro Isometric Badminton Racket mounted on articulated wristR
    this.wristR.position.y = -0.295;
    this.foreR.add(this.wristR);

    const butt = new THREE.Mesh(G.buttCap, this.frameMat);
    butt.position.y = -0.01;
    const handle = new THREE.Mesh(G.handle, grip);
    handle.position.y = -0.095;
    const cone = new THREE.Mesh(G.coneTap, this.frameMat);
    cone.position.y = -0.195;
    const shaft = new THREE.Mesh(G.shaft, this.shaftMat);
    shaft.position.y = -0.32;
    const throatL = new THREE.Mesh(G.throatBar, this.frameMat);
    throatL.position.set(-0.022, -0.445, 0);
    throatL.rotation.z = 0.38;
    const throatR = new THREE.Mesh(G.throatBar, this.frameMat);
    throatR.position.set(0.022, -0.445, 0);
    throatR.rotation.z = -0.38;

    const headFrame = new THREE.Group();
    headFrame.position.y = -0.595;
    const ring = new THREE.Mesh(G.ring, this.frameMat);
    ring.scale.set(1, 1.28, 1);
    const sheen = new THREE.Mesh(G.sheen, this.stringSheenMat);
    sheen.scale.set(1, 1.28, 1);
    const strings = new THREE.LineSegments(STRING_GRID_GEO, this.stringLineMat);
    headFrame.add(ring, sheen, strings);

    this.racket.add(butt, handle, cone, shaft, throatL, throatR, headFrame);
    this.wristR.add(this.racket);
  }

  setLook(look: Look, idx: number) {
    const key = JSON.stringify(look) + idx;
    if (key === this.lookKey) return;
    this.lookKey = key;
    const col = COLORS[look.color % COLORS.length];
    const c = new THREE.Color(col);
    const dark = c.clone().multiplyScalar(0.25);
    this.mats.shirt.color.copy(c);
    this.mats.shorts.color.set(look.outfit === 3 ? '#15151c' : '#' + dark.getHexString());
    this.mats.skin.color.set(SKINS[(idx + look.color) % SKINS.length]);
    this.mats.hair.color.set(HAIR[(idx * 2 + look.color) % HAIR.length]);
    this.stripe.visible = look.outfit === 1;
    this.band.visible = look.outfit === 3 || look.outfit === 1;
    this.hairTail.visible = (idx + look.outfit) % 2 === 1;
    this.mats.trim.color.set(look.outfit === 1 ? '#ffffff' : '#ffd23f');
    const armColor =
      look.outfit === 2 ? new THREE.Color(this.mats.skin.color) : look.outfit === 3 ? new THREE.Color('#15151c') : c;
    for (const m of this.sleeveMats) m.color.copy(armColor);
    const r = RACKETS[look.racket % RACKETS.length];
    this.frameMat.color.set(r.frame);
    this.stringLineMat.color.set(r.string);
    this.stringSheenMat.color.set(r.string);
  }

  private aimDir(p: SimPlayer, sh: ShuttleState, out: THREE.Vector3) {
    const yaw = this.root.rotation.y;
    const dx = sh.x - p.x;
    const dz = sh.z - p.z;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const lx = dx * c - dz * s - 0.26;
    const lz = dx * s + dz * c;
    const ly = sh.y - (this.hipY + 0.56 + p.y);
    return out.set(lx, ly, lz).normalize();
  }

  update(p: SimPlayer, sh: ShuttleState, dt: number, time: number) {
    this.t += dt;
    const r = this.root;
    r.position.set(p.x, 0, p.z);
    r.rotation.y = (p.side === 1 ? 0 : Math.PI) + p.aimLook * -0.6;

    // Detect landing from jump for crisp knee absorption
    if (p.grounded && !this.prevGrounded) {
      this.landSquash = 0.14;
    }
    this.prevGrounded = p.grounded;
    this.landSquash = Math.max(0, this.landSquash - dt * 0.65);

    const yaw = r.rotation.y;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const lvx = p.vx * c - p.vz * s;
    const lvz = p.vx * s + p.vz * c;
    const speed = Math.hypot(p.vx, p.vz);
    this.runPh += dt * (3.4 + speed * 1.85);
    const sw = p.swing;
    const airborne = !p.grounded;

    // Periodic natural eye blink
    const bc = (this.t * 0.31) % 1;
    const blink = bc > 0.96 ? 0.12 : 1;
    this.eyeL.scale.y = blink;
    this.eyeR.scale.y = blink;

    // Split-step athletic ready bounce when awaiting rally shot
    const readyHop =
      p.grounded && speed < 0.7 && !sw && p.mood !== 'win' && p.mood !== 'lose' && sh.active
        ? Math.abs(Math.sin(this.t * 5.8)) * 0.032
        : 0;

    let crouch = 0.075 + Math.min(0.09, speed * 0.015) + this.landSquash;
    let spinePitch = -Math.max(0, -lvz) * 0.045 + Math.max(0, lvz) * 0.02 - this.landSquash * 0.5;
    let spineRoll = -lvx * 0.032;
    let spineYaw = 0;
    let dirTargetR = READY.clone();
    let dirTargetL = V(-0.32, -0.45, -0.78);
    let elbowBendR = 0.42;
    let elbowBendL = 0.52;
    let armLerp = 15;
    let bounce = readyHop;
    let wristSnap = 0;

    if (p.mood === 'win') {
      bounce = Math.abs(Math.sin(time * 6.5)) * 0.2;
      dirTargetR = V(0.26, 1, 0.08);
      dirTargetL = V(-0.26, 1, 0.08);
      elbowBendR = 0.25;
      elbowBendL = 0.25;
      crouch = 0.04;
      spinePitch = 0.08;
    } else if (p.mood === 'lose') {
      spinePitch = -0.36;
      crouch = 0.14;
      dirTargetR = V(0.12, -1, 0.1);
      dirTargetL = V(-0.12, -1, 0.1);
      elbowBendR = 0.15;
      elbowBendL = 0.15;
      this.dirR.lerp(dirTargetR, 0.06);
    } else {
      if (speed > 0.5) {
        const pump = Math.sin(this.runPh) * 0.72 * Math.min(1, speed / 4);
        dirTargetL = V(-0.32, -0.75, pump);
        elbowBendL = 0.55 + Math.max(0, -pump) * 0.45;
      }
      if (speed > 2.8) {
        dirTargetR = V(0.26, 0.12 - Math.min(0.42, speed * 0.045), -0.88 + Math.sin(this.runPh + Math.PI) * 0.24);
        elbowBendR = 0.58;
      }
    }

    const lunging = p.lunge || !!(sw && sw.lunge);
    if (lunging) {
      crouch = 0.3;
      spinePitch = -0.38;
      // Non-racket left arm extends back for counterbalance during deep lunge
      if (!sw) dirTargetL = V(-0.72, 0.15, 0.65);
      elbowBendL = 0.18;
    }
    if (airborne) {
      crouch = 0.02;
      if (!sw) {
        dirTargetR = V(0.32, 0.92, 0.55);
        dirTargetL = V(-0.35, 0.84, -0.38);
        elbowBendR = 0.65;
        elbowBendL = 0.45;
      }
    }

    if (sw) {
      const pose = POSES[sw.anim];
      const u = sw.t / sw.contactT;
      const aim = this.aimDir(p, sh, this.tmp);
      const hitDir = aim.clone();
      if (!(sh.active || sh.held) || hitDir.lengthSq() < 0.5) {
        hitDir.copy(pose.follow).lerp(pose.wind, 0.3).normalize();
      }
      if (u < 0.52) {
        // Trophy coil / anticipation
        const kCoil = ease(u / 0.52);
        dirTargetR = READY.clone().lerp(pose.wind, kCoil).normalize();
        elbowBendR = 0.42 + kCoil * 0.72;
        wristSnap = -pose.snap * 0.45 * kCoil;
      } else if (u < 1) {
        // Explosive strike snap to contact point
        const kSnap = 1 - Math.pow(1 - (u - 0.52) / 0.48, 3);
        dirTargetR = pose.wind.clone().lerp(hitDir, kSnap).normalize();
        elbowBendR = 1.14 * (1 - kSnap) + 0.12;
        wristSnap = -pose.snap * 0.45 * (1 - kSnap) + pose.snap * 0.68 * kSnap;
      } else {
        // Follow-through with slight overshoot
        const fRaw = ((sw.t - sw.contactT) / Math.max(0.05, sw.dur - sw.contactT)) * 1.35;
        const f = ease(fRaw);
        dirTargetR = hitDir.clone().lerp(pose.follow, f).normalize();
        elbowBendR = 0.12 + f * 0.48;
        wristSnap = pose.snap * (0.68 + 0.25 * Math.sin(Math.min(1, fRaw) * Math.PI));
      }
      armLerp = 42;
      const tw = u < 1 ? -ease(u) * pose.twist : -pose.twist + ease((sw.t - sw.contactT) / 0.24) * pose.twist * 2.05;
      spineYaw = tw * 0.64;
      if (sw.anim === 'overhead' || sw.anim === 'jump') {
        // Non-racket sight-arm points up at shuttle during trophy coil, then tucks into ribs on smash!
        dirTargetL = u < 0.85 ? V(-0.28, 0.94, -0.42) : V(-0.68, -0.25, -0.52);
        elbowBendL = u < 0.85 ? 0.22 : 0.85;
        spinePitch += u < 0.85 ? 0.28 * ease(u / 0.85) : -0.34;
      }
      if (sw.anim === 'serve') {
        dirTargetL = u < 0.9 ? V(-0.12, 0.48, -0.88) : V(-0.35, -0.2, -0.65);
        elbowBendL = 0.48;
        crouch = 0.09;
      }
    }

    // Arm quaternion + elbow flexion + wrist pronation snap
    const kArm = 1 - Math.exp(-armLerp * dt);
    if (p.mood !== 'lose') this.dirR.lerp(dirTargetR, kArm).normalize();
    this.dirL.lerp(dirTargetL, 1 - Math.exp(-15 * dt)).normalize();

    this.q.setFromUnitVectors(DOWN, this.dirR);
    this.armR.quaternion.copy(this.q);
    this.foreR.rotation.set(elbowBendR * 0.55, 0, 0);

    this.q.setFromUnitVectors(DOWN, this.dirL);
    this.armL.quaternion.copy(this.q);
    this.foreL.rotation.set(elbowBendL * 0.55, 0, 0);

    const pitchR = Math.atan2(-this.dirR.z, -this.dirR.y);
    this.wristR.rotation.set(-pitchR * 0.48 + wristSnap, wristSnap * 0.35, 0);

    // Spine lean & counter-twist
    this.lean.x += (spinePitch - this.lean.x) * Math.min(1, dt * 10);
    this.lean.y += (spineRoll - this.lean.y) * Math.min(1, dt * 10);
    this.spine.rotation.set(this.lean.x, spineYaw, this.lean.y);

    // Shuttle-tracking Head & Dynamic Ponytail Whip
    let targetHeadYaw = -spineYaw * 0.55;
    let targetHeadPitch = -this.lean.x * 0.55;
    if ((sh.active || sh.held) && p.mood !== 'lose') {
      const aim = this.aimDir(p, sh, this.tmp);
      targetHeadYaw += clamp(Math.atan2(-aim.x, -aim.z) * 0.65, -0.52, 0.52);
      targetHeadPitch += clamp(Math.asin(clamp(aim.y, -0.95, 0.95)) * 0.58, -0.35, 0.52);
    } else if (p.mood === 'lose') {
      targetHeadPitch = -0.38;
    }
    this.headRot.x += (targetHeadPitch - this.headRot.x) * Math.min(1, dt * 11);
    this.headRot.y += (targetHeadYaw - this.headRot.y) * Math.min(1, dt * 11);
    this.headG.rotation.set(this.headRot.x, this.headRot.y, 0);
    this.hairTail.rotation.x = Math.min(0.65, speed * 0.08 + (airborne ? 0.35 : 0)) + Math.sin(this.runPh * 2) * 0.08;
    this.hairTail.rotation.z = -lvx * 0.06;

    // Articulated Hip / Thigh / Knee / Ankle Footwork (NO leg squash scaling!)
    const breathe = Math.sin(this.t * 2.4) * 0.007;
    const strideBounce = p.grounded && !lunging ? Math.abs(Math.sin(this.runPh)) * Math.min(0.045, speed * 0.008) : 0;
    const targetHip = 0.88 - crouch + breathe;
    this.hipY += (targetHip - this.hipY) * Math.min(1, dt * 16);
    this.hips.position.y = this.hipY + p.y + bounce + strideBounce;

    const stanceWide = 0.11 + Math.min(0.14, Math.abs(lvx) * 0.026);
    if (lunging) {
      // Deep badminton right-leg lunge: right thigh forward + 95° knee bend, left leg trailing low
      this.legR.rotation.set(1.08, 0, -0.14);
      this.shinR.rotation.set(-1.12, 0, 0);
      this.ankleR.rotation.set(0.06, 0, 0);

      this.legL.rotation.set(-0.74, 0, 0.18);
      this.shinL.rotation.set(-0.28, 0, 0);
      this.ankleL.rotation.set(0.55, 0, 0);
      this.hips.rotation.y = 0.24;
    } else if (airborne) {
      // Airborne scissor-kick choreography on jump smash!
      const u = sw ? sw.t / sw.contactT : 0.4;
      const scissor = sw && sw.anim === 'jump' ? (u < 0.72 ? -0.55 : 0.62) : 0.22;
      this.legR.rotation.set(scissor, 0, -0.1);
      this.shinR.rotation.set(-0.75, 0, 0);
      this.ankleR.rotation.set(0.32, 0, 0);

      this.legL.rotation.set(-scissor * 0.85 - 0.18, 0, 0.1);
      this.shinL.rotation.set(-0.68, 0, 0);
      this.ankleL.rotation.set(0.32, 0, 0);
      this.hips.rotation.y = -scissor * 0.25;
    } else {
      // Grounded athletic crouch + articulated run / lateral chasse stride
      const legAmp = p.mood === 'win' ? 0 : Math.min(0.88, speed * 0.16);
      const sL = Math.sin(this.runPh) * legAmp;
      const sR = -sL;
      const baseKnee = crouch * 2.35;
      const swingKneeL = Math.max(0, -Math.cos(this.runPh)) * legAmp * 0.85;
      const swingKneeR = Math.max(0, Math.cos(this.runPh)) * legAmp * 0.85;
      const kL = baseKnee + swingKneeL;
      const kR = baseKnee + swingKneeR;
      const thL = sL + baseKnee * 0.52;
      const thR = sR + baseKnee * 0.52;

      this.legL.rotation.set(thL, 0, stanceWide);
      this.shinL.rotation.set(-kL, 0, 0);
      this.ankleL.rotation.set(kL - thL, 0, -stanceWide * 0.6);

      this.legR.rotation.set(thR, 0, -stanceWide);
      this.shinR.rotation.set(-kR, 0, 0);
      this.ankleR.rotation.set(kR - thR, 0, stanceWide * 0.6);
      this.hips.rotation.y = -sL * 0.14;
    }

    this.bobTime = this.t;
  }
}
