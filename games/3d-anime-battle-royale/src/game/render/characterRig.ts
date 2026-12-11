import * as THREE from 'three';
import { Look } from '../data/characters';
import { WEAPONS, WeaponInst } from '../data/weapons';
import { Fighter } from '../engine/types';
import { basic, geo, metal, outlineMat, toon } from './materials';
import { buildWeapon } from './weaponModels';

const V = THREE.Vector3;
const L1 = 0.3, L2 = 0.29;

export interface Rig {
  root: THREE.Group;
  body: THREE.Group;
  hips: THREE.Group;
  chest: THREE.Group;
  head: THREE.Group;
  thighL: THREE.Group;
  shinL: THREE.Group;
  thighR: THREE.Group;
  shinR: THREE.Group;
  upL: THREE.Group;
  foreL: THREE.Group;
  upR: THREE.Group;
  foreR: THREE.Group;
  gunPivot: THREE.Group;
  gun: THREE.Group | null;
  gunKey: string;
  muzzle: THREE.Object3D | null;
  chute: THREE.Group;
  packGroup: THREE.Group;
  helmetGroup: THREE.Group;
  helmetShell: THREE.Mesh;
  vestGroup: THREE.Group;
  vestTrim: THREE.Mesh;
  eyeL: THREE.Group;
  eyeR: THREE.Group;
  mouth: THREE.Mesh;
  swayParts: Array<{ obj: THREE.Object3D; bx: number; bz: number; amp: number; ph: number }>;
  lastYaw: number;
  yawVel: number;
  st: {
    crouch: number;
    prone: number;
    aim: number;
    sprint: number;
    air: number;
    dead: number;
    speed: number;
    sit: number;
    fall: number;
    chute: number;
    victory: number;
    blink: number;
    hold: number;
  };
  gearKey: string;
  t: number;
  look: Look;
  twist: number;
}

const sph = (r: number, w = 16, h = 12) => geo(`s${r}|${w}|${h}`, () => new THREE.SphereGeometry(r, w, h));
const bx = (w: number, h: number, d: number) => geo(`b${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
const cy = (rt: number, rb: number, h: number, seg = 12) =>
  geo(`cy${rt}|${rb}|${h}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
const cn = (r: number, h: number, seg = 8) => geo(`cn${r}|${h}|${seg}`, () => new THREE.ConeGeometry(r, h, seg));

function mk(
  parent: THREE.Object3D,
  g: THREE.BufferGeometry,
  m: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  outline = false,
) {
  const me = new THREE.Mesh(g, m);
  me.position.set(x, y, z);
  me.castShadow = true;
  parent.add(me);
  if (outline) {
    const o = new THREE.Mesh(g, outlineMat());
    o.scale.setScalar(1.045);
    me.add(o);
  }
  return me;
}

function lightenHex(hex: string, amt: number): string {
  const c = new THREE.Color(hex);
  c.lerp(new THREE.Color('#ffffff'), amt);
  return '#' + c.getHexString();
}

function buildHair(
  head: THREE.Group,
  look: Look,
  sway: Array<{ obj: THREE.Object3D; bx: number; bz: number; amp: number; ph: number }>,
) {
  const hm = toon(look.hair);
  const hiMat = basic(lightenHex(look.hair, 0.42), { transparent: true, opacity: 0.55 });
  const accMat = toon(look.accent);

  // Full sculpted anime hair dome + nape fullness
  const cap = mk(
    head,
    geo('hcap2', () => new THREE.SphereGeometry(0.194, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.64)),
    hm,
    0,
    0.02,
    -0.012,
    true,
  );
  cap.rotation.x = -0.14;

  // Signature anime "angel-ring" hair sheen arc across front bangs
  const sheen = mk(
    head,
    geo('hsheen', () => new THREE.TorusGeometry(0.168, 0.007, 6, 20, Math.PI * 0.55)),
    hiMat,
    0,
    0.095,
    0.065,
  );
  sheen.rotation.set(1.22, 0, 0.58);
  sheen.castShadow = false;

  const lock = (
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    r = 0.048,
    len = 0.22,
    mat: THREE.Material = hm,
  ) => {
    const c = mk(head, cn(r, len, 7), mat, x, y, z, true);
    c.rotation.set(rx, ry, rz);
    c.scale.set(1, 1, 0.62);
    return c;
  };

  // Cheek-framing side locks common to anime silhouettes
  for (const sx of [-1, 1]) {
    const sl = mk(head, cy(0.036, 0.014, 0.24, 8), hm, sx * 0.168, -0.045, 0.065, true);
    sl.scale.set(0.62, 1, 1.15);
    sl.rotation.set(0.12, 0, sx * 0.08);
    sway.push({ obj: sl, bx: 0.12, bz: sx * 0.08, amp: 0.32, ph: sx * 1.1 });
  }

  switch (look.hairStyle) {
    case 'spiky': {
      // Dynamic layered hero spikes + asymmetric forehead bangs
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + 0.2;
        lock(
          Math.cos(a) * 0.135,
          0.175,
          Math.sin(a) * 0.13 - 0.02,
          Math.sin(a) * 0.88 - 0.1,
          0,
          -Math.cos(a) * 0.88,
          0.056,
          0.27,
        );
      }
      lock(0.02, 0.265, 0.02, -0.15, 0, -0.12, 0.062, 0.31);
      lock(-0.04, 0.245, -0.03, -0.35, 0, 0.22, 0.055, 0.28);
      // Forehead bangs framing eyebrows
      lock(0, 0.115, 0.178, 2.75, 0, 0.05, 0.042, 0.19);
      lock(0.068, 0.12, 0.168, 2.7, 0, -0.26, 0.04, 0.18);
      lock(-0.068, 0.12, 0.168, 2.7, 0, 0.26, 0.04, 0.18);
      // Nape spikes
      lock(0, -0.02, -0.195, -2.2, 0, 0, 0.06, 0.24);
      break;
    }
    case 'long': {
      // Flowing layered waist/back hair + twin long front tresses
      const back = mk(head, cy(0.17, 0.21, 0.56, 12), hm, 0, -0.22, -0.125, true);
      back.scale.set(1.06, 1, 0.45);
      back.rotation.x = 0.12;
      sway.push({ obj: back, bx: 0.12, bz: 0, amp: 0.65, ph: 0.4 });
      for (const sx of [-1, 1]) {
        const frontLock = mk(head, cy(0.034, 0.012, 0.38, 8), hm, sx * 0.155, -0.13, 0.095, true);
        frontLock.rotation.set(0.08, 0, sx * 0.05);
        sway.push({ obj: frontLock, bx: 0.08, bz: sx * 0.05, amp: 0.42, ph: sx * 1.6 });
      }
      lock(0.045, 0.115, 0.176, 2.78, 0, -0.18, 0.044, 0.2);
      lock(-0.055, 0.115, 0.176, 2.78, 0, 0.22, 0.046, 0.21);
      lock(0, 0.12, 0.182, 2.82, 0, 0.04, 0.036, 0.17);
      break;
    }
    case 'flame': {
      const tipMat = toon(lightenHex(look.accent, 0.15), {
        emissive: look.accent,
        emissiveIntensity: 0.25,
      });
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        lock(
          Math.cos(a) * 0.125,
          0.19,
          Math.sin(a) * 0.125,
          Math.sin(a) * 0.52,
          0,
          -Math.cos(a) * 0.52,
          0.068,
          0.35,
          i % 2 === 0 ? hm : tipMat,
        );
      }
      lock(0, 0.3, 0.01, -0.1, 0, 0, 0.078, 0.42, tipMat);
      lock(0.055, 0.125, 0.172, 2.68, 0, -0.2, 0.044, 0.2);
      lock(-0.055, 0.125, 0.172, 2.68, 0, 0.2, 0.044, 0.2);
      break;
    }
    case 'bob': {
      // Sleek cyber-anime angled bob cut with blunt bangs
      const bobShell = mk(
        head,
        geo('hbob', () => new THREE.CylinderGeometry(0.195, 0.212, 0.29, 18, 1, true, -Math.PI * 0.72, Math.PI * 1.44)),
        toon(look.hair, { side: THREE.DoubleSide }),
        0,
        -0.025,
        -0.01,
      );
      bobShell.rotation.y = Math.PI;
      mk(head, bx(0.3, 0.068, 0.048), hm, 0, 0.108, 0.168, true).rotation.x = 0.18;
      for (const sx of [-1, 1]) {
        const chinLock = mk(head, cy(0.042, 0.018, 0.27, 8), hm, sx * 0.165, -0.055, 0.075, true);
        chinLock.rotation.set(0.18, 0, -sx * 0.1);
      }
      break;
    }
    case 'ponytail': {
      // High tied anime ponytail with accent ribbon ring
      const tie = mk(head, geo('htie', () => new THREE.TorusGeometry(0.046, 0.016, 8, 14)), accMat, 0, 0.105, -0.19);
      tie.rotation.x = 0.45;
      const tail = mk(head, cn(0.078, 0.44, 10), hm, 0, -0.06, -0.29, true);
      tail.rotation.x = -2.45;
      sway.push({ obj: tail, bx: -2.45, bz: 0, amp: -0.78, ph: 0.8 });
      lock(0.058, 0.12, 0.174, 2.75, 0, -0.22, 0.042, 0.2);
      lock(-0.058, 0.12, 0.174, 2.75, 0, 0.22, 0.042, 0.2);
      break;
    }
    case 'mohawk': {
      for (let i = 0; i < 6; i++) {
        lock(0, 0.205 - i * 0.012, 0.13 - i * 0.062, -0.18 - i * 0.12, 0, 0, 0.052, 0.29);
      }
      break;
    }
    default: {
      // Swept asymmetric anime fringe
      lock(0.075, 0.118, 0.172, 2.72, 0, -0.38, 0.05, 0.24);
      lock(0.01, 0.12, 0.18, 2.76, 0, -0.24, 0.046, 0.22);
      lock(-0.065, 0.122, 0.17, 2.72, 0, 0.18, 0.04, 0.18);
      break;
    }
  }
}

export function createRig(look: Look): Rig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const hips = new THREE.Group();
  hips.position.y = 0.92;
  body.add(hips);
  const swayParts: Array<{ obj: THREE.Object3D; bx: number; bz: number; amp: number; ph: number }> = [];

  const skin = toon(look.skin);
  const blushMat = basic('#ff8da1', { transparent: true, opacity: 0.26 });
  const top = toon(look.top);
  const bottom = toon(look.bottom);
  const accent = toon(look.accent);
  const vest = toon(look.vest);
  const glove = toon(look.glove);
  const boot = toon(look.boots);
  const darkTrim = toon('#181c26');
  const buckleMetal = metal('#cbd5e1', { roughness: 0.25, metalness: 0.85 });
  const glowMat = look.glow ? basic(look.glow) : null;

  /* ---------------- Pelvis, Coat Flaps & Belt ---------------- */
  mk(hips, cy(0.175, 0.165, 0.17, 14), bottom, 0, 0.015, 0, true).scale.set(1.04, 1, 0.82);
  // Stylized open anime tactical jacket coattails / hip flaps
  for (const sx of [-1, 1]) {
    const flap = mk(hips, bx(0.14, 0.22, 0.19), top, sx * 0.135, -0.02, -0.01, true);
    flap.rotation.z = -sx * 0.12;
    mk(flap, bx(0.142, 0.022, 0.194), accent, sx * 0.01, -0.1, 0);
    swayParts.push({ obj: flap, bx: 0, bz: -sx * 0.12, amp: 0.45, ph: sx * 0.9 });
  }
  // Tactical utility belt + metallic buckle + hip ammo pouches
  mk(hips, cy(0.186, 0.186, 0.048, 14), darkTrim, 0, 0.095, 0).scale.set(1.06, 1, 0.84);
  mk(hips, bx(0.068, 0.054, 0.024), buckleMetal, 0, 0.095, 0.158);
  mk(hips, bx(0.036, 0.03, 0.028), accent, 0, 0.095, 0.162);
  mk(hips, bx(0.065, 0.085, 0.055), darkTrim, -0.175, 0.065, 0.05);
  mk(hips, bx(0.065, 0.085, 0.055), darkTrim, 0.175, 0.065, -0.06);

  /* ---------------- Articulated Legs & High-Top Anime Boots ---------------- */
  const mkLeg = (sx: number) => {
    const thigh = new THREE.Group();
    thigh.position.set(sx * 0.102, -0.02, 0);
    hips.add(thigh);

    // Tapered thigh + hip joint sphere
    mk(thigh, sph(0.084, 12, 10), bottom, 0, -0.02, 0);
    mk(thigh, cy(0.086, 0.068, 0.45, 12), bottom, 0, -0.23, 0, true);
    // Drop-leg strap + right-side pistol holster / left-side mag pouch
    mk(thigh, cy(0.083, 0.081, 0.028, 12), darkTrim, 0, -0.17, 0);
    mk(thigh, bx(0.042, 0.11, 0.075), darkTrim, sx * 0.078, -0.17, 0.015);
    if (glowMat) mk(thigh, bx(0.012, 0.28, 0.012), glowMat, sx * 0.078, -0.23, 0.032);

    const shin = new THREE.Group();
    shin.position.y = -0.45;
    thigh.add(shin);

    // Articulated knee pad
    mk(shin, bx(0.092, 0.095, 0.048), vest, 0, 0.01, 0.058, true);
    mk(shin, bx(0.056, 0.032, 0.054), accent, 0, 0.01, 0.062);
    // Tapered calf
    mk(shin, cy(0.066, 0.05, 0.36, 12), bottom, 0, -0.18, 0, true);
    // High-top anime combat boot: cuff, vamp, toe cap, thick lugged sole & accent strap
    mk(shin, cy(0.064, 0.058, 0.16, 12), boot, 0, -0.29, 0, true);
    mk(shin, bx(0.104, 0.088, 0.195), boot, 0, -0.375, 0.038, true);
    mk(shin, sph(0.052, 10, 8), boot, 0, -0.375, 0.115).scale.set(1, 0.72, 1.05);
    mk(shin, bx(0.112, 0.032, 0.21), darkTrim, 0, -0.415, 0.04); // thick sole
    mk(shin, bx(0.088, 0.026, 0.036), accent, 0, -0.28, 0.056); // boot strap
    mk(shin, bx(0.03, 0.028, 0.04), buckleMetal, 0, -0.28, 0.058);

    return { thigh, shin };
  };
  const lL = mkLeg(-1), lR = mkLeg(1);

  /* ---------------- Spine, Tapered Anime Torso, Jacket Collar & Gear ---------------- */
  const spine = new THREE.Group();
  spine.position.y = 0.05;
  hips.add(spine);
  const chest = new THREE.Group();
  spine.add(chest);

  // V-tapered upper torso + slim waist
  mk(chest, cy(0.205, 0.158, 0.5, 14), top, 0, 0.27, 0, true).scale.set(1.08, 1, 0.76);
  // Popped high anime jacket collar & front lapels
  const collar = mk(
    chest,
    geo('collar', () => new THREE.CylinderGeometry(0.115, 0.102, 0.095, 14, 1, true, Math.PI * 0.22, Math.PI * 1.56)),
    toon(look.top, { side: THREE.DoubleSide }),
    0,
    0.535,
    -0.01,
  );
  collar.rotation.y = Math.PI;
  for (const sx of [-1, 1]) {
    const lapel = mk(chest, bx(0.055, 0.24, 0.022), accent, sx * 0.072, 0.39, 0.145);
    lapel.rotation.z = sx * 0.14;
  }

  // Modular Tactical Vest Group (scales & tints with armor tier L1-L3)
  const vestGroup = new THREE.Group();
  chest.add(vestGroup);
  mk(vestGroup, bx(0.37, 0.34, 0.25), vest, 0, 0.29, 0.012, true);
  // Shoulder harness straps
  for (const sx of [-1, 1]) {
    mk(vestGroup, bx(0.062, 0.12, 0.24), vest, sx * 0.13, 0.46, 0.01);
  }
  // 3 front rifle magazine pouches on plate carrier
  for (const px of [-0.095, 0, 0.095]) {
    mk(vestGroup, bx(0.072, 0.105, 0.045), darkTrim, px, 0.19, 0.15);
  }
  const vestTrim = mk(vestGroup, bx(0.11, 0.075, 0.025), accent, 0, 0.36, 0.145);
  if (glowMat) {
    mk(vestGroup, bx(0.22, 0.012, 0.012), glowMat, 0, 0.275, 0.146);
  }

  // Detailed 3D Tactical Backpack Group (hidden when pack === 0)
  const packGroup = new THREE.Group();
  packGroup.position.set(0, 0.29, -0.21);
  packGroup.visible = false;
  chest.add(packGroup);
  mk(packGroup, bx(0.28, 0.36, 0.16), toon('#3b4638'), 0, 0, 0, true);
  mk(packGroup, bx(0.22, 0.18, 0.065), toon('#2d362b'), 0, -0.06, -0.1);
  mk(packGroup, cy(0.055, 0.055, 0.28, 10), darkTrim, 0, 0.21, -0.01).rotation.z = Math.PI / 2; // top bedroll
  mk(packGroup, bx(0.24, 0.022, 0.17), accent, 0, 0.08, 0);

  /* ---------------- Sculpted Anime Head & Expressive Face ---------------- */
  mk(chest, cy(0.052, 0.062, 0.11, 10), skin, 0, 0.56, 0);
  const head = new THREE.Group();
  head.position.set(0, 0.74, 0);
  chest.add(head);

  // Upper cranium + tapered anime jaw/chin contour
  const cranium = mk(head, sph(0.172, 24, 18), skin, 0, 0.012, 0, true);
  cranium.scale.set(1, 1.03, 0.98);
  const jaw = mk(head, cn(0.142, 0.15, 14), skin, 0, -0.078, 0.024);
  jaw.rotation.x = Math.PI;
  jaw.scale.set(1.02, 1, 0.92);

  // Stylized anime nose bridge + sculpted ears + soft cheek blush
  const nose = mk(head, cn(0.018, 0.042, 6), skin, 0, -0.012, 0.174);
  nose.rotation.x = Math.PI * 0.56;
  for (const sx of [-1, 1]) {
    const ear = mk(head, sph(0.038, 10, 8), skin, sx * 0.17, -0.01, -0.005);
    ear.scale.set(0.45, 1.05, 0.72);
    const blush = mk(head, sph(0.026, 8, 6), blushMat, sx * 0.095, -0.032, 0.148);
    blush.scale.set(1.35, 0.65, 0.25);
    blush.castShadow = false;
  }

  // Multi-layered expressive anime eyes
  const scleraMat = basic('#f8fafc');
  const irisOuter = toon(look.eye, { emissive: look.eye, emissiveIntensity: 0.48 });
  const irisGlow = basic(lightenHex(look.eye, 0.42));
  const pupilMat = basic('#090b14');
  const catchlightMat = basic('#ffffff');
  const lashMat = toon('#11131d');

  const mkEye = (sx: number) => {
    const eg = new THREE.Group();
    eg.position.set(sx * 0.068, 0.022, 0.144);
    eg.rotation.y = sx * 0.12;
    head.add(eg);

    const sclera = new THREE.Mesh(sph(0.041, 14, 12), scleraMat);
    sclera.scale.set(1.04, 1.32, 0.42);
    eg.add(sclera);

    const ir = new THREE.Mesh(sph(0.03, 14, 12), irisOuter);
    ir.position.set(0, -0.003, 0.014);
    ir.scale.set(1, 1.22, 0.48);
    eg.add(ir);

    // Lower luminous anime iris crescent
    const irLow = new THREE.Mesh(sph(0.02, 10, 8), irisGlow);
    irLow.position.set(0, -0.012, 0.024);
    irLow.scale.set(1.05, 0.68, 0.35);
    eg.add(irLow);

    const pu = new THREE.Mesh(sph(0.015, 10, 8), pupilMat);
    pu.position.set(0, -0.002, 0.026);
    pu.scale.set(0.95, 1.15, 0.35);
    eg.add(pu);

    // Dual starlight specular catchlights
    const hl1 = new THREE.Mesh(sph(0.0095, 8, 6), catchlightMat);
    hl1.position.set(0.012, 0.016, 0.03);
    eg.add(hl1);
    const hl2 = new THREE.Mesh(sph(0.005, 6, 5), catchlightMat);
    hl2.position.set(-0.011, -0.014, 0.029);
    eg.add(hl2);

    // Bold upper anime eyelash arch
    const lash = new THREE.Mesh(bx(0.082, 0.015, 0.018), lashMat);
    lash.position.set(sx * 0.004, 0.044, 0.016);
    lash.rotation.z = -sx * 0.12;
    eg.add(lash);

    // Expressive eyebrow above eye
    const brow = new THREE.Mesh(bx(0.068, 0.011, 0.014), toon(look.hair));
    brow.position.set(sx * 0.068, 0.088, 0.158);
    brow.rotation.z = -sx * 0.16;
    head.add(brow);

    return eg;
  };
  const eyeL = mkEye(-1), eyeR = mkEye(1);
  const mouth = mk(head, bx(0.044, 0.01, 0.01), toon('#8b3a44'), 0, -0.072, 0.164);

  buildHair(head, look, swayParts);

  /* ---------------- Ballistic Helmet Group (L1-L3) ---------------- */
  const helmetGroup = new THREE.Group();
  helmetGroup.visible = false;
  head.add(helmetGroup);
  const helmetShell = mk(
    helmetGroup,
    geo('helm2', () => new THREE.SphereGeometry(0.208, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    toon('#4b5563'),
    0,
    0.024,
    -0.006,
    true,
  );
  // Front NVG mount + ballistic rim
  mk(helmetGroup, bx(0.052, 0.044, 0.026), darkTrim, 0, 0.115, 0.195);
  mk(helmetGroup, bx(0.22, 0.024, 0.05), darkTrim, 0, 0.062, 0.175);

  /* ---------------- Signature Character Accessories ---------------- */
  switch (look.accessory) {
    case 'scarf': {
      mk(chest, geo('scarf', () => new THREE.TorusGeometry(0.105, 0.046, 10, 18).rotateX(Math.PI / 2)), accent, 0, 0.555, 0, true);
      const tail1 = mk(chest, bx(0.088, 0.34, 0.024), accent, 0.065, 0.37, -0.175, true);
      tail1.rotation.set(0.24, 0, 0.12);
      swayParts.push({ obj: tail1, bx: 0.24, bz: 0.12, amp: 0.85, ph: 0.3 });
      const tail2 = mk(chest, bx(0.072, 0.26, 0.022), accent, -0.045, 0.4, -0.18, true);
      tail2.rotation.set(0.3, 0, -0.15);
      swayParts.push({ obj: tail2, bx: 0.3, bz: -0.15, amp: 0.78, ph: 1.5 });
      break;
    }
    case 'visor': {
      const vCol = look.glow ?? '#38bdf8';
      mk(
        head,
        bx(0.31, 0.068, 0.075),
        toon(vCol, { emissive: vCol, emissiveIntensity: 1.25, transparent: true, opacity: 0.76 }),
        0,
        0.028,
        0.152,
      );
      for (const sx of [-1, 1]) mk(head, bx(0.048, 0.078, 0.085), vest, sx * 0.18, 0.025, 0.03);
      break;
    }
    case 'headband': {
      mk(head, geo('hband', () => new THREE.TorusGeometry(0.182, 0.02, 8, 22).rotateX(Math.PI / 2)), accent, 0, 0.075, 0);
      mk(head, bx(0.065, 0.034, 0.016), buckleMetal, 0, 0.075, 0.184);
      const hb1 = mk(head, bx(0.032, 0.22, 0.01), accent, 0.045, -0.01, -0.2);
      hb1.rotation.x = 0.42;
      const hb2 = mk(head, bx(0.032, 0.19, 0.01), accent, -0.05, -0.025, -0.2);
      hb2.rotation.x = 0.56;
      swayParts.push({ obj: hb1, bx: 0.42, bz: 0.06, amp: 0.8, ph: 0.6 });
      swayParts.push({ obj: hb2, bx: 0.56, bz: -0.08, amp: 0.85, ph: 1.9 });
      break;
    }
    case 'mask': {
      mk(head, bx(0.24, 0.105, 0.115), toon('#14121f'), 0, -0.068, 0.105, true);
      if (glowMat) mk(head, bx(0.18, 0.012, 0.012), glowMat, 0, -0.062, 0.165);
      break;
    }
    case 'headset': {
      for (const sx of [-1, 1]) {
        mk(head, cy(0.052, 0.052, 0.038, 12), vest, sx * 0.19, 0.005, 0).rotation.z = Math.PI / 2;
        mk(head, cy(0.032, 0.032, 0.044, 10), accent, sx * 0.195, 0.005, 0).rotation.z = Math.PI / 2;
      }
      mk(head, bx(0.012, 0.012, 0.11), darkTrim, 0.17, -0.065, 0.085);
      break;
    }
    default:
      break;
  }

  /* ---------------- Articulated Arms, Pauldrons & Tactical Gloves ---------------- */
  const mkArm = (sx: number) => {
    const up = new THREE.Group();
    up.position.set(sx * 0.232, 0.46, 0);
    chest.add(up);

    // Sculpted shoulder pauldron + sleeve cuff
    const pauldron = mk(up, sph(0.082, 12, 10), vest, sx * 0.012, 0.008, 0, true);
    pauldron.scale.set(1.08, 0.88, 1.04);
    mk(up, bx(0.072, 0.02, 0.072), accent, sx * 0.02, 0.038, 0).rotation.z = -sx * 0.25;
    mk(up, cy(0.058, 0.05, L1, 10), top, 0, -L1 / 2, 0, true);
    mk(up, cy(0.056, 0.056, 0.036, 10), accent, 0, -L1 + 0.022, 0); // rolled sleeve cuff

    const fore = new THREE.Group();
    fore.position.y = -L1;
    up.add(fore);

    mk(fore, cy(0.05, 0.041, L2, 10), skin, 0, -L2 / 2, 0, true);
    // Forearm tactical bracer + fingerless combat glove + knuckle plate + thumb
    mk(fore, cy(0.054, 0.049, 0.125, 10), glove, 0, -L2 + 0.035, 0, true);
    mk(fore, bx(0.056, 0.024, 0.018), accent, 0, -L2 + 0.01, 0.045);
    mk(fore, sph(0.05, 10, 8), glove, 0, -L2 - 0.018, 0.008).scale.set(0.92, 1.05, 0.78);
    mk(fore, cy(0.016, 0.013, 0.052, 6), skin, -sx * 0.038, -L2 - 0.01, 0.032).rotation.z = sx * 0.55;

    return { up, fore };
  };
  const aL = mkArm(-1), aR = mkArm(1);
  const gunPivot = new THREE.Group();
  chest.add(gunPivot);

  /* ---------------- Parachute Canopy ---------------- */
  const chute = new THREE.Group();
  chute.visible = false;
  chest.add(chute);
  const canopy = mk(
    chute,
    geo('canopy', () => new THREE.SphereGeometry(1.9, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)),
    toon(look.accent, { side: THREE.DoubleSide }),
    0,
    2.4,
    -0.1,
  );
  canopy.castShadow = false;
  mk(
    chute,
    geo('canopy2', () => new THREE.SphereGeometry(1.92, 18, 10, 0, Math.PI * 2, Math.PI * 0.2, Math.PI * 0.06)),
    toon('#ffffff', { side: THREE.DoubleSide }),
    0,
    2.4,
    -0.1,
  );
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const l = mk(chute, cy(0.006, 0.006, 2.6, 4), basic('#222'), Math.cos(a) * 0.95, 1.3, Math.sin(a) * 0.95 - 0.1);
    l.rotation.set(Math.sin(a) * 0.36, 0, -Math.cos(a) * 0.36);
    l.castShadow = false;
  }

  return {
    root,
    body,
    hips,
    chest,
    head,
    thighL: lL.thigh,
    shinL: lL.shin,
    thighR: lR.thigh,
    shinR: lR.shin,
    upL: aL.up,
    foreL: aL.fore,
    upR: aR.up,
    foreR: aR.fore,
    gunPivot,
    gun: null,
    gunKey: '',
    muzzle: null,
    chute,
    packGroup,
    helmetGroup,
    helmetShell,
    vestGroup,
    vestTrim,
    eyeL,
    eyeR,
    mouth,
    swayParts,
    lastYaw: 0,
    yawVel: 0,
    st: {
      crouch: 0,
      prone: 0,
      aim: 0,
      sprint: 0,
      air: 0,
      dead: 0,
      speed: 0,
      sit: 0,
      fall: 0,
      chute: 0,
      victory: 0,
      blink: 0,
      hold: 0,
    },
    gearKey: '',
    t: Math.random() * 10,
    look,
    twist: Math.random() < 0.5 ? 1 : -1,
  };
}

const _s = new V(),
  _t = new V(),
  _e = new V(),
  _pole = new V(),
  _d = new V(),
  _q = new THREE.Quaternion(),
  _q2 = new THREE.Quaternion();
const DOWN = new V(0, -1, 0);

function solveArm(up: THREE.Group, fore: THREE.Group, target: THREE.Vector3, poleOut: number) {
  _s.copy(up.position);
  _d.subVectors(target, _s);
  let D = _d.length();
  const maxD = L1 + L2 - 0.01;
  if (D > maxD) {
    _d.multiplyScalar(maxD / D);
    D = maxD;
  }
  if (D < 0.12) D = 0.12;
  const dn = _d.clone().normalize();
  const a = (L1 * L1 - L2 * L2 + D * D) / (2 * D);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  _pole.set(poleOut, -1, -0.3);
  _pole.addScaledVector(dn, -_pole.dot(dn)).normalize();
  _e.copy(_s).addScaledVector(dn, a).addScaledVector(_pole, h);
  _t.copy(_s).add(_d);
  up.quaternion.setFromUnitVectors(DOWN, _d.subVectors(_e, _s).normalize());
  _q.copy(up.quaternion).invert();
  const fd = _d.subVectors(_t, _e).normalize().applyQuaternion(_q);
  fore.quaternion.setFromUnitVectors(DOWN, fd);
}

const sm = (cur: number, target: number, dt: number, rate = 10) => cur + (target - cur) * Math.min(1, dt * rate);
const ease = (t: number) => t * t * (3 - 2 * t);

const gunPos = new V(),
  gunQ = new THREE.Quaternion(),
  rh = new V(),
  lh = new V(),
  tmpV = new V();
const eul = new THREE.Euler(),
  tiltQ = new THREE.Quaternion();

const TIER_COLORS = ['#4b5563', '#64748b', '#2563eb', '#9333ea'];

export function setRigGear(rig: Rig, f: Fighter) {
  const key = `${f.armor}|${f.helmet}|${f.pack}`;
  if (key === rig.gearKey) return;
  rig.gearKey = key;

  rig.packGroup.visible = f.pack > 0;
  rig.packGroup.scale.set(0.92 + f.pack * 0.1, 0.85 + f.pack * 0.14, 0.9 + f.pack * 0.16);

  rig.helmetGroup.visible = f.helmet > 0;
  rig.helmetShell.material = toon(TIER_COLORS[f.helmet] ?? '#4b5563');

  rig.vestGroup.scale.set(1 + f.armor * 0.045, 1, 1 + f.armor * 0.08);
  rig.vestTrim.material = f.armor > 0 ? toon(TIER_COLORS[f.armor]) : toon(rig.look.accent);
}

export function setRigWeapon(rig: Rig, inst: WeaponInst | null) {
  const key = inst ? inst.id + JSON.stringify(inst.att) : '';
  if (key === rig.gunKey) return;
  rig.gunKey = key;
  if (rig.gun) {
    rig.gunPivot.remove(rig.gun);
    rig.gun = null;
    rig.muzzle = null;
  }
  if (inst) {
    rig.gun = buildWeapon(inst);
    rig.gunPivot.add(rig.gun);
    rig.muzzle = rig.gun.userData.muzzle;
  }
}

/** Procedural animation: blends poses by smoothing continuous parameters. */
export function animateRig(rig: Rig, f: Fighter, dt: number, gameTime: number) {
  const s = rig.st;
  rig.t += dt;
  const st = f.stance;
  const state = f.state;
  const dead = !f.alive;
  const air = state === 'ground' && !f.grounded ? 1 : 0;
  const sit = state === 'vehicle' ? 1 : 0;
  const fall = state === 'freefall' ? 1 : 0;
  const chute = state === 'chute' ? 1 : 0;
  s.crouch = sm(s.crouch, st === 'crouch' && state === 'ground' ? 1 : 0, dt, 12);
  s.prone = sm(s.prone, st === 'prone' && state === 'ground' ? 1 : 0, dt, 9);
  s.aim = sm(s.aim, f.aiming && state === 'ground' ? 1 : 0, dt, 14);
  s.sprint = sm(s.sprint, f.sprinting ? 1 : 0, dt, 9);
  s.air = sm(s.air, air, dt, 12);
  s.dead = sm(s.dead, dead ? 1 : 0, dt, dead ? 5 : 20);
  s.sit = sm(s.sit, sit, dt, 10);
  s.fall = sm(s.fall, fall, dt, 6);
  s.chute = sm(s.chute, chute, dt, 8);
  s.victory = sm(s.victory, f.victory ? 1 : 0, dt, 6);
  s.speed = sm(s.speed, Math.min(f.speedSm, 9), dt, 12);
  const hasGun = !!f.weapon && state === 'ground' && !dead && f.healT <= 0 && !(f.throwT > 0.15) && !f.victory;
  s.hold = sm(s.hold, hasGun ? 1 : 0, dt, 10);

  // Natural anime blink
  const bl = Math.sin(rig.t * 0.9 + rig.twist * 3) > 0.985 ? 0.12 : 1;
  rig.eyeL.scale.y = rig.eyeR.scale.y = bl;
  rig.mouth.scale.set(1, f.hitT > 0 || f.kickT > 0 ? 3.2 : f.victory ? 3.8 : 1, 1);

  const spd = s.speed;
  const run = Math.min(1, spd / 5.4);
  const stridePh = f.stride * 2.1;
  const swing = Math.sin(stridePh);
  const walkAmp =
    (0.35 + 0.5 * Math.min(1, spd / 5.6) + 0.35 * s.sprint) * Math.min(1, spd / 1.4) * (1 - s.crouch * 0.35);
  const mv = 1 - s.prone;

  rig.root.rotation.y = f.bodyYaw;
  let dyaw = f.bodyYaw - rig.lastYaw;
  while (dyaw > Math.PI) dyaw -= Math.PI * 2;
  while (dyaw < -Math.PI) dyaw += Math.PI * 2;
  rig.lastYaw = f.bodyYaw;
  rig.yawVel = sm(rig.yawVel, dt > 0.0005 ? Math.max(-8, Math.min(8, dyaw / dt)) : 0, dt, 10);

  const idleAmt = Math.max(0, 1 - run * 1.4) * (1 - s.prone) * (1 - s.sit) * (1 - s.dead) * (1 - s.fall);
  const idleSway = Math.sin(rig.t * 1.35 + rig.twist) * idleAmt;
  const landFrac = f.landT > 0 ? Math.sin(Math.min(1, f.landT / 0.35) * Math.PI) : 0;

  let hipY = 0.92 - 0.4 * s.crouch - 0.42 * s.sit;
  hipY += -Math.abs(swing) * 0.055 * run * mv - 0.24 * landFrac + Math.sin(rig.t * 2.1) * 0.01 * idleAmt;
  rig.hips.position.y = hipY;
  rig.hips.position.x = idleSway * 0.022 * (1 - s.aim * 0.6);
  rig.hips.rotation.set(
    0.04 * landFrac,
    -swing * walkAmp * 0.15 * mv + idleSway * 0.045,
    swing * walkAmp * 0.065 * mv - idleSway * 0.035,
  );

  const legSwing = swing * walkAmp;
  let thL = legSwing * mv,
    thR = -legSwing * mv;
  let shL = Math.max(0, -Math.cos(stridePh)) * walkAmp * 1.22 * mv + 0.04 * idleAmt,
    shR = Math.max(0, Math.cos(stridePh)) * walkAmp * 1.22 * mv + 0.04 * idleAmt;
  thL = thL - 1.12 * s.crouch - 1.5 * s.sit - 0.55 * landFrac;
  thR = thR - 1.12 * s.crouch - 1.5 * s.sit - 0.55 * landFrac;
  shL += 1.35 * s.crouch + 1.5 * s.sit + 1.05 * landFrac;
  shR += 1.35 * s.crouch + 1.5 * s.sit + 1.05 * landFrac;

  const crawl = Math.sin(stridePh * 0.8) * 0.35 * s.prone * Math.min(1, spd / 0.6);
  thL += crawl;
  thR -= crawl;

  const airFlut = Math.sin(rig.t * 14) * 0.08 * s.fall;
  thL = thL * (1 - s.air) + -0.78 * s.air;
  thR = thR * (1 - s.air) + 0.28 * s.air;
  shL = shL * (1 - s.air) + 1.18 * s.air;
  shR = shR * (1 - s.air) + 0.52 * s.air;
  thL += s.fall * 0.52 + airFlut + s.chute * (0.12 + Math.sin(rig.t * 2.4) * 0.06);
  thR += s.fall * 0.52 - airFlut + s.chute * (0.12 - Math.sin(rig.t * 2.4) * 0.06);
  shL += s.fall * 0.52;
  shR += s.fall * 0.52;
  rig.thighL.rotation.set(thL, 0, 0.04 + s.fall * 0.3 + idleAmt * 0.03);
  rig.thighR.rotation.set(thR, 0, -0.04 - s.fall * 0.3 - idleAmt * 0.03);
  rig.shinL.rotation.set(shL, 0, 0);
  rig.shinR.rotation.set(shR, 0, 0);

  const lieFace = Math.max(s.prone, s.fall * 0.92);
  rig.body.rotation.set(
    lieFace * (Math.PI / 2) - s.dead * (Math.PI / 2 + lieFace * (Math.PI / 2)),
    s.dead * 0.3 * rig.twist,
    THREE.MathUtils.clamp(-rig.yawVel * 0.025 * run * mv, -0.14, 0.14),
  );
  rig.body.position.set(0, 0.18 * lieFace + 0.12 * s.dead, -0.85 * s.prone * mv - 0.2 * s.dead);
  if (s.fall > 0.01) rig.body.position.set(0, 0.9 * s.fall, 0);
  if (s.prone < 0.01 && s.fall < 0.01 && s.dead > 0.01) rig.body.position.set(0, 0.2 * s.dead, -0.45 * s.dead);

  const lean = 0.09 * run + 0.24 * s.sprint + 0.2 * s.crouch + 0.3 * s.sit + 0.18 * landFrac;
  const pitch = f.pitch;
  let chestX = lean - pitch * (0.55 + 0.25 * s.aim) * (state === 'ground' ? 1 : 0.2);
  const kickChest = f.kickT > 0 ? f.kickT / 0.12 : 0;
  chestX += -0.08 * kickChest;
  const hit = Math.max(0, f.hitT) / 0.3;
  chestX += -0.32 * hit;
  chestX -= s.prone * (Math.PI / 2 - 0.95);
  chestX += s.fall * -0.5 + s.chute * -0.1;
  const brh = Math.sin(rig.t * 2.1) * 0.014;
  rig.chest.rotation.set(
    chestX + brh * 0.6,
    swing * walkAmp * 0.24 * mv * (1 - s.hold * 0.45) - idleSway * 0.05 + hit * 0.22 + kickChest * 0.04,
    -swing * walkAmp * 0.05 * mv + idleSway * 0.03 + hit * 0.12,
  );
  rig.chest.scale.set(1 + brh * 0.35, 1 + brh, 1 + brh * 0.35);
  const headScan = Math.sin(rig.t * 0.72 + rig.twist * 2) * 0.08 * idleAmt * (1 - s.aim);
  rig.head.rotation.set(
    -pitch * 0.45 * (state === 'ground' ? 1 : 0.3) + 0.12 * hit + chestX * -0.5 * (1 - s.prone),
    headScan - rig.hips.rotation.y * 0.35,
    idleSway * 0.025,
  );
  if (s.prone > 0.5) rig.head.rotation.x = -0.9 * s.prone + pitch * -0.3;
  if (s.dead > 0.5) rig.head.rotation.x = 0.3;

  const net = rig.body.rotation.x + rig.chest.rotation.x;
  tiltQ.setFromAxisAngle(new V(1, 0, 0), -net);

  const w = f.weapon ? WEAPONS[f.weapon.id] : null;
  const isPistol = w?.cat === 'PISTOL';
  const aim = s.aim,
    spr = s.sprint;
  const hipP = new V(0.17, 0.14, isPistol ? 0.36 : 0.32);
  const adsP = new V(0.035, isPistol ? 0.5 : 0.46, isPistol ? 0.42 : 0.38);
  const sprP = new V(0.12, 0.02, 0.28);
  gunPos.copy(hipP).lerp(adsP, aim).lerp(sprP, spr * (1 - aim));
  let gRotX = -f.pitch * 0.6 * (1 - spr) + 0.08 * (1 - aim) + 0.55 * spr;
  const gRotY = -0.06 * (1 - aim) - 0.5 * spr;
  let gRotZ = 0;

  const kick = f.kickT > 0 ? f.kickT / 0.12 : 0;
  gunPos.z -= kick * (w?.cat === 'SNIPER' || w?.cat === 'SHOTGUN' ? 0.14 : 0.06);
  gRotX -= kick * (w?.cat === 'SNIPER' || w?.cat === 'SHOTGUN' ? 0.2 : 0.08);
  gunPos.y += Math.sin(rig.t * 1.6) * 0.004 + Math.abs(swing) * 0.015 * run * (1 - aim);

  let lhRel: THREE.Vector3 | null = null;
  if (f.reloadT > 0 && w) {
    const p = w.reloadEach ? f.reloadT / w.reloadEach : 1 - f.reloadT / Math.max(0.01, f.reloadTotal);
    const q = w.reloadEach ? 1 - p : p;
    const k = Math.sin(Math.min(1, q) * Math.PI);
    gRotZ += 0.5 * k;
    gRotX -= 0.25 * k;
    gunPos.y -= 0.05 * k;
    lhRel = new V(-0.12 + 0.12 * (1 - k), -0.02 - 0.28 * k, 0.12 + 0.05 * k);
  }
  if (f.switchT > 0) {
    const k = Math.sin(Math.min(1, f.switchT / 0.5) * Math.PI);
    gunPos.y -= 0.3 * k;
    gRotX += 0.6 * k;
  }
  eul.set(gRotX, gRotY, gRotZ, 'YXZ');
  gunQ.setFromEuler(eul);
  gunPos.applyQuaternion(tiltQ);
  gunQ.premultiply(tiltQ);
  rig.gunPivot.position.copy(gunPos);
  rig.gunPivot.quaternion.copy(gunQ);
  rig.gunPivot.visible = hasGun || s.hold > 0.2;

  const gripZ = w ? w.grip : 0.3;
  rh.set(0.0, -0.045, -0.04).applyQuaternion(gunQ).add(gunPos);
  lh.set(0.0, -0.04, gripZ).applyQuaternion(gunQ).add(gunPos);
  if (lhRel) lh.copy(lhRel).applyQuaternion(tiltQ).add(new V(0, 0.12, 0.08));

  const sw = swing * walkAmp * 0.9;
  const freeR = new V(0.3, 0.02 - 0.35 * (1 - s.crouch * 0.3), 0.04 - sw * 0.5 + 0.1 * s.sprint);
  const freeL = new V(-0.3, 0.02 - 0.35 * (1 - s.crouch * 0.3), 0.04 + sw * 0.5 + 0.1 * s.sprint);
  const R = new V().copy(freeR),
    Lh = new V().copy(freeL);
  R.lerp(rh, s.hold);
  Lh.lerp(lh, s.hold);

  if (f.throwT > 0) {
    const p = 1 - f.throwT / 0.7;
    const back = ease(Math.min(1, p / 0.45)),
      fwd = ease(Math.max(0, (p - 0.45) / 0.3));
    const t = new V(0.28, 0.65 - 0.2 * fwd, -0.35 + 0.95 * fwd).lerp(new V(0.3, 0.45, 0.1), 1 - back);
    R.lerp(t, 0.95);
    Lh.set(-0.2, 0.3, 0.25);
  }
  if (state === 'ground' && f.healT > 0) {
    const wrap = Math.sin(rig.t * 9) * 0.07;
    R.set(0.11 + wrap, 0.26 + Math.cos(rig.t * 9) * 0.04, 0.3);
    Lh.set(-0.1 - wrap * 0.6, 0.23, 0.28);
  }
  if (s.victory > 0.01) {
    const jumpy = Math.sin(gameTime * 6) * 0.06;
    R.lerp(new V(0.3, 1.05 + jumpy, 0.1), s.victory);
    Lh.lerp(new V(-0.3, 1.0 - jumpy, 0.1), s.victory);
  }
  if (s.chute > 0.01) {
    R.lerp(new V(0.28, 1.0, 0.12), s.chute);
    Lh.lerp(new V(-0.28, 1.0, 0.12), s.chute);
  }
  if (s.fall > 0.01) {
    const flArm = Math.sin(rig.t * 16) * 0.05;
    R.lerp(new V(0.72, 0.2 + flArm, 0.28), s.fall);
    Lh.lerp(new V(-0.72, 0.2 - flArm, 0.28), s.fall);
  }
  if (s.sit > 0.01) {
    R.lerp(new V(0.18, 0.15, 0.44), s.sit);
    Lh.lerp(new V(-0.18, 0.15, 0.44), s.sit);
  }
  if (s.dead > 0.01) {
    R.lerp(new V(0.38 * rig.twist, -0.05, -0.1), s.dead);
    Lh.lerp(new V(-0.4 * rig.twist, 0.0, 0.15), s.dead);
  }
  solveArm(rig.upR, rig.foreR, R, 1.0);
  solveArm(rig.upL, rig.foreL, Lh, -1.0);

  // Secondary motion: hair ponytails/locks, scarf tails, headband ribbons & coat flaps
  const wind = Math.min(1.4, run * 0.85 + s.sprint * 0.35 + s.fall * 1.2 + s.chute * 0.6 + s.air * 0.35);
  const turnWhip = THREE.MathUtils.clamp(-rig.yawVel * 0.06, -0.35, 0.35);
  for (const sp of rig.swayParts) {
    const flutter = Math.sin(rig.t * (3.2 + wind * 5.5) + sp.ph) * (0.035 + wind * 0.09);
    sp.obj.rotation.x = sp.bx + sp.amp * (wind * 0.55 + flutter);
    sp.obj.rotation.z = sp.bz + turnWhip * Math.abs(sp.amp) + Math.cos(rig.t * 2.7 + sp.ph) * 0.03 * (1 + wind);
  }

  rig.chute.visible = state === 'chute';
  if (rig.chute.visible) {
    rig.chute.rotation.x = -rig.chest.rotation.x + Math.sin(rig.t * 1.8) * 0.05;
    rig.chute.rotation.z = THREE.MathUtils.clamp(-rig.yawVel * 0.08, -0.28, 0.28) + Math.cos(rig.t * 1.4) * 0.05;
    rig.chute.position.set(0, 0.1, 0);
  }
  rig.root.rotation.x = 0;
  void tmpV;
  void _q2;
}

export function disposeRig(rig: Rig) {
  rig.root.removeFromParent();
}
