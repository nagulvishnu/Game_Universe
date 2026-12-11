import * as THREE from "three";
import { glowSprite } from "./world";
import type { Slot } from "./data";

export interface Model {
  root: THREE.Group;
  parts: Record<string, THREE.Object3D>;
  legs: THREE.Group[];
  knees?: THREE.Group[];
  tail?: THREE.Group[];
  mats: THREE.MeshStandardMaterial[];
}

function mk(mats: THREE.MeshStandardMaterial[], color: number, o: { e?: number; ei?: number; r?: number; m?: number; op?: number } = {}) {
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: o.r ?? 0.72,
    metalness: o.m ?? 0.08,
    flatShading: true,
    emissive: o.e ?? 0,
    emissiveIntensity: o.ei ?? 1,
    transparent: o.op !== undefined,
    opacity: o.op ?? 1,
  });
  m.userData.baseColor = color;
  m.userData.e = new THREE.Color(o.e ?? 0);
  m.userData.ei = o.ei ?? 1;
  mats.push(m);
  return m;
}
function bx(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  return mesh;
}
function sp(r: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 8) {
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r, seg > 8 ? 1 : 0), m);
  mesh.position.set(x, y, z);
  return mesh;
}
function cn(r: number, h: number, m: THREE.Material, seg = 6) {
  return new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), m);
}
function cy(rt: number, rb: number, h: number, m: THREE.Material, seg = 7) {
  return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
}

export interface GearVisualSpec {
  weaponColor: number;
  weaponEdge: number;
  weaponEmissive: number;
  weaponEmissiveIntensity: number;
  guardColor: number;
  bladeScale: [number, number, number];
  fullerVisible: boolean;
  fangGuard: boolean;
  trailColor: number;
}

const WEAPON_SPECS: Record<string, GearVisualSpec> = {
  rustblade: {
    weaponColor: 0x9aa4b2,
    weaponEdge: 0xcbd5e1,
    weaponEmissive: 0x223848,
    weaponEmissiveIntensity: 0.22,
    guardColor: 0x9a7840,
    bladeScale: [1.0, 1.0, 1.0],
    fullerVisible: false,
    fangGuard: false,
    trailColor: 0x9ff0ff,
  },
  dustfang: {
    weaponColor: 0xd9b878,
    weaponEdge: 0xfff0b8,
    weaponEmissive: 0xd98a28,
    weaponEmissiveIntensity: 0.65,
    guardColor: 0x7c4e24,
    bladeScale: [1.08, 1.06, 1.2],
    fullerVisible: true,
    fangGuard: true,
    trailColor: 0xffcf6a,
  },
  tidecaller: {
    weaponColor: 0x7ad8ff,
    weaponEdge: 0xdffbff,
    weaponEmissive: 0x2cb8ff,
    weaponEmissiveIntensity: 0.95,
    guardColor: 0x4aa8c8,
    bladeScale: [0.96, 1.12, 1.08],
    fullerVisible: true,
    fangGuard: false,
    trailColor: 0x6ae8ff,
  },
  emberwake: {
    weaponColor: 0x3b2c2a,
    weaponEdge: 0xff7a2a,
    weaponEmissive: 0xff4e18,
    weaponEmissiveIntensity: 1.3,
    guardColor: 0x6e3420,
    bladeScale: [1.32, 1.15, 1.18],
    fullerVisible: true,
    fangGuard: true,
    trailColor: 0xff7830,
  },
  wardensedge: {
    weaponColor: 0xe6f8ff,
    weaponEdge: 0x9ff6ff,
    weaponEmissive: 0x5eeeff,
    weaponEmissiveIntensity: 1.55,
    guardColor: 0xf4c458,
    bladeScale: [1.24, 1.24, 1.16],
    fullerVisible: true,
    fangGuard: true,
    trailColor: 0xaefbff,
  },
};

const ARMOR_SPECS: Record<string, {
  tunic: number;
  chestplate: number;
  chestMetal: number;
  cape: number;
  capeTrim: number;
  capeEmissive: number;
  pauldronScale: number;
  bracer: number;
}> = {
  wanderrags: {
    tunic: 0x24344c,
    chestplate: 0x324764,
    chestMetal: 0.15,
    cape: 0xb63a2e,
    capeTrim: 0xd99b43,
    capeEmissive: 0x000000,
    pauldronScale: 0.85,
    bracer: 0x4b382a,
  },
  hidejerkin: {
    tunic: 0x4a3828,
    chestplate: 0x7c5c3c,
    chestMetal: 0.22,
    cape: 0x9c5a25,
    capeTrim: 0xe0b468,
    capeEmissive: 0x221004,
    pauldronScale: 1.08,
    bracer: 0x6c4c30,
  },
  plateofsalt: {
    tunic: 0x1f3d4d,
    chestplate: 0xa8c2d0,
    chestMetal: 0.68,
    cape: 0x1f6e8c,
    capeTrim: 0x9fe8ff,
    capeEmissive: 0x0e384d,
    pauldronScale: 1.22,
    bracer: 0x8eaab8,
  },
  starwoven: {
    tunic: 0x221b42,
    chestplate: 0x56429c,
    chestMetal: 0.55,
    cape: 0x3b2478,
    capeTrim: 0xffd76e,
    capeEmissive: 0x2d1d68,
    pauldronScale: 1.3,
    bracer: 0xd4af5a,
  },
};

const CHARM_COLORS: Record<string, number> = {
  luckcharm: 0xf4c46a,
  echoshard: 0x6ae8ff,
  voidpearl: 0xb878ff,
};

/* ------------ Player: The Wayfarer ------------ */
export function buildPlayer(): Model {
  const root = new THREE.Group(), mats: THREE.MeshStandardMaterial[] = [], parts: Record<string, THREE.Object3D> = {};
  const skin = mk(mats, 0xebbfa0, { r: 0.65 });
  const hair = mk(mats, 0x221c28, { r: 0.78 });
  const tunic = mk(mats, 0x24344c, { r: 0.75 });
  const chestMat = mk(mats, 0x324764, { r: 0.48, m: 0.18 });
  const capeM = mk(mats, 0xb63a2e, { r: 0.8 });
  const trim = mk(mats, 0xd99b43, { m: 0.55, r: 0.35 });
  const boot = mk(mats, 0x32261e, { r: 0.72 });
  const bracerMat = mk(mats, 0x4b382a, { r: 0.58, m: 0.2 });
  const pantsMat = mk(mats, 0x1d2533, { r: 0.82 });
  const steel = mk(mats, 0x9aa4b2, { m: 0.8, r: 0.22, e: 0x223848, ei: 0.22 });
  const edgeMat = mk(mats, 0xcbd5e1, { m: 0.85, r: 0.18, e: 0x5ad8ff, ei: 0.45 });
  const guardMat = mk(mats, 0x9a7840, { m: 0.68, r: 0.3 });
  const eyeM = mk(mats, 0x6eeeff, { e: 0x58e4ff, ei: 1.4, r: 0.2 });
  const charmMat = mk(mats, 0x7ae8ff, { e: 0x7ae8ff, ei: 1.4, r: 0.25, m: 0.3 });

  const body = new THREE.Group();
  body.position.y = 0.86;
  root.add(body);

  // Pelvis & sculpted multi-part torso
  const pelvis = bx(0.38, 0.2, 0.24, tunic, 0, 0.05, 0);
  const chest = new THREE.Group();
  chest.position.y = 0.14;
  const torsoCore = bx(0.44, 0.42, 0.27, tunic, 0, 0.18, 0);
  const breastplate = bx(0.47, 0.3, 0.29, chestMat, 0, 0.23, 0.01);
  const sash = bx(0.46, 0.09, 0.29, trim, 0, 0.02, 0);
  const buckle = bx(0.11, 0.11, 0.05, trim, 0, 0.02, 0.15);
  const hipPouch = bx(0.11, 0.14, 0.1, boot, -0.22, -0.02, 0.06);
  chest.add(torsoCore, breastplate, sash, buckle, hipPouch);
  body.add(pelvis, chest);

  // Shoulder pauldrons
  const pauldronL = new THREE.Group();
  pauldronL.position.set(0.28, 0.5, 0);
  const pPlateL = bx(0.18, 0.12, 0.24, chestMat, 0.02, 0.02, 0);
  pPlateL.rotation.z = -0.24;
  const pRimL = bx(0.19, 0.04, 0.25, trim, 0.02, -0.03, 0);
  pRimL.rotation.z = -0.24;
  pauldronL.add(pPlateL, pRimL);

  const pauldronR = new THREE.Group();
  pauldronR.position.set(-0.28, 0.5, 0);
  const pPlateR = bx(0.18, 0.12, 0.24, chestMat, -0.02, 0.02, 0);
  pPlateR.rotation.z = 0.24;
  const pRimR = bx(0.19, 0.04, 0.25, trim, -0.02, -0.03, 0);
  pRimR.rotation.z = 0.24;
  pauldronR.add(pPlateR, pRimR);
  body.add(pauldronL, pauldronR);

  // Floating Charm Talisman on belt/hip
  const charmOrb = new THREE.Group();
  charmOrb.position.set(0.24, 0.12, 0.14);
  const charmCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), charmMat);
  const charmRing = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.014, 5, 12), trim);
  const charmGlow = glowSprite(0x7ae8ff, 0.42, 0.55);
  charmOrb.add(charmCore, charmRing, charmGlow);
  charmOrb.visible = false;
  body.add(charmOrb);

  // Multi-segment articulated traveler's cape
  const cape = new THREE.Group();
  cape.position.set(0, 0.54, -0.14);
  const capeCollar = bx(0.5, 0.1, 0.16, capeM, 0, 0.02, 0.04);
  const capeClasp = sp(0.055, trim, 0, 0.02, 0.16);
  const capeUpper = bx(0.52, 0.48, 0.045, capeM, 0, -0.22, -0.02);
  capeUpper.rotation.x = 0.08;
  const capeTip = new THREE.Group();
  capeTip.position.set(0, -0.44, -0.04);
  const capeLower = bx(0.58, 0.48, 0.04, capeM, 0, -0.22, 0);
  const capeHem = bx(0.6, 0.06, 0.048, trim, 0, -0.44, 0);
  capeTip.add(capeLower, capeHem);
  cape.add(capeCollar, capeClasp, capeUpper, capeTip);
  body.add(cape);

  // Expressive sculpted head + anime eyes + windswept bangs + articulated hair ribbon
  const head = new THREE.Group();
  head.position.set(0, 0.62, 0.01);
  const neck = cy(0.075, 0.085, 0.12, skin, 6);
  neck.position.y = 0.03;
  const cranium = sp(0.2, skin, 0, 0.19, 0, 10);
  const jaw = bx(0.24, 0.13, 0.22, skin, 0, 0.12, 0.03);
  const earL = bx(0.04, 0.08, 0.06, skin, 0.19, 0.18, 0);
  const earR = bx(0.04, 0.08, 0.06, skin, -0.19, 0.18, 0);
  const hairCap = sp(0.22, hair, 0, 0.24, -0.02, 10);
  const bangC = cn(0.065, 0.18, hair, 5);
  bangC.position.set(0, 0.24, 0.18);
  bangC.rotation.x = 2.65;
  const bangL = cn(0.055, 0.16, hair, 5);
  bangL.position.set(0.1, 0.23, 0.16);
  bangL.rotation.set(2.6, 0, -0.32);
  const bangR = cn(0.055, 0.16, hair, 5);
  bangR.position.set(-0.1, 0.23, 0.16);
  bangR.rotation.set(2.6, 0, 0.32);
  const browL = bx(0.07, 0.022, 0.03, hair, 0.075, 0.225, 0.185);
  browL.rotation.z = -0.1;
  const browR = bx(0.07, 0.022, 0.03, hair, -0.075, 0.225, 0.185);
  browR.rotation.z = 0.1;
  const eyeWhiteM = mk(mats, 0xf6fbff, { r: 0.3 });
  const ewL = bx(0.065, 0.052, 0.025, eyeWhiteM, 0.075, 0.185, 0.18);
  const ewR = bx(0.065, 0.052, 0.025, eyeWhiteM, -0.075, 0.185, 0.18);
  const pupilL = bx(0.042, 0.044, 0.03, eyeM, 0.075, 0.183, 0.19);
  const pupilR = bx(0.042, 0.044, 0.03, eyeM, -0.075, 0.183, 0.19);
  const headband = bx(0.36, 0.045, 0.34, trim, 0, 0.27, 0);

  const hairTail = new THREE.Group();
  hairTail.position.set(0, 0.24, -0.19);
  const ponytail = cn(0.09, 0.34, hair, 6);
  ponytail.position.set(0, -0.12, -0.06);
  ponytail.rotation.x = -2.35;
  const ribbonTail = bx(0.12, 0.28, 0.025, capeM, 0, -0.15, -0.03);
  ribbonTail.rotation.x = 0.35;
  hairTail.add(ponytail, ribbonTail);

  head.add(neck, cranium, jaw, earL, earR, hairCap, bangC, bangL, bangR, browL, browR, ewL, ewR, pupilL, pupilR, headband, hairTail);
  body.add(head);

  // Articulated Shoulder -> Upper Arm -> Elbow -> Forearm -> Hand
  const mkArm = (side: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.29, 0.48, 0);
    const upper = cy(0.072, 0.062, 0.3, tunic, 6);
    upper.position.y = -0.14;
    const elbow = new THREE.Group();
    elbow.position.y = -0.28;
    const forearm = cy(0.064, 0.054, 0.26, bracerMat, 6);
    forearm.position.y = -0.13;
    const cuff = bx(0.14, 0.06, 0.14, trim, 0, -0.22, 0);
    const hand = sp(0.068, skin, 0, -0.28, 0.01);
    elbow.add(forearm, cuff, hand);
    shoulder.add(upper, elbow);
    body.add(shoulder);
    return { shoulder, elbow };
  };
  const { shoulder: armL, elbow: elbowL } = mkArm(1);
  const { shoulder: armR, elbow: elbowR } = mkArm(-1);

  // Multi-part reactive 3D Weapon attached to right hand (elbowR)
  const sword = new THREE.Group();
  sword.position.set(0, -0.28, 0.05);
  const pommel = sp(0.055, guardMat, 0, -0.18, 0);
  const grip = cy(0.034, 0.038, 0.24, boot, 6);
  grip.position.y = -0.04;
  const guardCore = bx(0.32, 0.06, 0.11, guardMat, 0, 0.09, 0);
  const fangL = cn(0.04, 0.16, guardMat, 5);
  fangL.position.set(0.18, 0.14, 0);
  fangL.rotation.z = -0.45;
  fangL.visible = false;
  const fangR = cn(0.04, 0.16, guardMat, 5);
  fangR.position.set(-0.18, 0.14, 0);
  fangR.rotation.z = 0.45;
  fangR.visible = false;

  const bladeGroup = new THREE.Group();
  bladeGroup.position.y = 0.11;
  const bladeCore = bx(0.075, 1.06, 0.15, steel, 0, 0.53, 0);
  const bladeEdge = bx(0.042, 1.08, 0.175, edgeMat, 0, 0.54, 0);
  const bladeFuller = bx(0.088, 0.84, 0.05, edgeMat, 0, 0.46, 0);
  bladeFuller.visible = false;
  const bladePoint = cn(0.088, 0.24, edgeMat, 4);
  bladePoint.position.y = 1.18;
  bladePoint.rotation.y = Math.PI * 0.25;
  bladeGroup.add(bladeCore, bladeEdge, bladeFuller, bladePoint);

  const tip = new THREE.Object3D();
  tip.position.y = 1.42;
  sword.add(pommel, grip, guardCore, fangL, fangR, bladeGroup, tip);
  sword.rotation.x = 1.25;
  sword.userData = {
    steel,
    edgeMat,
    guardMat,
    bladeGroup,
    bladeFuller,
    fangL,
    fangR,
    trailColor: 0x9ff0ff,
  };
  elbowR.add(sword);

  // Articulated Hip -> Thigh -> Knee -> Shin -> Wayfarer Boot
  const legs: THREE.Group[] = [];
  const knees: THREE.Group[] = [];
  for (const side of [1, -1]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.13, 0.84, 0);
    const thigh = cy(0.095, 0.08, 0.4, pantsMat, 6);
    thigh.position.y = -0.2;
    const knee = new THREE.Group();
    knee.position.y = -0.4;
    const kneePad = bx(0.14, 0.11, 0.15, chestMat, 0, -0.02, 0.03);
    const shin = cy(0.082, 0.07, 0.36, boot, 6);
    shin.position.y = -0.2;
    const bootCuff = bx(0.16, 0.07, 0.18, trim, 0, -0.1, 0);
    const foot = bx(0.16, 0.13, 0.29, boot, 0, -0.39, 0.05);
    knee.add(kneePad, shin, bootCuff, foot);
    hip.add(thigh, knee);
    root.add(hip);
    legs.push(hip);
    knees.push(knee);
  }

  // Wind-Wing Glider rig (preserved & detailed)
  const glider = new THREE.Group();
  glider.position.set(0, 1.75, 0);
  glider.visible = false;
  const gCloth = mk(mats, 0xe8f6ff, { e: 0x5bc8ff, ei: 0.45, r: 0.45 });
  const gFrame = mk(mats, 0x7c5333, { r: 0.65 });
  const wingSpan = new THREE.Group();
  const wingMain = bx(2.65, 0.04, 0.86, gCloth, 0, 0, -0.05);
  const wingLTip = bx(0.55, 0.035, 0.62, trim, 1.48, -0.04, -0.12);
  wingLTip.rotation.z = -0.18;
  const wingRTip = bx(0.55, 0.035, 0.62, trim, -1.48, -0.04, -0.12);
  wingRTip.rotation.z = 0.18;
  wingSpan.add(wingMain, wingLTip, wingRTip);
  const spar = bx(2.8, 0.055, 0.06, gFrame, 0, 0.03, 0.25);
  const hL = bx(0.04, 0.5, 0.04, gFrame, 0.42, -0.25, 0.15);
  const hR = bx(0.04, 0.5, 0.04, gFrame, -0.42, -0.25, 0.15);
  glider.add(wingSpan, spar, hL, hR);
  root.add(glider);

  root.userData.gearMats = { tunic, chestMat, capeM, trim, bracerMat, charmMat, charmGlow };

  Object.assign(parts, {
    body,
    chest,
    head,
    hairTail,
    armL,
    armR,
    elbowL,
    elbowR,
    kneeL: knees[0],
    kneeR: knees[1],
    pauldronL,
    pauldronR,
    charmOrb,
    sword,
    tip,
    cape,
    capeTip,
    glider,
  });

  const model: Model = { root, parts, legs, knees, mats };
  applyPlayerGear(model, { weapon: "rustblade", armor: "wanderrags", charm: null });
  return model;
}

/** Visually updates the Wayfarer's 3D blade, armor plates, cloak, pauldrons, and charm orb! */
export function applyPlayerGear(model: Model, equipped: Record<Slot, string | null>) {
  const sword = model.parts.sword;
  const gm = model.root.userData.gearMats as {
    tunic: THREE.MeshStandardMaterial;
    chestMat: THREE.MeshStandardMaterial;
    capeM: THREE.MeshStandardMaterial;
    trim: THREE.MeshStandardMaterial;
    bracerMat: THREE.MeshStandardMaterial;
    charmMat: THREE.MeshStandardMaterial;
    charmGlow: THREE.Sprite;
  } | undefined;
  if (!sword || !gm) return;

  const wSpec = WEAPON_SPECS[equipped.weapon ?? "rustblade"] ?? WEAPON_SPECS.rustblade;
  const sd = sword.userData as {
    steel: THREE.MeshStandardMaterial;
    edgeMat: THREE.MeshStandardMaterial;
    guardMat: THREE.MeshStandardMaterial;
    bladeGroup: THREE.Group;
    bladeFuller: THREE.Mesh;
    fangL: THREE.Mesh;
    fangR: THREE.Mesh;
    trailColor: number;
  };
  sd.steel.color.setHex(wSpec.weaponColor);
  sd.edgeMat.color.setHex(wSpec.weaponEdge);
  sd.edgeMat.emissive.setHex(wSpec.weaponEmissive);
  sd.edgeMat.emissiveIntensity = wSpec.weaponEmissiveIntensity;
  sd.edgeMat.userData.e = new THREE.Color(wSpec.weaponEmissive);
  sd.edgeMat.userData.ei = wSpec.weaponEmissiveIntensity;
  sd.guardMat.color.setHex(wSpec.guardColor);
  sd.bladeGroup.scale.set(wSpec.bladeScale[0], wSpec.bladeScale[1], wSpec.bladeScale[2]);
  sd.bladeFuller.visible = wSpec.fullerVisible;
  sd.fangL.visible = wSpec.fangGuard;
  sd.fangR.visible = wSpec.fangGuard;
  sd.trailColor = wSpec.trailColor;

  const aSpec = ARMOR_SPECS[equipped.armor ?? "wanderrags"] ?? ARMOR_SPECS.wanderrags;
  gm.tunic.color.setHex(aSpec.tunic);
  gm.chestMat.color.setHex(aSpec.chestplate);
  gm.chestMat.metalness = aSpec.chestMetal;
  gm.capeM.color.setHex(aSpec.cape);
  gm.capeM.emissive.setHex(aSpec.capeEmissive);
  gm.capeM.userData.e = new THREE.Color(aSpec.capeEmissive);
  gm.trim.color.setHex(aSpec.capeTrim);
  gm.bracerMat.color.setHex(aSpec.bracer);
  model.parts.pauldronL.scale.setScalar(aSpec.pauldronScale);
  model.parts.pauldronR.scale.setScalar(aSpec.pauldronScale);

  const charmId = equipped.charm;
  const charmOrb = model.parts.charmOrb;
  if (charmId && CHARM_COLORS[charmId]) {
    const col = CHARM_COLORS[charmId];
    charmOrb.visible = true;
    gm.charmMat.color.setHex(col);
    gm.charmMat.emissive.setHex(col);
    gm.charmMat.userData.e = new THREE.Color(col);
    gm.charmGlow.material.color.setHex(col);
  } else {
    charmOrb.visible = false;
  }
}

/* ------------ Vesper (Companion / Mount / Sovereign Spirit) ------------ */
export function buildVesper(): Model {
  const root = new THREE.Group(), mats: THREE.MeshStandardMaterial[] = [], parts: Record<string, THREE.Object3D> = {};
  const fur = mk(mats, 0x262134, { r: 0.78 });
  const ruff = mk(mats, 0x38304c, { r: 0.75 });
  const cream = mk(mats, 0xede2cf, { r: 0.7 });
  const amber = mk(mats, 0xffaa3b, { e: 0xff7a1a, ei: 1.35, r: 0.28 });
  const hornMat = mk(mats, 0xffe4a8, { e: 0xffb84a, ei: 0.85, r: 0.3, m: 0.35 });

  const body = new THREE.Group();
  body.position.y = 0.64;
  root.add(body);

  // Sculpted ribcage, waist, chest mane & spirit runes
  const ribcage = bx(0.52, 0.42, 0.62, fur, 0, 0.05, 0.2);
  const haunch = bx(0.46, 0.36, 0.56, fur, 0, 0.02, -0.32);
  const belly = bx(0.42, 0.16, 0.94, cream, 0, -0.14, -0.04);
  const chestMane = sp(0.32, ruff, 0, 0.1, 0.44, 10);
  const crestBack = bx(0.11, 0.08, 0.82, amber, 0, 0.27, -0.02);
  const runeFlankL = bx(0.04, 0.12, 0.36, amber, 0.26, 0.08, 0.18);
  const runeFlankR = bx(0.04, 0.12, 0.36, amber, -0.26, 0.08, 0.18);
  body.add(ribcage, haunch, belly, chestMane, crestBack, runeFlankL, runeFlankR);

  // Lupine spirit head with articulated jaw, independent ears, and spirit horn
  const head = new THREE.Group();
  head.position.set(0, 0.28, 0.62);
  const skull = bx(0.36, 0.3, 0.36, fur, 0, 0.06, 0.08);
  const snout = bx(0.22, 0.14, 0.28, cream, 0, 0.0, 0.32);
  const nose = sp(0.045, fur, 0, 0.05, 0.46);
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.06, 0.18);
  jaw.add(bx(0.18, 0.07, 0.24, cream, 0, -0.02, 0.1));
  const spiritHorn = cn(0.05, 0.26, hornMat, 5);
  spiritHorn.position.set(0, 0.28, 0.18);
  spiritHorn.rotation.x = 0.45;

  const earL = new THREE.Group();
  earL.position.set(0.14, 0.2, 0.02);
  const eMeshL = cn(0.085, 0.28, fur, 4);
  eMeshL.position.y = 0.12;
  const eTuftL = cn(0.045, 0.12, amber, 4);
  eTuftL.position.y = 0.26;
  earL.add(eMeshL, eTuftL);
  earL.rotation.set(-0.18, 0, -0.2);

  const earR = new THREE.Group();
  earR.position.set(-0.14, 0.2, 0.02);
  const eMeshR = cn(0.085, 0.28, fur, 4);
  eMeshR.position.y = 0.12;
  const eTuftR = cn(0.045, 0.12, amber, 4);
  eTuftR.position.y = 0.26;
  earR.add(eMeshR, eTuftR);
  earR.rotation.set(-0.18, 0, 0.2);

  const eyeL = sp(0.048, amber, 0.13, 0.1, 0.24);
  const eyeR = sp(0.048, amber, -0.13, 0.1, 0.24);
  head.add(skull, snout, nose, jaw, spiritHorn, earL, earR, eyeL, eyeR);
  body.add(head);

  // 4 Articulated 2-segment legs (upper limb + hock/paw)
  const legs: THREE.Group[] = [];
  const knees: THREE.Group[] = [];
  for (const [lx, lz] of [[0.2, 0.36], [-0.2, 0.36], [0.2, -0.4], [-0.2, -0.4]]) {
    const hip = new THREE.Group();
    hip.position.set(lx, 0.56, lz);
    const upper = cy(0.085, 0.068, 0.3, fur, 6);
    upper.position.y = -0.14;
    const hock = new THREE.Group();
    hock.position.y = -0.28;
    const lower = cy(0.065, 0.055, 0.26, cream, 6);
    lower.position.y = -0.13;
    const paw = bx(0.13, 0.09, 0.17, cream, 0, -0.25, 0.03);
    hock.add(lower, paw);
    hip.add(upper, hock);
    root.add(hip);
    legs.push(hip);
    knees.push(hock);
  }

  // Flowing 4-segment plumed spirit tail
  const tail: THREE.Group[] = [];
  let tp: THREE.Object3D = body;
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Group();
    seg.position.set(0, i === 0 ? 0.14 : 0, i === 0 ? -0.58 : -0.26);
    const m = i >= 2 ? amber : i === 1 ? cream : fur;
    const plume = sp(0.15 - i * 0.02, m, 0, 0, -0.13);
    plume.scale.set(0.85, 0.85, 1.35);
    seg.add(plume);
    tp.add(seg);
    tp = seg;
    tail.push(seg);
  }

  // Multi-pinion luminous spirit wings with articulated outer tips
  const wings = new THREE.Group();
  wings.position.set(0, 0.24, 0.14);
  wings.visible = false;
  const wingMat = new THREE.MeshBasicMaterial({
    color: 0xffb84a,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const buildSpiritWing = (dir: number) => {
    const rootW = new THREE.Group();
    const innerSpan = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.045, 0.56), wingMat);
    innerSpan.position.set(dir * 0.48, 0.04, -0.04);
    const outerTip = new THREE.Group();
    outerTip.position.set(dir * 0.92, 0.06, -0.06);
    for (let p = 0; p < 3; p++) {
      const feather = new THREE.Mesh(new THREE.BoxGeometry(0.78 - p * 0.12, 0.035, 0.18), wingMat);
      feather.position.set(dir * (0.36 - p * 0.05), 0, -p * 0.16);
      feather.rotation.y = dir * (-0.12 - p * 0.14);
      outerTip.add(feather);
    }
    rootW.add(innerSpan, outerTip);
    return { rootW, outerTip };
  };
  const { rootW: wLg, outerTip: wLTip } = buildSpiritWing(1);
  const { rootW: wRg, outerTip: wRTip } = buildSpiritWing(-1);
  wings.add(wLg, wRg);
  body.add(wings);

  const halo = glowSprite(0xffa030, 2.2, 0);
  halo.position.y = 0.8;
  root.add(halo);

  const wmHolder = new THREE.Object3D();
  wmHolder.userData.m = wingMat;
  Object.assign(parts, { body, head, jaw, earL, earR, wings, wLg, wRg, wLTip, wRTip, wm: wmHolder, halo });
  return { root, parts, legs, knees, tail, mats };
}

/* ------------ Open-World AI Beasts ------------ */
const PALETTE = [
  { a: 0x7c6a52, b: 0xc8b48a, e: 0xffa040 }, // Grasslands
  { a: 0xb8844a, b: 0xe8c488, e: 0xff6a20 }, // Sunscorch Dunes
  { a: 0x3c6878, b: 0x8cc8d0, e: 0x4af0ff }, // Tideglass Reef
  { a: 0x585068, b: 0xb8c0d8, e: 0xb080ff }, // Starfall Crags
];

export function buildEnemy(kind: string, tintHex = 0x777777, biome = 0): Model {
  const m = buildBeast(kind, biome, 1);
  if (m.mats[0] && kind !== "grazer") {
    m.mats[0].color.lerp(new THREE.Color(tintHex), 0.55);
  }
  return m;
}

export function buildBeast(kind: string, biome: number, scale = 1): Model {
  const root = new THREE.Group(), mats: THREE.MeshStandardMaterial[] = [], parts: Record<string, THREE.Object3D> = {};
  const pal = PALETTE[biome % 4];
  const legs: THREE.Group[] = [];
  const knees: THREE.Group[] = [];
  const tail: THREE.Group[] = [];
  const main = mk(mats, pal.a, { r: 0.72 });
  const sec = mk(mats, pal.b, { r: 0.65 });
  const glow = mk(mats, pal.e, { e: pal.e, ei: 1.5, r: 0.25 });
  const dark = mk(mats, 0x241f28, { r: 0.55, m: 0.2 });

  if (kind === "grazer") {
    const fur = mk(mats, 0xd8cdb4, { r: 0.85 });
    const fleece = mk(mats, 0xf2ead8, { r: 0.9 });
    const body = new THREE.Group();
    body.position.y = 0.72;
    root.add(body);
    body.add(
      sp(0.46, fleece, 0, 0.08, 0.08, 10),
      sp(0.4, fur, 0, 0.04, -0.28, 10),
      bx(0.56, 0.36, 0.88, fleece, 0, 0.04, -0.08),
    );
    const head = new THREE.Group();
    head.position.set(0, 0.34, 0.58);
    const neck = cy(0.13, 0.17, 0.28, fur, 6);
    neck.position.set(0, -0.06, -0.06);
    neck.rotation.x = 0.4;
    const skull = bx(0.28, 0.26, 0.38, fur, 0, 0.05, 0.12);
    const hL = cn(0.055, 0.26, dark, 5);
    hL.position.set(0.13, 0.22, 0.04);
    hL.rotation.set(-0.35, 0, -0.35);
    const hR = cn(0.055, 0.26, dark, 5);
    hR.position.set(-0.13, 0.22, 0.04);
    hR.rotation.set(-0.35, 0, 0.35);
    const earL = bx(0.12, 0.05, 0.07, fur, 0.19, 0.1, 0.04);
    const earR = bx(0.12, 0.05, 0.07, fur, -0.19, 0.1, 0.04);
    head.add(neck, skull, hL, hR, earL, earR, sp(0.04, dark, 0.12, 0.09, 0.28), sp(0.04, dark, -0.12, 0.09, 0.28));
    body.add(head);
    for (const [lx, lz] of [[0.22, 0.34], [-0.22, 0.34], [0.22, -0.36], [-0.22, -0.36]]) {
      const hip = new THREE.Group();
      hip.position.set(lx, 0.62, lz);
      hip.add(cy(0.075, 0.06, 0.32, fur, 6).translateY(-0.16));
      const hock = new THREE.Group();
      hock.position.y = -0.32;
      hock.add(cy(0.055, 0.05, 0.28, dark, 6).translateY(-0.14));
      hip.add(hock);
      root.add(hip);
      legs.push(hip);
      knees.push(hock);
    }
    parts.body = body;
    parts.head = head;
    parts.earL = earL;
    parts.earR = earR;
  } else if (kind === "skitter") {
    // Raptorial chitin predator with snapping mandibles & multi-jointed legs
    const body = new THREE.Group();
    body.position.y = 0.56;
    root.add(body);
    body.add(
      bx(0.56, 0.34, 0.78, main, 0, 0.04, 0.06),
      bx(0.46, 0.28, 0.48, dark, 0, 0.08, -0.42),
    );
    for (let i = 0; i < 4; i++) {
      const spine = cn(0.075, 0.34, glow, 4);
      spine.position.set(0, 0.32, 0.28 - i * 0.24);
      spine.rotation.x = -0.38;
      body.add(spine);
    }
    const head = new THREE.Group();
    head.position.set(0, 0.06, 0.56);
    head.add(
      bx(0.4, 0.26, 0.36, main, 0, 0.02, 0.1),
      sp(0.065, glow, 0.15, 0.09, 0.24),
      sp(0.065, glow, -0.15, 0.09, 0.24),
      sp(0.04, glow, 0.11, 0.14, 0.16),
      sp(0.04, glow, -0.11, 0.14, 0.16),
    );
    const jawL = new THREE.Group();
    jawL.position.set(0.14, -0.05, 0.24);
    const fangL = cn(0.055, 0.28, sec, 4);
    fangL.position.set(0.02, 0, 0.12);
    fangL.rotation.set(1.55, -0.28, 0);
    jawL.add(fangL);

    const jawR = new THREE.Group();
    jawR.position.set(-0.14, -0.05, 0.24);
    const fangR = cn(0.055, 0.28, sec, 4);
    fangR.position.set(-0.02, 0, 0.12);
    fangR.rotation.set(1.55, 0.28, 0);
    jawR.add(fangR);

    head.add(jawL, jawR);
    body.add(head);

    for (const [lx, lz] of [[0.32, 0.34], [-0.32, 0.34], [0.34, -0.32], [-0.34, -0.32]]) {
      const s = Math.sign(lx);
      const hip = new THREE.Group();
      hip.position.set(lx, 0.54, lz);
      const femur = bx(0.11, 0.32, 0.12, sec, s * 0.08, -0.1, 0);
      femur.rotation.z = s * -0.45;
      const knee = new THREE.Group();
      knee.position.set(s * 0.16, -0.24, 0);
      const tibia = cn(0.065, 0.38, dark, 5);
      tibia.position.y = -0.16;
      tibia.rotation.x = Math.PI;
      knee.add(tibia);
      hip.add(femur, knee);
      root.add(hip);
      legs.push(hip);
      knees.push(knee);
    }
    let tp: THREE.Object3D = body;
    for (let i = 0; i < 3; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, 0.08, i === 0 ? -0.64 : -0.32);
      seg.add(bx(0.24 - i * 0.05, 0.16, 0.32, i === 2 ? glow : sec, 0, 0, -0.16));
      tp.add(seg);
      tp = seg;
      tail.push(seg);
    }
    Object.assign(parts, { body, head, jawL, jawR });
  } else if (kind === "horn") {
    // Plated Charger Behemoth with twin sweeping gore horns & armored shoulder hump
    const body = new THREE.Group();
    body.position.y = 1.1;
    root.add(body);
    body.add(
      bx(1.18, 0.92, 1.72, main, 0, 0.1, 0),
      sp(0.72, sec, 0, 0.46, 0.36, 10),
      bx(1.26, 0.38, 0.72, dark, 0, 0.42, 0.32),
      bx(0.28, 0.18, 1.48, glow, 0, 0.64, -0.05),
    );
    const head = new THREE.Group();
    head.position.set(0, 0.12, 1.08);
    head.add(
      bx(0.78, 0.64, 0.76, main, 0, 0, 0.2),
      bx(0.84, 0.24, 0.56, sec, 0, 0.26, 0.18),
      sp(0.09, glow, 0.32, 0.12, 0.44),
      sp(0.09, glow, -0.32, 0.12, 0.44),
    );
    const hL = cn(0.15, 1.05, sec, 6);
    hL.position.set(0.38, 0.34, 0.54);
    hL.rotation.set(1.15, 0, -0.32);
    const hR = cn(0.15, 1.05, sec, 6);
    hR.position.set(-0.38, 0.34, 0.54);
    hR.rotation.set(1.15, 0, 0.32);
    const nasalHorn = cn(0.13, 0.62, glow, 5);
    nasalHorn.position.set(0, 0.28, 0.68);
    nasalHorn.rotation.x = 0.95;
    head.add(hL, hR, nasalHorn);
    body.add(head);

    for (const [lx, lz] of [[0.48, 0.58], [-0.48, 0.58], [0.48, -0.58], [-0.48, -0.58]]) {
      const hip = new THREE.Group();
      hip.position.set(lx, 0.96, lz);
      hip.add(bx(0.34, 0.52, 0.36, main, 0, -0.24, 0));
      const knee = new THREE.Group();
      knee.position.y = -0.48;
      knee.add(
        bx(0.3, 0.44, 0.32, sec, 0, -0.22, 0),
        bx(0.36, 0.14, 0.4, dark, 0, -0.42, 0.04),
      );
      hip.add(knee);
      root.add(hip);
      legs.push(hip);
      knees.push(knee);
    }
    const tSeg = new THREE.Group();
    tSeg.position.set(0, 0.12, -0.88);
    tSeg.add(bx(0.24, 0.22, 0.56, sec, 0, 0, -0.26), sp(0.18, dark, 0, 0, -0.56));
    body.add(tSeg);
    tail.push(tSeg);
    parts.body = body;
    parts.head = head;
  } else if (kind === "kite") {
    // Wyvern-Raptor with two-stage articulated wings & hooked beak
    const body = new THREE.Group();
    body.position.y = 0;
    root.add(body);
    body.add(
      sp(0.46, main, 0, 0, 0.08, 10),
      bx(0.56, 0.38, 0.98, main, 0, 0, -0.02),
      bx(0.36, 0.16, 0.72, sec, 0, -0.16, 0.04),
    );
    const head = new THREE.Group();
    head.position.set(0, 0.12, 0.62);
    const skull = sp(0.24, sec, 0, 0.04, 0.08);
    const beak = cn(0.13, 0.52, glow, 4);
    beak.position.set(0, 0, 0.38);
    beak.rotation.x = 1.62;
    const crest = cn(0.08, 0.38, glow, 4);
    crest.position.set(0, 0.22, -0.08);
    crest.rotation.x = -0.85;
    head.add(skull, beak, crest, sp(0.055, glow, 0.15, 0.08, 0.18), sp(0.055, glow, -0.15, 0.08, 0.18));
    body.add(head);

    const mkKiteWing = (dir: number) => {
      const inner = new THREE.Group();
      inner.position.set(dir * 0.28, 0.12, 0.08);
      inner.add(
        bx(1.15, 0.07, 0.68, sec, dir * 0.58, 0, -0.04),
        bx(1.1, 0.09, 0.12, main, dir * 0.56, 0.03, 0.26),
      );
      const outer = new THREE.Group();
      outer.position.set(dir * 1.14, 0, 0);
      outer.add(
        bx(1.05, 0.055, 0.52, main, dir * 0.52, 0, -0.08),
        bx(0.52, 0.045, 0.34, glow, dir * 1.05, 0, -0.16),
      );
      inner.add(outer);
      body.add(inner);
      return { inner, outer };
    };
    const { inner: wL, outer: wLTip } = mkKiteWing(1);
    const { inner: wR, outer: wRTip } = mkKiteWing(-1);

    // Tucked talons
    for (const s of [1, -1]) {
      const talon = new THREE.Group();
      talon.position.set(s * 0.18, -0.22, -0.06);
      talon.add(bx(0.09, 0.24, 0.09, dark, 0, -0.12, 0), bx(0.14, 0.08, 0.18, glow, 0, -0.24, 0.05));
      body.add(talon);
      legs.push(talon);
    }

    let tp: THREE.Object3D = body;
    for (let i = 0; i < 3; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, 0, i === 0 ? -0.54 : -0.44);
      seg.add(bx(0.24 - i * 0.05, 0.08, 0.44, i === 2 ? glow : main, 0, 0, -0.22));
      if (i === 2) {
        seg.add(bx(0.56, 0.04, 0.24, glow, 0, 0, -0.4));
      }
      tp.add(seg);
      tp = seg;
      tail.push(seg);
    }
    Object.assign(parts, { body, head, wL, wR, wLTip, wRTip });
  } else if (kind === "colossus") {
    // Ancient Basalt Golem with articulated boulder elbows, knees, and glowing crystal spires
    const rock = mk(mats, 0x5c5864, { r: 0.92 });
    const moss = mk(mats, pal.a, { r: 0.85 });
    const body = new THREE.Group();
    body.position.y = 2.0;
    root.add(body);
    body.add(
      bx(1.88, 1.62, 1.34, rock, 0, 0.32, 0),
      bx(2.28, 0.62, 1.48, moss, 0, 1.08, 0),
      bx(1.25, 0.42, 1.05, dark, 0, -0.52, 0),
    );
    const core = sp(0.42, glow, 0, 0.46, 0.72);
    body.add(core);
    for (let i = 0; i < 5; i++) {
      const cr = cn(0.22, 0.95 + (i % 2) * 0.28, glow, 5);
      cr.position.set((i - 2) * 0.44, 1.56, -0.28 - (i % 2) * 0.14);
      cr.rotation.z = (i - 2) * -0.18;
      cr.rotation.x = -0.22;
      body.add(cr);
    }
    const head = new THREE.Group();
    head.position.set(0, 1.35, 0.34);
    head.add(
      bx(0.84, 0.68, 0.76, rock, 0, 0.12, 0.1),
      bx(0.62, 0.16, 0.22, glow, 0, 0.16, 0.46),
    );
    body.add(head);

    const mkGolemArm = (side: number) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 1.32, 0.98, 0);
      shoulder.add(
        sp(0.42, moss, side * 0.08, 0.08, 0),
        bx(0.56, 0.92, 0.58, rock, side * 0.08, -0.46, 0),
      );
      const elbow = new THREE.Group();
      elbow.position.set(side * 0.1, -0.92, 0);
      elbow.add(
        bx(0.68, 0.96, 0.68, rock, 0, -0.46, 0.05),
        bx(0.76, 0.36, 0.76, glow, 0, -0.88, 0.08),
      );
      shoulder.add(elbow);
      body.add(shoulder);
      return { shoulder, elbow };
    };
    const { shoulder: armL, elbow: elbowL } = mkGolemArm(1);
    const { shoulder: armR, elbow: elbowR } = mkGolemArm(-1);

    for (const s of [1, -1]) {
      const hip = new THREE.Group();
      hip.position.set(s * 0.58, 1.62, 0);
      hip.add(bx(0.66, 0.86, 0.74, rock, 0, -0.42, 0));
      const knee = new THREE.Group();
      knee.position.y = -0.84;
      knee.add(
        bx(0.72, 0.82, 0.82, rock, 0, -0.4, 0.04),
        bx(0.8, 0.24, 0.92, moss, 0, -0.74, 0.08),
      );
      hip.add(knee);
      root.add(hip);
      legs.push(hip);
      knees.push(knee);
    }
    Object.assign(parts, { body, head, armL, armR, elbowL, elbowR, core });
  }
  if (parts.body) parts.body.userData.baseY = parts.body.position.y;
  root.scale.setScalar(scale);
  return { root, parts, legs, knees, tail, mats };
}

/* ------------ World Boss: The Warden of the Shattered Crown ------------ */
export function buildWarden(): Model {
  const root = new THREE.Group(), mats: THREE.MeshStandardMaterial[] = [], parts: Record<string, THREE.Object3D> = {};
  const obs = mk(mats, 0x1b1926, { r: 0.52, m: 0.35 });
  const gold = mk(mats, 0xd8a84e, { m: 0.72, r: 0.28 });
  const rune = mk(mats, 0x6af0ff, { e: 0x3ad8ff, ei: 1.85, r: 0.2 });
  const fire = mk(mats, 0xff6a30, { e: 0xff4a10, ei: 1.55, r: 0.28 });

  const body = new THREE.Group();
  body.position.y = 3.2;
  root.add(body);
  body.add(
    bx(2.65, 2.45, 1.65, obs, 0, 0.62, 0),
    bx(3.25, 0.85, 1.88, gold, 0, 1.72, 0),
    bx(1.88, 0.52, 1.82, gold, 0, -0.48, 0),
    bx(0.36, 2.2, 1.72, rune, 0.88, 0.62, 0),
    bx(0.36, 2.2, 1.72, rune, -0.88, 0.62, 0),
  );

  // Exposed Sovereign Core + spinning astral rune ring
  const core = sp(0.62, rune, 0, 0.82, 0.88, 12);
  const runeRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.07, 6, 20), gold);
  runeRing.position.set(0, 0.82, 0.9);
  const coreGlow = glowSprite(0x6af0ff, 4.5, 0.9);
  coreGlow.position.set(0, 0.82, 1.0);
  body.add(core, runeRing, coreGlow);

  // Crowned Titan Head
  const head = new THREE.Group();
  head.position.set(0, 2.32, 0.12);
  head.add(
    bx(1.14, 1.04, 1.04, obs, 0, 0.32, 0),
    bx(1.22, 0.24, 1.12, gold, 0, 0.78, 0),
    bx(0.28, 0.16, 0.14, fire, 0.28, 0.36, 0.54),
    bx(0.28, 0.16, 0.14, fire, -0.28, 0.36, 0.54),
  );
  for (let i = 0; i < 5; i++) {
    const c = cn(0.16, 1.12 + (i === 2 ? 0.55 : 0), i === 2 ? rune : gold, 5);
    c.position.set((i - 2) * 0.32, 1.24, (i === 2 ? 0.12 : 0));
    c.rotation.z = (i - 2) * -0.14;
    head.add(c);
  }
  body.add(head);

  // Articulated Titan Arms + Elbows + Colossal Sovereign Greatsword
  const mkTitanArm = (side: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 1.92, 1.62, 0);
    const pauldron = bx(1.12, 0.78, 1.16, gold, side * 0.12, 0.16, 0);
    pauldron.rotation.z = side * -0.22;
    const upper = bx(0.76, 1.38, 0.82, obs, side * 0.08, -0.68, 0);
    const elbow = new THREE.Group();
    elbow.position.set(side * 0.1, -1.36, 0);
    const forearm = bx(0.84, 1.38, 0.88, obs, 0, -0.68, 0.05);
    const gauntlet = bx(0.92, 0.42, 0.94, gold, 0, -1.12, 0.06);
    const runeVein = bx(0.94, 0.96, 0.2, rune, 0, -0.65, 0.06);
    elbow.add(forearm, gauntlet, runeVein);
    shoulder.add(pauldron, upper, elbow);
    body.add(shoulder);
    return { shoulder, elbow };
  };
  const { shoulder: armL, elbow: elbowL } = mkTitanArm(1);
  const { shoulder: armR, elbow: elbowR } = mkTitanArm(-1);

  const weapon = new THREE.Group();
  weapon.position.set(0, -1.32, 0.25);
  weapon.add(
    bx(0.24, 1.2, 0.24, gold, 0, -0.2, 0),
    bx(1.48, 0.26, 0.46, gold, 0, 0.42, 0),
    bx(0.24, 4.3, 0.62, obs, 0, 2.55, 0),
    bx(0.28, 4.0, 0.18, fire, 0, 2.55, 0),
    cn(0.32, 0.85, fire, 4).translateY(4.95),
  );
  weapon.rotation.x = 1.3;
  elbowR.add(weapon);

  // Articulated Titan Legs + Knees
  const legs: THREE.Group[] = [];
  const knees: THREE.Group[] = [];
  for (const s of [1, -1]) {
    const hip = new THREE.Group();
    hip.position.set(s * 0.78, 3.0, 0);
    hip.add(bx(0.96, 1.56, 1.06, obs, 0, -0.78, 0));
    const knee = new THREE.Group();
    knee.position.y = -1.52;
    knee.add(
      bx(1.06, 0.36, 1.14, gold, 0, -0.05, 0.06),
      bx(0.98, 1.52, 1.12, obs, 0, -0.76, 0.04),
      bx(1.08, 0.38, 1.36, gold, 0, -1.42, 0.14),
    );
    hip.add(knee);
    root.add(hip);
    legs.push(hip);
    knees.push(knee);
  }
  body.userData.baseY = body.position.y;
  Object.assign(parts, { body, head, armL, armR, elbowL, elbowR, weapon, core, runeRing, coreGlow });
  return { root, parts, legs, knees, mats };
}

export function buildPylon(): Model {
  const root = new THREE.Group(), mats: THREE.MeshStandardMaterial[] = [];
  const stone = mk(mats, 0x2a2838, { r: 0.85 });
  const gold = mk(mats, 0xc99b42, { m: 0.65, r: 0.32 });
  const crys = mk(mats, 0x7af4ff, { e: 0x3ad8ff, ei: 2, r: 0.18 });
  root.add(
    bx(1.65, 2.2, 1.65, stone, 0, 1.1, 0),
    bx(1.82, 0.24, 1.82, gold, 0, 2.15, 0),
  );
  const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.92, 0), crys);
  c.position.y = 3.4;
  root.add(c);
  const g = glowSprite(0x6af0ff, 5, 0.9);
  g.position.y = 3.4;
  root.add(g);
  return { root, parts: { crystal: c, glow: g }, legs: [], mats };
}
