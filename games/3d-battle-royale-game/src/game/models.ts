import * as THREE from 'three';
import { getOperator, type AmmoType, type OperatorDef, type VehicleType, type WeaponId } from './data';

export const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 14);
const CYL_Z = new THREE.CylinderGeometry(1, 1, 1, 14).rotateX(Math.PI / 2);
const SPH = new THREE.SphereGeometry(1, 16, 12);
const CONE_Z = new THREE.ConeGeometry(1, 1, 12).rotateX(-Math.PI / 2);
const TORUS = new THREE.TorusGeometry(1, 0.22, 8, 18);

const matCache = new Map<number, THREE.MeshStandardMaterial>();
const pbrCache = new Map<string, THREE.MeshStandardMaterial>();
const basicCache = new Map<number, THREE.MeshBasicMaterial>();

export function mat(color: number): THREE.MeshStandardMaterial {
  let m = matCache.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.14 });
    matCache.set(color, m);
  }
  return m;
}

export function pbr(color: number, metalness = 0.55, roughness = 0.34, emissive = 0x000000, emissiveIntensity = 0): THREE.MeshStandardMaterial {
  const key = `${color}|${metalness}|${roughness}|${emissive}|${emissiveIntensity}`;
  let m = pbrCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, metalness, roughness, emissive, emissiveIntensity });
    pbrCache.set(key, m);
  }
  return m;
}

export function basic(color: number): THREE.MeshBasicMaterial {
  let m = basicCache.get(color);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color });
    basicCache.set(color, m);
  }
  return m;
}

export function bx(w: number, h: number, l: number, color: number, x = 0, y = 0, z = 0, unlit = false): THREE.Mesh {
  const m = new THREE.Mesh(BOX, unlit ? basic(color) : mat(color));
  m.scale.set(w, h, l);
  m.position.set(x, y, z);
  return m;
}

function mbx(w: number, h: number, l: number, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(BOX, material);
  m.scale.set(w, h, l);
  m.position.set(x, y, z);
  return m;
}

function cylZ(rx: number, ry: number, len: number, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(CYL_Z, material);
  m.scale.set(rx, ry, len);
  m.position.set(x, y, z);
  return m;
}

function cylY(r: number, h: number, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(CYL, material);
  m.scale.set(r, h, r);
  m.position.set(x, y, z);
  return m;
}

function sph(rx: number, ry: number, rz: number, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(SPH, material);
  m.scale.set(rx, ry, rz);
  m.position.set(x, y, z);
  return m;
}

/* ---------------- 10 Bespoke 3D Weapons ---------------- */
const weaponCache = new Map<WeaponId, THREE.Group>();

const GUNMETAL = () => pbr(0x232832, 0.78, 0.28);
const DARK_STEEL = () => pbr(0x131720, 0.82, 0.32);
const CHROME = () => pbr(0xd6dee8, 0.92, 0.16);
const POLYMER = () => pbr(0x181c24, 0.18, 0.72);
const WOOD = () => pbr(0x6e3f1d, 0.08, 0.65);
const OLIVE = () => pbr(0x2d3f2e, 0.25, 0.58);
const BRASS = () => pbr(0xd4a238, 0.88, 0.24);

function buildWeapon(id: WeaponId): THREE.Group {
  const g = new THREE.Group();
  const steel = GUNMETAL();
  const dark = DARK_STEEL();
  const chrome = CHROME();
  const poly = POLYMER();
  const wood = WOOD();
  const olive = OLIVE();
  const brass = BRASS();
  const sightGreen = pbr(0x4ade80, 0.1, 0.2, 0x4ade80, 1.4);
  const sightRed = pbr(0xff3b3b, 0.1, 0.2, 0xff2222, 1.5);
  const sightCyan = pbr(0x38bdf8, 0.2, 0.15, 0x38bdf8, 1.4);

  switch (id) {
    case 'knife': {
      // Tactical Combat Bowie: contoured G10 grip, pommel ring, crossguard, fuller, clip-point blade & serrations
      const pommel = new THREE.Mesh(TORUS, dark);
      pommel.scale.setScalar(0.024);
      pommel.rotation.y = Math.PI / 2;
      pommel.position.set(0, 0, 0.075);
      const grip = cylZ(0.022, 0.03, 0.14, poly, 0, 0, 0.0);
      const guard = mbx(0.032, 0.1, 0.018, dark, 0, 0, -0.075);
      const spine = mbx(0.014, 0.056, 0.28, chrome, 0, 0.004, -0.22);
      const bevel = mbx(0.007, 0.028, 0.28, pbr(0xf8fafc, 0.96, 0.1), 0, -0.02, -0.22);
      const fuller = mbx(0.017, 0.012, 0.2, dark, 0, 0.01, -0.2);
      const tip = new THREE.Mesh(CONE_Z, chrome);
      tip.scale.set(0.01, 0.032, 0.11);
      tip.position.set(0, -0.002, -0.41);
      g.add(pommel, grip, guard, spine, bevel, fuller, tip);
      for (let i = 0; i < 4; i++) {
        g.add(mbx(0.015, 0.014, 0.016, dark, 0, 0.034, -0.11 - i * 0.028));
      }
      break;
    }

    case 'axe': {
      // Breacher Fire Axe: hickory shaft, rubber grip bands, crimson forged head, chrome bevel & rear spike
      const shaft = cylZ(0.022, 0.028, 0.86, wood, 0, 0, -0.32);
      const grip1 = cylZ(0.025, 0.031, 0.18, poly, 0, 0, 0.01);
      const grip2 = cylZ(0.024, 0.03, 0.12, poly, 0, 0, -0.22);
      const collar = mbx(0.054, 0.09, 0.13, pbr(0xdc2626, 0.45, 0.38), 0, 0.01, -0.66);
      const cheek = mbx(0.036, 0.19, 0.16, pbr(0xdc2626, 0.48, 0.35), 0, -0.06, -0.66);
      const edge = mbx(0.016, 0.23, 0.055, chrome, 0, -0.08, -0.73);
      edge.rotation.x = 0.08;
      const spike = new THREE.Mesh(CONE_Z, dark);
      spike.scale.set(0.022, 0.032, 0.14);
      spike.rotation.y = Math.PI;
      spike.position.set(0, 0.11, -0.66);
      const cap = cylZ(0.028, 0.032, 0.03, chrome, 0, 0, 0.11);
      g.add(shaft, grip1, grip2, collar, cheek, edge, spike, cap);
      break;
    }

    case 'pistol': {
      // M9 Tactical Sidearm: machined slide, cylindrical barrel, under-barrel laser module, angled grip & 3-dot tritium sights
      const frame = mbx(0.048, 0.042, 0.26, poly, 0, -0.015, -0.11);
      const slide = mbx(0.052, 0.054, 0.29, steel, 0, 0.028, -0.12);
      const port = mbx(0.055, 0.022, 0.065, brass, 0.002, 0.034, -0.09);
      const barrel = cylZ(0.014, 0.014, 0.33, dark, 0, 0.028, -0.155);
      const laser = mbx(0.034, 0.028, 0.085, dark, 0, -0.042, -0.19);
      const laserDot = cylZ(0.006, 0.006, 0.015, sightRed, 0, -0.042, -0.235);
      const grip = mbx(0.046, 0.135, 0.068, poly, 0, -0.095, -0.01);
      grip.rotation.x = 0.22;
      const magBase = mbx(0.05, 0.018, 0.075, dark, 0, -0.162, 0.005);
      const guard = mbx(0.016, 0.042, 0.065, poly, 0, -0.055, -0.075);
      const frontSight = mbx(0.01, 0.016, 0.014, sightGreen, 0, 0.06, -0.25);
      const rearL = mbx(0.009, 0.015, 0.014, sightGreen, -0.014, 0.06, 0.01);
      const rearR = mbx(0.009, 0.015, 0.014, sightGreen, 0.014, 0.06, 0.01);
      g.add(frame, slide, port, barrel, laser, laserDot, grip, magBase, guard, frontSight, rearL, rearR);
      break;
    }

    case 'smg': {
      // KRISS Vector SMG: Super-V downward mag housing, folding stock, suppressor, foregrip & holo sight
      const upper = mbx(0.062, 0.068, 0.44, steel, 0, 0.025, -0.18);
      const superV = mbx(0.058, 0.125, 0.13, poly, 0, -0.045, -0.25);
      superV.rotation.x = -0.16;
      const mag = mbx(0.036, 0.21, 0.048, dark, 0, -0.15, -0.27);
      mag.rotation.x = -0.22;
      const grip = mbx(0.046, 0.12, 0.06, poly, 0, -0.075, -0.03);
      grip.rotation.x = 0.18;
      const foregrip = cylY(0.017, 0.095, poly, 0, -0.105, -0.35);
      const suppressor = cylZ(0.024, 0.024, 0.22, dark, 0, 0.02, -0.49);
      const rail = mbx(0.042, 0.014, 0.34, dark, 0, 0.065, -0.18);
      // Holo optic
      const holoHood = mbx(0.05, 0.048, 0.085, dark, 0, 0.095, -0.14);
      const holoLens = mbx(0.036, 0.03, 0.01, sightRed, 0, 0.096, -0.14);
      // Skeleton stock
      const stockTop = mbx(0.034, 0.024, 0.22, poly, 0, 0.032, 0.14);
      const stockBot = mbx(0.03, 0.02, 0.22, poly, 0, -0.02, 0.14);
      stockBot.rotation.x = -0.16;
      const butt = mbx(0.044, 0.105, 0.026, poly, 0, 0.0, 0.25);
      g.add(upper, superV, mag, grip, foregrip, suppressor, rail, holoHood, holoLens, stockTop, stockBot, butt);
      break;
    }

    case 'ar': {
      // AK-47 Assault Rifle: stamped steel receiver, stained walnut furniture, gas tube + slant brake, curved 30rd banana mag
      const recv = mbx(0.064, 0.088, 0.38, steel, 0, 0.008, -0.15);
      const cover = cylZ(0.031, 0.028, 0.34, dark, 0, 0.052, -0.14);
      const handguard = mbx(0.062, 0.072, 0.24, wood, 0, 0.006, -0.46);
      const gasTube = cylZ(0.014, 0.014, 0.26, steel, 0, 0.048, -0.48);
      const barrel = cylZ(0.015, 0.015, 0.44, dark, 0, 0.008, -0.74);
      const fsb = mbx(0.02, 0.055, 0.03, dark, 0, 0.036, -0.9);
      const muzzle = cylZ(0.02, 0.02, 0.06, steel, 0, 0.008, -0.96);
      // Curved banana mag (2 angled segments)
      const mag1 = mbx(0.042, 0.13, 0.072, pbr(0xb45309, 0.25, 0.55), 0, -0.095, -0.25);
      mag1.rotation.x = -0.24;
      const mag2 = mbx(0.04, 0.12, 0.068, pbr(0xb45309, 0.25, 0.55), 0, -0.185, -0.295);
      mag2.rotation.x = -0.48;
      const grip = mbx(0.044, 0.12, 0.058, wood, 0, -0.085, -0.01);
      grip.rotation.x = 0.24;
      const stock = mbx(0.054, 0.105, 0.29, wood, 0, -0.02, 0.17);
      stock.rotation.x = 0.08;
      const butt = mbx(0.056, 0.115, 0.02, dark, 0, -0.032, 0.315);
      const sightDot = mbx(0.008, 0.012, 0.012, sightGreen, 0, 0.068, -0.9);
      g.add(recv, cover, handguard, gasTube, barrel, fsb, muzzle, mag1, mag2, grip, stock, butt, sightDot);
      break;
    }

    case 'shotgun': {
      // M1887 / Tactical Pump Combat Shotgun: stacked barrel + mag tube, ribbed pump forend, walnut stock & 4 red 12ga shells
      const recv = mbx(0.066, 0.088, 0.28, steel, 0, 0.01, -0.14);
      const barrel = cylZ(0.019, 0.019, 0.68, dark, 0, 0.035, -0.6);
      const magTube = cylZ(0.017, 0.017, 0.62, steel, 0, -0.002, -0.57);
      const clampRing = mbx(0.042, 0.062, 0.025, dark, 0, 0.016, -0.82);
      const pump = cylZ(0.03, 0.03, 0.24, wood, 0, -0.004, -0.48);
      const stockNeck = mbx(0.05, 0.072, 0.14, wood, 0, -0.025, 0.06);
      stockNeck.rotation.x = 0.2;
      const stock = mbx(0.054, 0.115, 0.24, wood, 0, -0.048, 0.22);
      const pad = mbx(0.056, 0.12, 0.025, poly, 0, -0.048, 0.345);
      const bead = sph(0.008, 0.008, 0.008, brass, 0, 0.058, -0.92);
      g.add(recv, barrel, magTube, clampRing, pump, stockNeck, stock, pad, bead);
      const shellMat = pbr(0xdc2626, 0.2, 0.45);
      for (let i = 0; i < 4; i++) {
        g.add(cylY(0.009, 0.046, shellMat, 0.038, 0.012, -0.07 - i * 0.035));
      }
      break;
    }

    case 'sniper': {
      // AWM Arctic Warfare Magnum: olive tactical chassis, fluted barrel + muzzle brake, folded bipod, bolt handle & 8x optic
      const chassis = mbx(0.062, 0.088, 0.62, olive, 0, 0.0, -0.26);
      const barrel = cylZ(0.018, 0.018, 0.78, dark, 0, 0.024, -0.92);
      const brake = mbx(0.044, 0.034, 0.095, steel, 0, 0.024, -1.32);
      const mag = mbx(0.044, 0.11, 0.11, dark, 0, -0.08, -0.24);
      const grip = mbx(0.048, 0.115, 0.06, olive, 0, -0.072, -0.01);
      grip.rotation.x = 0.16;
      const stock = mbx(0.058, 0.115, 0.3, olive, 0, -0.015, 0.19);
      const cheek = mbx(0.062, 0.045, 0.16, poly, 0, 0.055, 0.17);
      const bolt = cylZ(0.01, 0.01, 0.06, chrome, 0.045, 0.03, -0.09);
      bolt.rotation.y = Math.PI / 2;
      // 8x Telescopic Scope (tube + front/rear bells + glowing cyan objective lens)
      const scopeTube = cylZ(0.02, 0.02, 0.36, dark, 0, 0.105, -0.24);
      const bellF = cylZ(0.032, 0.032, 0.09, dark, 0, 0.105, -0.43);
      const bellR = cylZ(0.026, 0.026, 0.07, dark, 0, 0.105, -0.05);
      const lensF = cylZ(0.028, 0.028, 0.01, sightCyan, 0, 0.105, -0.476);
      const mount1 = mbx(0.036, 0.045, 0.024, steel, 0, 0.068, -0.15);
      const mount2 = mbx(0.036, 0.045, 0.024, steel, 0, 0.068, -0.33);
      // Folded bipod legs
      const bipodL = cylZ(0.009, 0.009, 0.24, dark, -0.034, -0.038, -0.68);
      const bipodR = cylZ(0.009, 0.009, 0.24, dark, 0.034, -0.038, -0.68);
      g.add(chassis, barrel, brake, mag, grip, stock, cheek, bolt, scopeTube, bellF, bellR, lensF, mount1, mount2, bipodL, bipodR);
      break;
    }

    case 'lmg': {
      // M60 Squad Automatic Weapon: heavy receiver, finned barrel + gas tube, olive box drum, brass ammo belt & carry handle
      const recv = mbx(0.084, 0.115, 0.56, steel, 0, 0.015, -0.24);
      const topCover = mbx(0.078, 0.032, 0.34, dark, 0, 0.082, -0.19);
      const handguard = mbx(0.078, 0.085, 0.28, poly, 0, 0.01, -0.64);
      const barrel = cylZ(0.022, 0.022, 0.56, dark, 0, 0.032, -0.98);
      const gasCyl = cylZ(0.016, 0.016, 0.42, steel, 0, -0.012, -0.91);
      const flashHider = cylZ(0.026, 0.026, 0.08, steel, 0, 0.032, -1.27);
      const boxMag = mbx(0.165, 0.135, 0.17, olive, -0.045, -0.1, -0.26);
      // Brass bullet belt feeding into receiver
      for (let i = 0; i < 5; i++) {
        g.add(cylZ(0.008, 0.008, 0.055, brass, -0.075 + i * 0.012, -0.02 + i * 0.016, -0.26).rotateY(Math.PI / 2));
      }
      const handle = mbx(0.024, 0.055, 0.14, poly, 0, 0.125, -0.34);
      const grip = mbx(0.048, 0.125, 0.062, poly, 0, -0.088, -0.01);
      grip.rotation.x = 0.2;
      const stock = mbx(0.068, 0.125, 0.28, wood, 0, -0.005, 0.17);
      const fsb = mbx(0.02, 0.065, 0.028, dark, 0, 0.068, -1.18);
      g.add(recv, topCover, handguard, barrel, gasCyl, flashHider, boxMag, handle, grip, stock, fsb);
      break;
    }

    case 'burst': {
      // FAMAS Bullpup Rifle: full-length signature carry-handle arch, rear bullpup mag, flash hider & integrated reflex optic
      const body = mbx(0.068, 0.095, 0.72, poly, 0, 0.0, -0.18);
      const archLegF = mbx(0.048, 0.075, 0.045, poly, 0, 0.075, -0.44);
      const archLegR = mbx(0.048, 0.075, 0.045, poly, 0, 0.075, 0.04);
      const archTop = mbx(0.05, 0.028, 0.54, poly, 0, 0.118, -0.2);
      const optic = mbx(0.042, 0.034, 0.1, dark, 0, 0.145, -0.2);
      const opticLens = mbx(0.032, 0.022, 0.01, sightCyan, 0, 0.145, -0.252);
      const barrel = cylZ(0.016, 0.016, 0.34, dark, 0, 0.01, -0.68);
      const flash = cylZ(0.022, 0.022, 0.07, steel, 0, 0.01, -0.86);
      const grip = mbx(0.046, 0.12, 0.058, poly, 0, -0.088, -0.12);
      grip.rotation.x = 0.18;
      // Bullpup magazine behind grip!
      const mag = mbx(0.042, 0.175, 0.072, steel, 0, -0.115, 0.11);
      mag.rotation.x = 0.08;
      const butt = mbx(0.07, 0.13, 0.04, dark, 0, 0.0, 0.2);
      g.add(body, archLegF, archLegR, archTop, optic, opticLens, barrel, flash, grip, mag, butt);
      break;
    }

    case 'revolver': {
      // .357 Magnum Revolver: ventilated rib chrome barrel, 6-shot fluted cylinder, hammer spur & walnut grip
      const frame = mbx(0.044, 0.078, 0.19, chrome, 0, 0.005, -0.08);
      const cylDrum = cylZ(0.036, 0.036, 0.095, steel, 0, 0.012, -0.085);
      const barrel = cylZ(0.016, 0.016, 0.28, chrome, 0, 0.032, -0.31);
      const underlug = mbx(0.026, 0.024, 0.26, chrome, 0, 0.008, -0.3);
      const rib = mbx(0.022, 0.012, 0.27, dark, 0, 0.05, -0.305);
      const frontSight = mbx(0.008, 0.018, 0.022, sightRed, 0, 0.062, -0.43);
      const hammer = mbx(0.014, 0.032, 0.026, dark, 0, 0.052, 0.018);
      hammer.rotation.x = -0.4;
      const grip = mbx(0.046, 0.138, 0.068, wood, 0, -0.088, 0.04);
      grip.rotation.x = 0.3;
      const medallion = cylZ(0.012, 0.012, 0.05, brass, 0, -0.085, 0.04);
      medallion.rotation.y = Math.PI / 2;
      g.add(frame, cylDrum, barrel, underlug, rib, frontSight, hammer, grip, medallion);
      break;
    }
  }
  return g;
}

export function weaponModel(id: WeaponId): THREE.Group {
  let t = weaponCache.get(id);
  if (!t) {
    t = buildWeapon(id);
    weaponCache.set(id, t);
  }
  return t.clone();
}

/* ---------------- Tactical 3D Operators ---------------- */
const SKINS = [0xf1c27d, 0xe0ac69, 0xc68642, 0xa06840, 0x8d5524];
const PANTS = [0x1f2937, 0x374151, 0x3a4536, 0x2b2f36];
const VESTS = [0x2a3340, 0x37424e, 0x3a4a36, 0x4a3f33, 0x303a48];
const GLOVE = 0x1e2430;
const BOOT = 0x141820;

const shadowGeo = new THREE.CircleGeometry(0.62, 18);
shadowGeo.rotateX(-Math.PI / 2);
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.36, depthWrite: false });

export interface Human {
  root: THREE.Group;
  body: THREE.Group;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  shinL: THREE.Group;
  shinR: THREE.Group;
  armL: THREE.Group;
  head: THREE.Group;
  holder: THREE.Group;
  canopy: THREE.Group;
  shadow: THREE.Mesh;
  weapon: THREE.Group | null;
  weaponId: WeaponId | null;
  tag: THREE.Sprite | null;
}

function buildArm(shirt: number, accent: number): THREE.Group {
  const g = new THREE.Group();
  const sleeveMat = pbr(shirt, 0.15, 0.68);
  const padMat = pbr(0x1f2937, 0.4, 0.45);
  const accentMat = pbr(accent, 0.35, 0.4);
  const gloveMat = pbr(GLOVE, 0.25, 0.6);

  g.add(
    sph(0.095, 0.085, 0.095, sleeveMat, 0, -0.02, 0),
    mbx(0.16, 0.08, 0.16, padMat, 0, -0.03, 0),
    mbx(0.165, 0.022, 0.165, accentMat, 0, -0.06, 0),
    cylY(0.062, 0.25, sleeveMat, 0, -0.2, 0),
    sph(0.058, 0.055, 0.062, padMat, 0, -0.33, 0.01),
    cylY(0.055, 0.23, sleeveMat, 0, -0.45, -0.015),
    mbx(0.105, 0.09, 0.115, gloveMat, 0, -0.6, -0.025),
    mbx(0.11, 0.03, 0.08, padMat, 0, -0.57, -0.035),
  );
  return g;
}

function buildLeg(pants: number, hasHolster: boolean): { thigh: THREE.Group; shin: THREE.Group } {
  const g = new THREE.Group();
  const pantMat = pbr(pants, 0.12, 0.74);
  const padMat = pbr(0x28303d, 0.42, 0.45);
  const bootMat = pbr(BOOT, 0.28, 0.58);
  const soleMat = pbr(0x0b0d12, 0.1, 0.88);

  g.add(cylY(0.098, 0.36, pantMat, 0, -0.2, 0));
  if (hasHolster) {
    g.add(
      mbx(0.055, 0.15, 0.11, padMat, 0.095, -0.22, -0.01),
      mbx(0.21, 0.03, 0.21, padMat, 0, -0.22, 0),
    );
  }

  const shin = new THREE.Group();
  shin.position.y = -0.42;
  shin.add(
    sph(0.095, 0.075, 0.105, padMat, 0, 0, -0.015),
    cylY(0.082, 0.25, pantMat, 0, -0.16, 0),
    mbx(0.185, 0.115, 0.28, bootMat, 0, -0.32, -0.035),
    mbx(0.195, 0.035, 0.3, soleMat, 0, -0.385, -0.035),
  );
  g.add(shin);
  return { thigh: g, shin };
}

function buildHead(skin: number, shirt: number, variant: number, op?: OperatorDef): THREE.Group {
  const g = new THREE.Group();
  const skinMat = pbr(skin, 0.05, 0.68);
  const scleraMat = basic(0xf8fafc);
  const irisMat = basic(op ? op.accent : 0x1e293b);
  const darkMat = pbr(0x111827, 0.35, 0.55);

  // Sculpted rounded anime-tactical head + jawline + ears
  g.add(
    sph(0.155, 0.172, 0.152, skinMat, 0, 0.185, 0),
    sph(0.115, 0.09, 0.118, skinMat, 0, 0.095, -0.025),
    sph(0.032, 0.045, 0.024, skinMat, -0.152, 0.175, 0.01),
    sph(0.032, 0.045, 0.024, skinMat, 0.152, 0.175, 0.01),
  );

  // Expressive anime eyes (sclera + colored iris + catchlight + brow)
  for (const sx of [-1, 1]) {
    g.add(
      mbx(0.056, 0.044, 0.016, scleraMat, sx * 0.062, 0.19, -0.142),
      mbx(0.034, 0.038, 0.018, irisMat, sx * 0.06, 0.188, -0.146),
      mbx(0.012, 0.012, 0.02, scleraMat, sx * 0.052, 0.198, -0.15),
      mbx(0.064, 0.012, 0.018, darkMat, sx * 0.062, 0.222, -0.144),
    );
  }

  const headStyle = op?.headStyle;
  if (headStyle === 'nvg') {
    const helm = pbr(0x1e293b, 0.45, 0.42);
    const nvgGlow = pbr(0x38bdf8, 0.2, 0.15, 0x38bdf8, 1.6);
    g.add(
      sph(0.172, 0.135, 0.172, helm, 0, 0.255, 0.005),
      mbx(0.24, 0.12, 0.18, pbr(0x0f172a, 0.15, 0.8), 0, 0.12, -0.075), // balaclava lower mask
      mbx(0.09, 0.055, 0.05, darkMat, 0, 0.285, -0.165),
    );
    for (const ox of [-0.085, -0.03, 0.03, 0.085]) {
      g.add(
        cylZ(0.018, 0.018, 0.075, darkMat, ox, 0.255, -0.195),
        cylZ(0.014, 0.014, 0.012, nvgGlow, ox, 0.255, -0.234),
      );
    }
  } else if (headStyle === 'visor') {
    const hairMat = pbr(0x18181b, 0.2, 0.55);
    const visorMat = pbr(0xff2e57, 0.7, 0.15, 0xef4444, 1.2);
    g.add(
      sph(0.164, 0.12, 0.162, hairMat, 0, 0.265, 0.01),
      mbx(0.25, 0.052, 0.04, visorMat, 0, 0.195, -0.145),
    );
    for (let i = 0; i < 5; i++) {
      const spk = new THREE.Mesh(CONE_Z, hairMat);
      spk.scale.set(0.038, 0.038, 0.13);
      spk.position.set((i - 2) * 0.052, 0.34, -0.02 + Math.abs(i - 2) * 0.02);
      spk.rotation.x = 0.85;
      g.add(spk);
    }
  } else if (headStyle === 'arctic') {
    const hoodMat = pbr(0xe2e8f0, 0.12, 0.7);
    const gogMat = pbr(0x38bdf8, 0.8, 0.12, 0x0284c7, 0.8);
    g.add(
      sph(0.176, 0.165, 0.174, hoodMat, 0, 0.22, 0.02),
      mbx(0.25, 0.068, 0.045, darkMat, 0, 0.195, -0.14),
      mbx(0.22, 0.048, 0.05, gogMat, 0, 0.195, -0.144),
      mbx(0.22, 0.095, 0.14, pbr(0xcbd5e1, 0.1, 0.78), 0, 0.11, -0.08),
    );
  } else if (headStyle === 'beret') {
    const beretMat = pbr(0x1d4ed8, 0.2, 0.62);
    const beret = sph(0.175, 0.068, 0.168, beretMat, 0.02, 0.315, 0);
    beret.rotation.z = -0.16;
    g.add(
      beret,
      mbx(0.31, 0.028, 0.3, darkMat, 0, 0.285, 0),
      mbx(0.09, 0.042, 0.025, pbr(0x60a5fa, 0.5, 0.15, 0x3b82f6, 1.1), 0.065, 0.192, -0.152),
    );
  } else if (headStyle === 'hood') {
    const hoodMat = pbr(0x166534, 0.15, 0.72);
    const optic = pbr(0x4ade80, 0.4, 0.15, 0x22c55e, 1.3);
    g.add(
      sph(0.178, 0.175, 0.176, hoodMat, 0, 0.215, 0.022),
      mbx(0.23, 0.1, 0.14, darkMat, 0, 0.11, -0.08),
      mbx(0.23, 0.04, 0.035, optic, 0, 0.195, -0.146),
    );
  } else if (variant < 0 || headStyle === 'cap') {
    // Vanguard Commander: sculpted cap + brim + dual tactical earcomms & boom mic
    const capCol = op ? op.shirt : 0xf59e0b;
    g.add(
      sph(0.166, 0.105, 0.164, pbr(capCol, 0.2, 0.58), 0, 0.285, 0),
      mbx(0.26, 0.024, 0.14, pbr(0xd97706, 0.25, 0.55), 0, 0.258, -0.16),
      cylZ(0.045, 0.055, 0.04, darkMat, -0.162, 0.18, 0.005).rotateY(Math.PI / 2),
      cylZ(0.045, 0.055, 0.04, darkMat, 0.162, 0.18, 0.005).rotateY(Math.PI / 2),
      mbx(0.015, 0.015, 0.11, darkMat, -0.13, 0.125, -0.08),
    );
  } else {
    const v = variant % 5;
    if (v === 0) {
      g.add(
        sph(0.165, 0.1, 0.162, pbr(shirt, 0.18, 0.62), 0, 0.285, 0),
        mbx(0.25, 0.024, 0.13, darkMat, 0, 0.258, -0.155),
      );
    } else if (v === 1) {
      g.add(
        sph(0.174, 0.135, 0.172, pbr(0x64748b, 0.52, 0.38), 0, 0.255, 0.005),
        mbx(0.09, 0.055, 0.045, darkMat, 0, 0.275, -0.165),
      );
    } else if (v === 2) {
      const hair = pbr(0x27201c, 0.15, 0.65);
      g.add(
        sph(0.165, 0.115, 0.165, hair, 0, 0.275, 0.01),
        mbx(0.28, 0.14, 0.08, hair, 0, 0.21, 0.12),
      );
    } else if (v === 3) {
      g.add(
        sph(0.168, 0.12, 0.165, pbr(0xdc2626, 0.12, 0.75), 0, 0.28, 0),
        mbx(0.31, 0.048, 0.3, pbr(0x991b1b, 0.12, 0.78), 0, 0.255, 0),
      );
    } else {
      g.add(
        mbx(0.31, 0.058, 0.3, pbr(0xdc2626, 0.18, 0.65), 0, 0.265, 0),
        mbx(0.24, 0.046, 0.025, pbr(0x090d16, 0.85, 0.12), 0, 0.192, -0.148),
      );
    }
  }
  return g;
}

function buildCanopy(accent: number): THREE.Group {
  const canopy = new THREE.Group();
  const mainMat = pbr(0xf97316, 0.15, 0.55);
  const stripeMat = pbr(accent, 0.2, 0.5);
  const cordMat = pbr(0xe2e8f0, 0.2, 0.6);

  // Curved 7-cell Ram-Air Tactical Parachute wing
  for (let i = -3; i <= 3; i++) {
    const cell = mbx(0.72, 0.26, 2.35, Math.abs(i) % 2 === 1 ? stripeMat : mainMat, i * 0.7, 3.85 - Math.abs(i) * 0.08, 0);
    cell.rotation.z = -i * 0.075;
    canopy.add(cell);
  }
  // 4 angled suspension risers down to operator shoulders
  for (const [rx, rz] of [[-1.5, -0.8], [1.5, -0.8], [-1.5, 0.8], [1.5, 0.8]]) {
    const cord = cylY(0.012, 2.55, cordMat, rx * 0.55, 2.55, rz * 0.5);
    cord.rotation.z = rx * 0.26;
    cord.rotation.x = -rz * 0.22;
    canopy.add(cord);
  }
  canopy.visible = false;
  return canopy;
}

export function makeHuman(shirt: number, variant = 0, operatorId?: string): Human {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.rotation.order = 'YXZ';
  root.add(body);

  const op = variant < 0 ? getOperator(operatorId ?? 'vanguard') : undefined;
  const skin = op ? op.skin : SKINS[Math.abs(variant + 3) % SKINS.length];
  const shirtCol = op ? op.shirt : shirt;
  const pants = op ? op.pants : PANTS[Math.abs(variant) % PANTS.length];
  const vest = op ? op.vest : VESTS[Math.abs(variant + 1) % VESTS.length];
  const accent = op ? op.accent : 0xfbbf24;

  const shirtMat = pbr(shirtCol, 0.16, 0.66);
  const vestMat = pbr(vest, 0.32, 0.52);
  const pouchMat = pbr(0x111827, 0.28, 0.62);
  const accentMat = pbr(accent, 0.65, 0.28);

  // Sculpted Torso + Plate Carrier + Mag Pouches + Tactical Belt + Assault Backpack
  body.add(
    mbx(0.46, 0.14, 0.26, pbr(pants, 0.12, 0.74), 0, 0.92, 0),
    mbx(0.48, 0.075, 0.28, pouchMat, 0, 0.86, 0),
    mbx(0.085, 0.06, 0.032, accentMat, 0, 0.86, -0.148),
    mbx(0.09, 0.1, 0.07, pouchMat, -0.24, 0.85, 0.02),
    mbx(0.47, 0.44, 0.26, shirtMat, 0, 1.22, 0),
    mbx(0.54, 0.13, 0.28, shirtMat, 0, 1.44, 0),
    cylY(0.105, 0.09, vestMat, 0, 1.5, 0), // tactical collar
    mbx(0.44, 0.33, 0.3, vestMat, 0, 1.24, -0.01),
    mbx(0.08, 0.31, 0.04, pouchMat, -0.14, 1.25, -0.155),
    mbx(0.08, 0.31, 0.04, pouchMat, 0.14, 1.25, -0.155),
    // 3 MOLLE front mag pouches
    mbx(0.085, 0.12, 0.045, pouchMat, -0.11, 1.15, -0.172),
    mbx(0.085, 0.12, 0.045, pouchMat, 0, 1.15, -0.172),
    mbx(0.085, 0.12, 0.045, pouchMat, 0.11, 1.15, -0.172),
    // Assault pack + bedroll + whip antenna
    mbx(0.33, 0.35, 0.15, vestMat, 0, 1.23, 0.215),
    cylZ(0.055, 0.055, 0.36, pbr(0x5c4d3c, 0.1, 0.78), 0, 1.44, 0.215).rotateY(Math.PI / 2),
    cylY(0.008, 0.38, pouchMat, 0.13, 1.56, 0.24),
    cylY(0.068, 0.1, pbr(skin, 0.05, 0.68), 0, 1.54, 0),
  );

  const lL = buildLeg(pants, false);
  const lR = buildLeg(pants, true);
  lL.thigh.position.set(-0.145, 0.86, 0);
  lR.thigh.position.set(0.145, 0.86, 0);
  body.add(lL.thigh, lR.thigh);

  const holder = buildArm(shirtCol, accent);
  holder.position.set(0.33, 1.4, -0.02);
  body.add(holder);

  const armL = buildArm(shirtCol, accent);
  armL.position.set(-0.33, 1.4, -0.02);
  armL.rotation.z = -0.06;
  body.add(armL);

  const head = buildHead(skin, shirtCol, variant, op);
  head.position.set(0, 1.57, 0);
  body.add(head);

  const canopy = buildCanopy(accent);
  body.add(canopy);

  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.04;
  root.add(shadow);

  return {
    root,
    body,
    legL: lL.thigh,
    legR: lR.thigh,
    shinL: lL.shin,
    shinR: lR.shin,
    armL,
    head,
    holder,
    canopy,
    shadow,
    weapon: null,
    weaponId: null,
    tag: null,
  };
}

export function disposeHumanTag(h: Human) {
  if (!h.tag) return;
  h.root.remove(h.tag);
  const sm = h.tag.material as THREE.SpriteMaterial;
  sm.map?.dispose();
  sm.dispose();
  h.tag = null;
}

export function setHumanTag(h: Human, name: string, color: string) {
  const key = name + '|' + color;
  if (h.tag && (h.tag.userData as { key?: string }).key === key) return;
  disposeHumanTag(h);
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 64;
  const ctx = cv.getContext('2d')!;
  ctx.font = 'bold 28px Rajdhani, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = ctx.measureText(name).width + 24;
  ctx.fillStyle = 'rgba(6, 10, 20, 0.68)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(128 - tw / 2, 10, tw, 44, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillText(name, 128, 33);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sprite.scale.set(2.2, 0.55, 1);
  sprite.position.y = 2.18;
  sprite.renderOrder = 999;
  sprite.userData.key = key;
  h.tag = sprite;
  h.root.add(sprite);
}

export function setHumanWeapon(h: Human, id: WeaponId) {
  if (h.weaponId === id) return;
  if (h.weapon) h.holder.remove(h.weapon);
  h.weapon = weaponModel(id);
  h.weapon.position.set(0, -0.61, -0.03);
  h.holder.add(h.weapon);
  h.weaponId = id;
}

/* ---------------- C-130 Twin-Turboprop Dropship ---------------- */
export function makePlane(): THREE.Group {
  const g = new THREE.Group();
  const hull = pbr(0xdbe2ea, 0.42, 0.42);
  const belly = pbr(0x334155, 0.45, 0.48);
  const wingMat = pbr(0xf97316, 0.35, 0.42);
  const glass = pbr(0x38bdf8, 0.85, 0.12, 0x0284c7, 0.4);
  const dark = DARK_STEEL();

  // Sculpted fuselage + nose radome + glazed flight deck + open rear drop ramp
  g.add(
    cylZ(2.65, 2.55, 22, hull, 0, 0.2, 0),
    mbx(4.4, 1.3, 21, belly, 0, -1.65, 0),
    sph(2.45, 2.2, 4.2, hull, 0, 0.0, -11.0),
    mbx(3.4, 1.25, 2.6, glass, 0, 1.25, -10.2),
    sph(2.3, 2.0, 5.2, hull, 0, 0.55, 11.2),
    mbx(3.6, 0.28, 4.5, belly, 0, -1.35, 12.2).rotateX(0.32),
    // High-mounted main wing + orange dropzone stripes + tailplane
    mbx(36, 0.62, 5.8, hull, 0, 2.15, -1.2),
    mbx(10, 0.66, 5.85, wingMat, -11.5, 2.15, -1.2),
    mbx(10, 0.66, 5.85, wingMat, 11.5, 2.15, -1.2),
    mbx(13.5, 0.5, 3.6, wingMat, 0, 2.1, 12.0),
    mbx(0.75, 6.4, 4.6, wingMat, 0, 4.4, 11.8),
    // Wingtip strobes
    sph(0.35, 0.35, 0.35, basic(0xef4444), -18.1, 2.2, -1.2),
    sph(0.35, 0.35, 0.35, basic(0x22c55e), 18.1, 2.2, -1.2),
  );

  // Twin turboprop nacelles + spinning 4-blade rotors linked via propHub
  const propHub = new THREE.Group();
  for (const sx of [-7.5, 7.5]) {
    g.add(cylZ(1.05, 1.05, 5.2, belly, sx, 1.45, -2.6));
    const rotor = new THREE.Group();
    rotor.position.set(sx, 1.45, -5.35);
    rotor.add(
      mbx(0.32, 5.6, 0.12, dark, 0, 0, 0),
      mbx(5.6, 0.32, 0.12, dark, 0, 0, 0),
      sph(0.42, 0.42, 0.65, wingMat, 0, 0, -0.15),
    );
    g.add(rotor);
    if (sx < 0) g.userData.prop = rotor;
    else g.userData.prop2 = rotor;
  }
  void propHub;
  return g;
}

/* ---------------- Upgraded 3D Vehicles ---------------- */
export interface VehicleModel {
  group: THREE.Group;
  tilt: THREE.Group;
  wheels: THREE.Group[];
  steer: THREE.Group[];
  seatY: number;
}

const wheelGeo = new THREE.CylinderGeometry(1, 1, 1, 18);
wheelGeo.rotateZ(Math.PI / 2);
const tireMat = pbr(0x111418, 0.12, 0.86);
const rimMat = pbr(0xcbd5e1, 0.88, 0.22);

function wheel(parent: THREE.Group, r: number, w: number, x: number, y: number, z: number, front: boolean, out: VehicleModel) {
  const steer = new THREE.Group();
  steer.position.set(x, y, z);
  const spin = new THREE.Group();
  const tire = new THREE.Mesh(wheelGeo, tireMat);
  tire.scale.set(w, r, r);
  const rim = new THREE.Mesh(wheelGeo, rimMat);
  rim.scale.set(w + 0.02, r * 0.58, r * 0.58);
  const spoke1 = mbx(w + 0.035, r * 0.14, r * 1.12, rimMat);
  const spoke2 = mbx(w + 0.035, r * 1.12, r * 0.14, rimMat);
  spin.add(tire, rim, spoke1, spoke2);
  steer.add(spin);
  parent.add(steer);
  out.wheels.push(spin);
  if (front) out.steer.push(steer);
}

export function makeVehicle(type: VehicleType, color: number): VehicleModel {
  const group = new THREE.Group();
  const tilt = new THREE.Group();
  group.add(tilt);
  const out: VehicleModel = { group, tilt, wheels: [], steer: [], seatY: 1 };
  const paint = pbr(color, 0.58, 0.28);
  const dark = pbr(0x181d26, 0.35, 0.6);
  const glass = pbr(0x0f172a, 0.9, 0.1);
  const chrome = CHROME();
  const headMat = basic(0xfff5c0);
  const tailMat = basic(0xff2a2a);

  if (type === 'car') {
    // Tactical Dune Buggy / Rally Coupe: sculpted body, roll cage, front bull-bar, roof lightbar & rear wing
    tilt.add(
      mbx(2.02, 0.66, 4.3, paint, 0, 0.74, 0),
      mbx(1.74, 0.56, 2.15, glass, 0, 1.36, 0.12),
      mbx(1.78, 0.08, 2.25, paint, 0, 1.68, 0.12),
      // Racing stripe + front bull-bar + roof LED bar + rear wing
      mbx(0.28, 0.03, 4.24, pbr(0xf8fafc, 0.3, 0.4), 0, 1.08, 0),
      mbx(1.9, 0.28, 0.16, dark, 0, 0.62, -2.22),
      mbx(1.25, 0.1, 0.14, headMat, 0, 1.76, -0.88),
      mbx(1.92, 0.07, 0.36, dark, 0, 1.32, 2.02),
      mbx(0.08, 0.24, 0.2, dark, -0.72, 1.18, 2.02),
      mbx(0.08, 0.24, 0.2, dark, 0.72, 1.18, 2.02),
      // Headlights, taillights & twin chrome exhausts
      mbx(0.48, 0.17, 0.1, headMat, -0.66, 0.84, -2.17),
      mbx(0.48, 0.17, 0.1, headMat, 0.66, 0.84, -2.17),
      mbx(1.76, 0.12, 0.09, tailMat, 0, 0.88, 2.17),
      cylZ(0.07, 0.07, 0.22, chrome, -0.52, 0.48, 2.22),
      cylZ(0.07, 0.07, 0.22, chrome, 0.52, 0.48, 2.22),
    );
    wheel(tilt, 0.47, 0.35, -1.06, 0.47, -1.4, true, out);
    wheel(tilt, 0.47, 0.35, 1.06, 0.47, -1.4, true, out);
    wheel(tilt, 0.47, 0.35, -1.06, 0.47, 1.4, false, out);
    wheel(tilt, 0.47, 0.35, 1.06, 0.47, 1.4, false, out);
    out.seatY = 0.8;
  } else if (type === 'truck') {
    // Armored Cargo Truck: cab + slatted grille + vertical exhaust stacks + ribbed container
    tilt.add(
      mbx(2.72, 1.92, 2.35, paint, 0, 2.0, -3.0),
      mbx(2.48, 0.78, 0.12, glass, 0, 2.55, -4.18),
      mbx(1.85, 0.68, 0.1, chrome, 0, 1.55, -4.19),
      mbx(2.85, 0.38, 0.24, dark, 0, 0.95, -4.22),
      mbx(2.9, 0.36, 8.2, dark, 0, 1.18, 0.3),
      mbx(2.9, 2.32, 5.25, pbr(0xcbd5e1, 0.45, 0.42), 0, 2.52, 1.72),
      mbx(2.94, 0.18, 5.28, paint, 0, 3.68, 1.72),
      cylY(0.09, 2.35, chrome, -1.42, 2.55, -1.75),
      cylY(0.09, 2.35, chrome, 1.42, 2.55, -1.75),
      mbx(0.56, 0.22, 0.1, headMat, -0.95, 1.45, -4.19),
      mbx(0.56, 0.22, 0.1, headMat, 0.95, 1.45, -4.19),
      mbx(0.6, 0.2, 0.1, tailMat, -1.0, 1.2, 4.38),
      mbx(0.6, 0.2, 0.1, tailMat, 1.0, 1.2, 4.38),
    );
    wheel(tilt, 0.68, 0.46, -1.42, 0.68, -3.0, true, out);
    wheel(tilt, 0.68, 0.46, 1.42, 0.68, -3.0, true, out);
    for (const z of [0.6, 2.4]) {
      wheel(tilt, 0.68, 0.46, -1.42, 0.68, z, false, out);
      wheel(tilt, 0.68, 0.46, 1.42, 0.68, z, false, out);
    }
    out.seatY = 1.6;
  } else {
    // Motocross Dirt Bike: twin front forks, high fender, sculpted tank, engine block & upswept muffler
    tilt.add(
      mbx(0.28, 0.42, 1.42, dark, 0, 0.8, 0.08),
      sph(0.2, 0.2, 0.42, paint, 0, 1.18, -0.26),
      mbx(0.28, 0.13, 0.72, pbr(0x111418, 0.15, 0.8), 0, 1.12, 0.48),
      mbx(0.24, 0.07, 0.46, paint, 0, 1.02, -0.78).rotateX(0.22), // front high mudguard
      cylY(0.03, 0.88, chrome, -0.1, 0.92, -0.78).rotateX(-0.22),
      cylY(0.03, 0.88, chrome, 0.1, 0.92, -0.78).rotateX(-0.22),
      cylZ(0.025, 0.025, 0.94, dark, 0, 1.42, -0.64).rotateY(Math.PI / 2),
      cylZ(0.06, 0.07, 0.72, chrome, 0.19, 0.94, 0.58).rotateX(0.18),
      mbx(0.22, 0.15, 0.1, headMat, 0, 1.26, -0.88),
      mbx(0.18, 0.09, 0.08, tailMat, 0, 1.12, 0.92),
    );
    wheel(tilt, 0.43, 0.16, 0, 0.43, -0.92, true, out);
    wheel(tilt, 0.43, 0.19, 0, 0.43, 0.95, false, out);
    out.seatY = 0.5;
  }
  return out;
}

export function makeLootBox(color: number): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = pbr(0x334155, 0.55, 0.42);
  const trimMat = pbr(color, 0.4, 0.35);
  const beaconMat = basic(color);
  g.add(
    mbx(1.62, 1.18, 1.62, bodyMat, 0, 0.59, 0),
    mbx(1.72, 0.14, 1.72, trimMat, 0, 1.22, 0),
    mbx(1.72, 0.12, 1.72, trimMat, 0, 0.06, 0),
    mbx(0.26, 1.26, 1.7, trimMat, 0, 0.63, 0),
    mbx(1.7, 1.26, 0.26, trimMat, 0, 0.63, 0),
    sph(0.16, 0.16, 0.16, beaconMat, 0, 1.38, 0),
  );
  return g;
}

export function makeSupplyItem(kind: 'ammo' | 'medkit' | 'shield' | 'grenade' | 'bomb', ammo?: AmmoType): THREE.Group {
  const g = new THREE.Group();
  const ammoColors: Record<AmmoType, number> = { light: 0xfacc15, rifle: 0xfb923c, shell: 0xef4444 };
  if (kind === 'ammo') {
    const col = ammoColors[ammo ?? 'light'];
    g.add(
      mbx(0.46, 0.3, 0.64, pbr(0x28352a, 0.4, 0.5), 0, 0, 0),
      mbx(0.48, 0.08, 0.66, pbr(col, 0.35, 0.35), 0, 0.12, 0),
      mbx(0.16, 0.06, 0.24, CHROME(), 0, 0.18, 0),
    );
  } else if (kind === 'medkit') {
    const red = pbr(0xef4444, 0.2, 0.4);
    g.add(
      mbx(0.64, 0.4, 0.48, pbr(0xf8fafc, 0.15, 0.45), 0, 0, 0),
      mbx(0.36, 0.43, 0.11, red, 0, 0, 0),
      mbx(0.11, 0.43, 0.36, red, 0, 0, 0),
      mbx(0.24, 0.08, 0.06, DARK_STEEL(), 0, 0.23, 0),
    );
  } else if (kind === 'shield') {
    const vest = pbr(0x0ea5e9, 0.45, 0.28, 0x0369a1, 0.55);
    g.add(
      mbx(0.52, 0.56, 0.24, vest, 0, 0.02, 0),
      mbx(0.14, 0.22, 0.25, vest, -0.18, 0.34, 0),
      mbx(0.14, 0.22, 0.25, vest, 0.18, 0.34, 0),
      mbx(0.34, 0.24, 0.28, pbr(0x7dd3fc, 0.6, 0.2), 0, -0.04, 0),
    );
  } else if (kind === 'grenade') {
    const olive = pbr(0x4d7c0f, 0.35, 0.48);
    g.add(
      sph(0.21, 0.26, 0.21, olive, 0, 0, 0),
      cylY(0.07, 0.12, CHROME(), 0, 0.26, 0),
      mbx(0.04, 0.24, 0.14, DARK_STEEL(), 0.1, 0.12, 0),
    );
  } else {
    g.add(
      sph(0.36, 0.36, 0.36, DARK_STEEL(), 0, 0, 0),
      cylY(0.08, 0.16, pbr(0xef4444, 0.3, 0.3, 0xdc2626, 0.9), 0, 0.38, 0),
      mbx(0.76, 0.07, 0.76, pbr(0xef4444, 0.35, 0.4), 0, 0, 0),
    );
  }
  return g;
}
