import * as THREE from 'three';
import { FX_COLORS, SKIN_TONES, type Look } from '../constants';
import type { Player, Mode } from '../sim';
import { radialTexture } from './fx';

interface Pose {
  tw: number;
  rx: number;
  rz: number;
  lx: number;
  lz: number;
  lean: number;
  wrist?: number;
}
const READY: Pose = { tw: 0, rx: -0.55, rz: -0.35, lx: -0.55, lz: 0.35, lean: 0.12, wrist: 0 };
const P = (tw: number, rx: number, rz: number, lx: number, lz: number, lean: number, wrist = 0): Pose => ({ tw, rx, rz, lx, lz, lean, wrist });
const KF: Record<Mode, [number, Pose][]> = {
  fh: [[0, READY], [0.12, P(-0.88, 0.52, -1.22, -1.2, 0.9, 0.1, -0.35)], [0.22, P(0.38, -1.28, -0.45, -0.6, 1.3, 0.22, 0.28)], [0.42, P(1.04, -1.52, 0.88, -0.3, 0.9, 0.16, 0.5)], [1, READY]],
  bh: [[0, READY], [0.12, P(0.92, -0.52, 0.98, -0.5, 0.25, 0.1, 0.32)], [0.22, P(-0.28, -1.28, -0.1, -0.7, 0.2, 0.22, -0.25)], [0.42, P(-1.08, -1.02, -1.32, -0.6, 0.3, 0.16, -0.45)], [1, READY]],
  volley: [[0, READY], [0.1, P(-0.26, -0.5, -0.72, -0.8, 0.5, 0.16, -0.15)], [0.22, P(0.18, -1.38, -0.2, -0.8, 0.6, 0.26, 0.2)], [0.45, P(0.22, -1.1, -0.15, -0.7, 0.5, 0.2, 0.1)], [1, READY]],
  smash: [[0, READY], [0.12, P(-0.58, -2.45, -0.5, -2.7, 0.4, -0.12, -0.4)], [0.24, P(0.24, -3.02, -0.15, -1.6, 0.6, 0.18, 0.45)], [0.45, P(0.52, -0.98, 0.1, -0.6, 0.6, 0.56, 0.65)], [1, READY]],
  serve: [[0, P(0, -0.5, -0.9, -2.9, 0.15, -0.12, -0.2)], [0.1, P(-0.42, 1.12, -1.1, -2.9, 0.15, -0.22, -0.45)], [0.19, P(0.22, -3.02, -0.2, -1.4, 0.6, 0.12, 0.4)], [0.42, P(0.52, -0.9, 0.1, -0.6, 0.6, 0.56, 0.6)], [1, READY]],
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
function samplePose(kind: Mode, u: number): Pose {
  const k = KF[kind];
  for (let i = 1; i < k.length; i++) {
    if (u <= k[i][0]) {
      const [u0, a] = k[i - 1];
      const [u1, b] = k[i];
      const t = ease((u - u0) / (u1 - u0));
      return {
        tw: lerp(a.tw, b.tw, t),
        rx: lerp(a.rx, b.rx, t),
        rz: lerp(a.rz, b.rz, t),
        lx: lerp(a.lx, b.lx, t),
        lz: lerp(a.lz, b.lz, t),
        lean: lerp(a.lean, b.lean, t),
        wrist: lerp(a.wrist ?? 0, b.wrist ?? 0, t),
      };
    }
  }
  return READY;
}

const geoCache = {
  limb: new THREE.CapsuleGeometry(0.075, 0.46, 3, 8),
  sock: new THREE.CylinderGeometry(0.078, 0.07, 0.22, 10),
  arm: new THREE.CapsuleGeometry(0.06, 0.44, 3, 8),
  wristband: new THREE.CylinderGeometry(0.068, 0.068, 0.08, 10),
  torso: new THREE.CapsuleGeometry(0.25, 0.36, 4, 12),
  neck: new THREE.CylinderGeometry(0.075, 0.085, 0.14, 8),
  collar: new THREE.TorusGeometry(0.14, 0.028, 6, 14),
  stripe: new THREE.BoxGeometry(0.44, 0.07, 0.51),
  head: new THREE.SphereGeometry(0.2, 16, 12),
  hairTuft: new THREE.ConeGeometry(0.07, 0.16, 6),
  shoe: new THREE.SphereGeometry(0.1, 10, 8),
  sole: new THREE.BoxGeometry(0.19, 0.04, 0.3),
  shorts: new THREE.CylinderGeometry(0.27, 0.3, 0.3, 12),
  cap: new THREE.SphereGeometry(0.215, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
  visor: new THREE.BoxGeometry(0.34, 0.025, 0.2),
  band: new THREE.TorusGeometry(0.205, 0.028, 6, 18),
  handle: new THREE.CylinderGeometry(0.026, 0.031, 0.26, 8),
  buttCap: new THREE.CylinderGeometry(0.036, 0.034, 0.035, 8),
  strut: new THREE.CylinderGeometry(0.013, 0.016, 0.2, 6),
  bridge: new THREE.BoxGeometry(0.15, 0.018, 0.022),
  powerBar: new THREE.BoxGeometry(0.26, 0.022, 0.028),
  hexCore: new THREE.OctahedronGeometry(0.042, 0),
  frame: new THREE.TorusGeometry(0.17, 0.018, 8, 26),
  bumper: new THREE.TorusGeometry(0.175, 0.021, 6, 16, Math.PI * 0.8),
  strings: new THREE.CircleGeometry(0.16, 20),
  hand: new THREE.SphereGeometry(0.065, 8, 6),
};

let stringTex: THREE.Texture | null = null;
function getStringTexture(): THREE.Texture {
  if (stringTex) return stringTex;
  if (typeof document === 'undefined') {
    const dt = new THREE.DataTexture(new Uint8Array([255, 255, 255, 120]), 1, 1);
    dt.needsUpdate = true;
    stringTex = dt;
    return dt;
  }
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(255,255,255,0.68)';
  g.lineWidth = 1.6;
  for (let i = 8; i < 128; i += 10) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  stringTex = t;
  return t;
}

const tagCache = new Map<string, THREE.Texture>();
function tagTexture(text: string, color: number): THREE.Texture {
  const key = text + color;
  let t = tagCache.get(key);
  if (t) return t;
  if (typeof document === 'undefined') {
    const dt = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    dt.needsUpdate = true;
    tagCache.set(key, dt);
    return dt;
  }
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(8,10,24,0.72)';
  g.beginPath();
  g.roundRect(8, 8, 240, 48, 24);
  g.fill();
  g.strokeStyle = '#' + color.toString(16).padStart(6, '0');
  g.lineWidth = 4;
  g.stroke();
  g.fillStyle = '#fff';
  g.font = 'bold 28px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text.slice(0, 12).toUpperCase(), 128, 34);
  const ct = new THREE.CanvasTexture(c);
  ct.colorSpace = THREE.SRGBColorSpace;
  tagCache.set(key, ct);
  return ct;
}

export function buildRacketWeapon(look: Look): THREE.Group {
  const g = new THREE.Group();
  const model = (look.racketModel ?? 0) % 5;
  const rc = new THREE.MeshStandardMaterial({
    color: look.racket,
    roughness: model === 4 ? 0.2 : 0.34,
    metalness: model === 4 ? 0.65 : 0.28,
  });
  const accentHex = model === 1 ? 0xffbe0b : model === 2 ? 0x4dff7a : model === 3 ? 0x4de1ff : model === 4 ? 0xff3ea5 : 0x1b1b24;
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.35,
    metalness: 0.35,
    emissive: model === 4 ? 0x40fff0 : 0x000000,
    emissiveIntensity: model === 4 ? 0.65 : 0,
  });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x191a24, roughness: 0.88 });

  // Grip + butt cap
  const hdl = new THREE.Mesh(geoCache.handle, gripMat);
  hdl.position.set(0, 0.11, 0);
  hdl.castShadow = true;
  const cap = new THREE.Mesh(geoCache.buttCap, accentMat);
  cap.position.set(0, -0.01, 0);
  g.add(hdl, cap);

  // V-throat twin struts
  for (const sx of [-1, 1]) {
    const strut = new THREE.Mesh(geoCache.strut, rc);
    strut.position.set(sx * 0.055, 0.29, 0);
    strut.rotation.z = sx * -0.34;
    strut.castShadow = true;
    g.add(strut);
  }
  const bridge = new THREE.Mesh(geoCache.bridge, accentMat);
  bridge.position.set(0, 0.33, 0);
  g.add(bridge);

  // Hoop + stringbed
  const hoopScaleX = model === 1 ? 1.12 : model === 3 ? 0.94 : 1.0;
  const hoopScaleY = model === 1 ? 1.34 : model === 2 ? 1.33 : 1.28;
  const fr = new THREE.Mesh(geoCache.frame, rc);
  fr.position.set(0, 0.54, 0);
  fr.scale.set(hoopScaleX, hoopScaleY, 1);
  fr.castShadow = true;

  const bmp = new THREE.Mesh(geoCache.bumper, accentMat);
  bmp.position.set(0, 0.54, 0);
  bmp.rotation.z = Math.PI * 0.1;
  bmp.scale.set(hoopScaleX, hoopScaleY, 1);

  const st = new THREE.Mesh(
    geoCache.strings,
    new THREE.MeshBasicMaterial({ map: getStringTexture(), transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
  );
  st.position.set(0, 0.54, 0);
  st.scale.set(hoopScaleX, hoopScaleY, 1);
  g.add(fr, bmp, st);

  // Model-specific weapon architecture
  if (model === 1) {
    // Titan Hammer weighted stabilizer crownbar
    const pb = new THREE.Mesh(geoCache.powerBar, accentMat);
    pb.position.set(0, 0.68, 0);
    g.add(pb);
  } else if (model === 2) {
    // Viper Spin aero throat fins
    for (const sx of [-1, 1]) {
      const fin = new THREE.Mesh(geoCache.bridge, accentMat);
      fin.scale.set(0.45, 2.2, 1.1);
      fin.position.set(sx * 0.12, 0.38, 0);
      fin.rotation.z = sx * 0.5;
      g.add(fin);
    }
  } else if (model === 3) {
    // Feather Reflex twin central stabilizers
    for (const sx of [-0.028, 0.028]) {
      const shaft = new THREE.Mesh(geoCache.strut, accentMat);
      shaft.scale.set(0.6, 0.65, 0.6);
      shaft.position.set(sx, 0.28, 0);
      g.add(shaft);
    }
  } else if (model === 4) {
    // Aether Hex-Core levitating energy crystal in throat
    const core = new THREE.Mesh(geoCache.hexCore, new THREE.MeshBasicMaterial({ color: 0x40fff0 }));
    core.position.set(0, 0.29, 0);
    core.name = 'hexCore';
    g.add(core);
  }

  return g;
}

export class Character {
  readonly root = new THREE.Group();
  private body = new THREE.Group(); // lean / bob
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private armR = new THREE.Group();
  private armL = new THREE.Group();
  private legR = new THREE.Group();
  private legL = new THREE.Group();
  private rackets: THREE.Group;
  private glow: THREE.Sprite;
  private tag: THREE.Sprite;
  private dynamic: THREE.Object3D[] = [];
  private ph = Math.random() * 6;
  private flashV = 0;
  private flashColor = 0xffffff;
  private blend = 0;
  lookKey = '';

  constructor(look: Look, name: string, tagColor: number, showTag: boolean) {
    this.rackets = new THREE.Group();
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture(0, true), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    this.glow.scale.set(0.9, 0.9, 1);
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTexture(name, tagColor), transparent: true, depthWrite: false, depthTest: false }));
    this.tag.scale.set(1.5, 0.375, 1);
    this.tag.position.y = 2.35;
    this.tag.renderOrder = 10;
    this.tag.visible = showTag;
    this.build(look);
  }

  private build(look: Look) {
    for (const o of this.dynamic) this.root.remove(o);
    this.root.clear();
    this.body = new THREE.Group();
    this.torso = new THREE.Group();
    this.head = new THREE.Group();
    this.armR = new THREE.Group();
    this.armL = new THREE.Group();
    this.legR = new THREE.Group();
    this.legL = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: SKIN_TONES[look.skin % SKIN_TONES.length], roughness: 0.65 });
    const shirt = new THREE.MeshStandardMaterial({ color: look.color, roughness: 0.52 });
    const dark = new THREE.MeshStandardMaterial({ color: new THREE.Color(look.color).multiplyScalar(0.42), roughness: 0.58 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf4f6ff, roughness: 0.48 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x261a16, roughness: 0.8 });
    const shortsMat = look.outfit === 2 ? dark : white;
    const m = (g: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
      const me = new THREE.Mesh(g, mat);
      me.position.set(x, y, z);
      me.castShadow = true;
      return me;
    };
    // legs + socks + athletic sneakers with sole trim
    for (const [leg, sx] of [[this.legR, -0.12], [this.legL, 0.12]] as const) {
      leg.position.set(sx, 0.92, 0);
      leg.add(m(geoCache.limb, skin, 0, -0.38, 0));
      leg.add(m(geoCache.sock, white, 0, -0.68, 0));
      leg.add(m(geoCache.shoe, white, 0, -0.84, 0.05)).scale.set(1, 0.8, 1.5);
      leg.add(m(geoCache.sole, shirt, 0, -0.9, 0.05));
      this.body.add(leg);
    }
    this.body.add(m(geoCache.shorts, shortsMat, 0, 0.95, 0));
    // torso + chest stripe + collar + neck
    this.torso.position.set(0, 0.98, 0);
    this.torso.add(m(geoCache.torso, shirt, 0, 0.36, 0));
    const stripe = m(geoCache.stripe, white, 0, 0.44, 0);
    stripe.scale.set(1, 1, 0.96);
    this.torso.add(stripe);
    const col = m(geoCache.collar, white, 0, 0.72, 0);
    col.rotation.x = Math.PI / 2;
    this.torso.add(col);
    this.torso.add(m(geoCache.neck, skin, 0, 0.78, 0));
    this.body.add(this.torso);

    // head + hair tufts + headgear
    this.head.add(m(geoCache.head, skin));
    for (const hx of [-0.07, 0, 0.07]) {
      const tuft = m(geoCache.hairTuft, hairMat, hx, 0.14, 0.14);
      tuft.rotation.x = 0.65;
      this.head.add(tuft);
    }
    if (look.outfit === 0) {
      const cap = m(geoCache.cap, dark, 0, 0.03, 0);
      cap.rotation.x = -0.12;
      this.head.add(cap);
      this.head.add(m(geoCache.visor, dark, 0, 0.05, 0.2));
    } else if (look.outfit === 1) {
      this.head.add(m(geoCache.visor, white, 0, 0.1, 0.18));
      const band = m(geoCache.band, white, 0, 0.1, 0);
      band.rotation.x = Math.PI / 2;
      this.head.add(band);
    } else {
      const band = m(geoCache.band, shirt, 0, 0.09, 0);
      band.rotation.x = Math.PI / 2;
      this.head.add(band);
    }
    // eyes
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x151a2a });
    for (const ex of [-0.07, 0.07]) {
      const eye = new THREE.Mesh(geoCache.hand, eyeMat);
      eye.scale.setScalar(0.35);
      eye.position.set(ex, 0.02, 0.18);
      this.head.add(eye);
    }
    this.torso.add(this.head);
    this.head.position.set(0, 0.93, 0);

    // arms + wristbands
    const sleeve = look.outfit === 1 ? skin : shirt;
    for (const [arm, sx] of [[this.armR, -0.34], [this.armL, 0.34]] as const) {
      arm.position.set(sx, 0.72, 0);
      arm.add(m(geoCache.arm, look.outfit === 2 ? shirt : sleeve, 0, -0.22, 0));
      const forearm = m(geoCache.arm, look.outfit === 2 ? shirt : skin, 0, -0.45, 0);
      forearm.scale.set(0.9, 0.4, 0.9);
      arm.add(forearm);
      arm.add(m(geoCache.wristband, white, 0, -0.54, 0));
      arm.add(m(geoCache.hand, skin, 0, -0.62, 0));
      this.torso.add(arm);
    }

    // Signature 3D Racket Weapon on right hand
    this.rackets = buildRacketWeapon(look);
    this.rackets.position.set(0, -0.62, 0);
    this.rackets.rotation.x = 1.25;
    this.glow.position.set(0, 0.54, 0);
    this.rackets.add(this.glow);
    this.armR.add(this.rackets);
    this.body.add(this.tag);
    this.root.add(this.body);
    this.tag.position.set(0, 2.42, 0);
    this.lookKey = JSON.stringify(look);
  }

  setLook(look: Look) {
    const k = JSON.stringify(look);
    if (k !== this.lookKey) this.build(look);
  }
  setTagVisible(v: boolean) {
    this.tag.visible = v;
  }
  flash(color: number, strength: number) {
    this.flashColor = color;
    this.flashV = strength;
  }

  update(p: Player, dt: number, t: number, ballX: number, ballZ: number, look: Look) {
    this.root.position.set(p.x, 0, p.z);
    this.root.rotation.y = p.yaw;
    const cy = Math.cos(p.yaw);
    const sy = Math.sin(p.yaw);
    const lvx = p.vx * cy - p.vz * sy;
    const lvz = p.vx * sy + p.vz * cy;
    const s = Math.hypot(lvx, lvz);
    const fwd = s > 0.2 ? lvz / s : 0;
    const side = s > 0.2 ? lvx / s : 0;
    this.ph += dt * (2.5 + s * 1.25);
    const run = Math.min(1, s / 6.5);
    const amp = Math.min(1.0, s * 0.115);
    const sw = Math.sin(this.ph);
    const splitStep = (1 - run) * Math.abs(Math.sin(t * 3.8 + this.ph * 0.2)) * 0.025;
    const dashStretch = p.dashT > 0 ? 0.26 : 0;
    let pose: Pose = { ...READY, lean: READY.lean + run * 0.18 + (p.sprinting ? 0.15 : 0) + dashStretch };
    // locomotion arms
    pose.lx += sw * amp * 0.5 * run;
    pose.rx += -sw * amp * 0.35 * run;

    let yOff = Math.abs(sw) * 0.06 * run + splitStep;
    let headDown = 0;
    let crouch = 0.05 * (1 - run);
    if (p.pose === 'win') {
      const b = Math.abs(Math.sin(t * 6 + this.ph));
      pose = P(Math.sin(t * 3) * 0.3, -2.9, -0.45, -2.9, 0.45, -0.1, 0.2);
      yOff = b * 0.28;
      crouch = 0;
    } else if (p.pose === 'lose') {
      pose = P(0, 0.1, -0.12, 0.1, 0.12, 0.5, 0);
      headDown = 0.55;
      yOff = 0;
      crouch = 0.1;
    } else if (p.swing) {
      const sk = p.swing.kind;
      const u = p.swing.t / p.swing.dur;
      this.blend = Math.min(1, this.blend + dt * 14);
      const sp = samplePose(sk, u);
      const w = (u > 0.72 ? 1 - ease((u - 0.72) / 0.28) : 1) * this.blend;
      pose = {
        tw: lerp(pose.tw, sp.tw, w),
        rx: lerp(pose.rx, sp.rx, w),
        rz: lerp(pose.rz, sp.rz, w),
        lx: lerp(pose.lx, sp.lx, w),
        lz: lerp(pose.lz, sp.lz, w),
        lean: lerp(pose.lean, sp.lean, w),
        wrist: lerp(0, sp.wrist ?? 0, w),
      };
      if (sk === 'serve') yOff += Math.max(0, Math.sin(Math.min(1, u * 1.6) * Math.PI)) * 0.25;
      (this.glow.material as THREE.SpriteMaterial).opacity = Math.max((this.glow.material as THREE.SpriteMaterial).opacity, u > 0.1 && u < 0.45 ? 0.55 : 0);
    } else {
      this.blend = Math.max(0, this.blend - dt * 6);
    }
    if (!p.swing && p.pose === 'play') {
      if (p.tossing) pose = samplePose('serve', 0);
    }
    const turn = p.turn;
    this.body.rotation.z = -side * run * 0.16 * (p.sprinting ? 1.2 : 1) + turn * 0.12;
    this.body.rotation.x = 0 + turn * -0.18;
    const air = Math.min(1, p.y * 2.5);
    this.root.position.y = p.y + yOff;
    this.torso.rotation.y = pose.tw;
    this.torso.rotation.x = pose.lean - crouch * 0.4;
    this.armR.rotation.set(pose.rx, 0, pose.rz);
    this.armL.rotation.set(pose.lx, 0, pose.lz);
    this.rackets.rotation.x = 1.25 + (pose.wrist ?? 0);

    // Rotate Aether Hex-Core crystal if equipped
    const hexCore = this.rackets.getObjectByName('hexCore');
    if (hexCore) hexCore.rotation.y = t * 4.5;

    // legs
    const crouchLeg = crouch * 0.6;
    this.legR.rotation.set(sw * amp * fwd - crouchLeg - air * 0.5, 0, sw * amp * side * 0.9 - 0.06 * (1 - run));
    this.legL.rotation.set(-sw * amp * fwd - crouchLeg + air * 0.3, 0, -sw * amp * side * 0.9 + 0.06 * (1 - run));
    // head tracks the ball
    const dx = ballX - p.x;
    const dz = ballZ - p.z;
    let ang = Math.atan2(dx, dz) - p.yaw - pose.tw;
    while (ang > Math.PI) ang -= Math.PI * 2;
    while (ang < -Math.PI) ang += Math.PI * 2;
    this.head.rotation.y = Math.max(-1, Math.min(1, ang)) * 0.8;
    this.head.rotation.x = headDown;
    // racket glow / fx
    const gm = this.glow.material as THREE.SpriteMaterial;
    this.flashV = Math.max(0, this.flashV - dt * 2.2);
    gm.color.setHex(this.flashV > 0.02 ? this.flashColor : FX_COLORS[look.racketFx] ?? 0xffffff);
    const base = look.racketFx > 0 ? 0.1 : 0;
    gm.opacity = Math.max(base, this.flashV, gm.opacity * (1 - dt * 9));
    this.glow.scale.setScalar(0.7 + this.flashV * 1.2);
  }
  dispose() {
    this.root.removeFromParent();
  }
}
