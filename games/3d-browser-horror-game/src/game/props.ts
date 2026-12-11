import * as THREE from 'three';

export type ItemId =
  | 'brass_key'
  | 'silver_key'
  | 'padlock_key'
  | 'door_key'
  | 'bottle'
  | 'note'
  | 'hammer'
  | 'crossbow'
  | 'dart';

export type ActiveTool = 'none' | 'bottle' | 'crossbow' | 'hammer';

export const ITEM_NAMES: Record<ItemId, string> = {
  brass_key: 'Brass Key',
  silver_key: 'Silver Key',
  padlock_key: 'Padlock Key',
  door_key: 'Front Door Key',
  bottle: 'Glass Bottle',
  note: 'Note',
  hammer: 'Claw Hammer',
  crossbow: 'Tranquilizer Crossbow',
  dart: 'Tranquilizer Dart',
};

function std(color: number, rough = 0.5, metal = 0, emissive = 0x000000, ei = 1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, emissive, emissiveIntensity: ei });
}

function shadowed<T extends THREE.Object3D>(o: T): T {
  o.traverse((c) => {
    if (c instanceof THREE.Mesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return o;
}

/** Ornate Victorian Skeleton Key with trefoil bow, turned collars, warded bit & stamped tag */
export function makeKey(id: ItemId): THREE.Group {
  const g = new THREE.Group();
  const cfg: Record<string, { metal: number; tag: number | null; scale: number }> = {
    brass_key: { metal: 0xd4a63a, tag: 0x854d0e, scale: 1.65 },
    silver_key: { metal: 0xdbe3ec, tag: 0x475569, scale: 1.65 },
    padlock_key: { metal: 0x717882, tag: 0xcc2222, scale: 1.58 },
    door_key: { metal: 0xc29838, tag: 0x2563eb, scale: 1.82 },
  };
  const c = cfg[id] ?? cfg.brass_key;
  const m = std(c.metal, 0.24, 0.92, c.metal, 0.14);

  // Trefoil Victorian bow (main ring + 2 filigree side loops)
  const mainRing = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.0065, 10, 22), m);
  mainRing.rotation.x = Math.PI / 2;
  mainRing.position.x = -0.078;
  g.add(mainRing);

  for (const sz of [-0.018, 0.018]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0045, 8, 16), m);
    loop.rotation.x = Math.PI / 2;
    loop.position.set(-0.068, 0, sz);
    g.add(loop);
  }

  // Turned decorative collars + cylindrical stem + finial tip
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0072, 0.0072, 0.165, 12), m);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = 0.022;
  g.add(shaft);

  for (const cx of [-0.042, -0.026, 0.098]) {
    const col = new THREE.Mesh(new THREE.TorusGeometry(0.0095, 0.0032, 8, 14), m);
    col.rotation.y = Math.PI / 2;
    col.position.x = cx;
    g.add(col);
  }

  // Intricate multi-warded key bit teeth
  for (const [x, w, zOff] of [
    [0.082, 0.012, 0.018],
    [0.066, 0.009, 0.013],
    [0.052, 0.015, 0.02],
  ] as [number, number, number][]) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(w, 0.009, zOff * 1.45), m);
    t.position.set(x, 0, zOff);
    g.add(t);
  }

  // Keyring + stamped room tag
  if (c.tag !== null) {
    const splitRing = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0025, 6, 12), std(0x9ca3af, 0.3, 0.85));
    splitRing.rotation.x = Math.PI / 2;
    splitRing.position.set(-0.106, 0, 0);
    const tag = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.005, 0.028), std(c.tag, 0.48, 0.15, c.tag, 0.42));
    tag.position.set(-0.132, -0.002, 0.006);
    tag.rotation.y = 0.24;
    g.add(splitRing, tag);
  }

  g.scale.setScalar(c.scale);
  return shadowed(g);
}

/** Corked Vintage Glass Lure Bottle */
export function makeBottle(): THREE.Group {
  const g = new THREE.Group();
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x2f6d46,
    roughness: 0.1,
    metalness: 0.18,
    transparent: true,
    opacity: 0.84,
  });
  const corkMat = std(0x8c6239, 0.88, 0);
  const labelMat = std(0xd8ccb0, 0.9, 0);
  const stripeMat = std(0x7c1d1d, 0.8, 0);

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.041, 0.165, 16), glassMat);
  body.position.y = 0.082;
  const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.038, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), glassMat);
  shoulder.position.y = 0.164;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.075, 14), glassMat);
  neck.position.y = 0.228;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.0165, 0.004, 8, 14), glassMat);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.265;
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0115, 0.028, 12), corkMat);
  cork.position.y = 0.276;
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.0412, 0.0412, 0.072, 16, 1, true), labelMat);
  label.position.y = 0.085;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0418, 0.0418, 0.012, 16, 1, true), stripeMat);
  band.position.y = 0.106;

  g.add(body, shoulder, neck, lip, cork, label, band);
  return shadowed(g);
}

/** Tranquilizer Syringe Dart (loaded in Crossbow & found in Manor) */
export function makeDart(): THREE.Group {
  const g = new THREE.Group();
  const tubeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.18,
    metalness: 0.25,
    transparent: true,
    opacity: 0.86,
  });
  const fluidMat = std(0xef4444, 0.2, 0.1, 0xdc2626, 0.85);
  const steelMat = std(0xcbd5e1, 0.22, 0.92);
  const vaneMat = std(0xdc2626, 0.5, 0.05, 0x991b1b, 0.35);

  // Oriented along -Z (forward)
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.15, 12), tubeMat);
  barrel.rotation.x = Math.PI / 2;
  const sedative = new THREE.Mesh(new THREE.CylinderGeometry(0.0068, 0.0068, 0.1, 10), fluidMat);
  sedative.rotation.x = Math.PI / 2;
  sedative.position.z = -0.012;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.01, 0.025, 10), steelMat);
  hub.rotation.x = -Math.PI / 2;
  hub.position.z = -0.086;
  const needle = new THREE.Mesh(new THREE.ConeGeometry(0.0028, 0.065, 8), steelMat);
  needle.rotation.x = -Math.PI / 2;
  needle.position.z = -0.128;
  const plunger = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.014, 10), steelMat);
  plunger.rotation.x = Math.PI / 2;
  plunger.position.z = 0.08;

  g.add(barrel, sedative, hub, needle, plunger);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const vane = new THREE.Mesh(new THREE.BoxGeometry(0.0025, 0.024, 0.042), vaneMat);
    vane.position.set(Math.sin(a) * 0.012, Math.cos(a) * 0.012, 0.062);
    vane.rotation.z = -a;
    g.add(vane);
  }
  return shadowed(g);
}

/** Bespoke 3D Tranquilizer Crossbow (Walnut Stock + Recurve Steel Prod + Brass Rail + Loaded Dart) */
export function makeCrossbow(loaded = true): THREE.Group {
  const g = new THREE.Group();
  const walnut = std(0x5c361b, 0.62, 0.08);
  const blued = std(0x1e242d, 0.34, 0.84);
  const springSteel = std(0x374151, 0.28, 0.88);
  const brass = std(0xc89d3c, 0.3, 0.88);
  const cord = std(0xd6d3d1, 0.8, 0.05);

  // Main stock + flight track along -Z
  const track = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.036, 0.48), blued);
  track.position.set(0, 0.02, -0.12);
  const groove = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.01, 0.46), brass);
  groove.position.set(0, 0.041, -0.12);

  const forend = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.046, 0.28), walnut);
  forend.position.set(0, -0.015, -0.14);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.088, 0.22), walnut);
  stock.position.set(0, -0.024, 0.16);
  stock.rotation.x = 0.1;
  const buttplate = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.095, 0.016), brass);
  buttplate.position.set(0, -0.034, 0.27);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.105, 0.048), walnut);
  grip.position.set(0, -0.072, 0.015);
  grip.rotation.x = 0.24;
  const triggerGuard = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.004, 6, 14, Math.PI), brass);
  triggerGuard.rotation.y = Math.PI / 2;
  triggerGuard.rotation.z = Math.PI;
  triggerGuard.position.set(0, -0.032, -0.022);

  // Front foot stirrup
  const stirrup = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.005, 8, 16, Math.PI * 1.15), blued);
  stirrup.rotation.x = Math.PI / 2;
  stirrup.rotation.z = -Math.PI * 0.575;
  stirrup.position.set(0, 0.01, -0.37);

  // Recurve steel prod limbs (left & right)
  for (const sx of [-1, 1]) {
    const limbInner = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.018, 0.028), springSteel);
    limbInner.position.set(sx * 0.105, 0.024, -0.33);
    limbInner.rotation.y = sx * 0.24;
    const limbOuter = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.014, 0.022), springSteel);
    limbOuter.position.set(sx * 0.245, 0.024, -0.275);
    limbOuter.rotation.y = sx * 0.52;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), brass);
    tip.position.set(sx * 0.305, 0.024, -0.238);
    g.add(limbInner, limbOuter, tip);

    // Taut bowstring (cocked when loaded, forward when unloaded)
    const anchorZ = loaded ? -0.04 : -0.235;
    const dx = -sx * 0.305;
    const dz = anchorZ - -0.238;
    const len = Math.hypot(dx, dz);
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.0026, 0.0026, len, 6), cord);
    str.position.set((sx * 0.305) / 2, 0.036, (-0.238 + anchorZ) / 2);
    str.rotation.x = Math.PI / 2;
    str.rotation.z = -Math.atan2(dx, dz);
    g.add(str);
  }

  // Brass rear peep sight & front pin
  const rearSight = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.003, 6, 14), brass);
  rearSight.position.set(0, 0.058, 0.02);
  const frontPin = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.026, 6), brass);
  frontPin.position.set(0, 0.055, -0.34);

  g.add(track, groove, forend, stock, buttplate, grip, triggerGuard, stirrup, rearSight, frontPin);

  if (loaded) {
    const dart = makeDart();
    dart.name = 'loaded_dart';
    dart.position.set(0, 0.052, -0.18);
    g.add(dart);
  }
  return shadowed(g);
}

/** Forged Steel & Hickory Claw Hammer (pries Front Door Planks & disarms Bear Traps) */
export function makeHammer(): THREE.Group {
  const g = new THREE.Group();
  const hickory = std(0x7c4a24, 0.65, 0.05);
  const gripMat = std(0x1c1917, 0.88, 0.08);
  const steel = std(0x9ca3af, 0.28, 0.9);
  const darkIron = std(0x374151, 0.45, 0.82);

  // Handle vertical along Y (grip around y=0, head at y=0.28)
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.019, 0.34, 12), hickory);
  shaft.position.y = 0.11;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0185, 0.021, 0.15, 12), gripMat);
  grip.position.y = 0.01;
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), darkIron);
  pommel.scale.set(1, 0.65, 1.15);
  pommel.position.y = -0.068;

  // Forged head eye + octagonal striking bell (-Z) + split nail-puller claws (+Z)
  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.044, 0.068), darkIron);
  eye.position.set(0, 0.275, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.036, 10), steel);
  neck.rotation.x = Math.PI / 2;
  neck.position.set(0, 0.275, -0.048);
  const face = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.019, 0.024, 8), steel);
  face.rotation.x = Math.PI / 2;
  face.position.set(0, 0.275, -0.074);

  for (const sx of [-0.009, 0.009]) {
    const claw1 = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.016, 0.055), steel);
    claw1.position.set(sx, 0.272, 0.052);
    claw1.rotation.x = 0.26;
    const claw2 = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.01, 0.045), steel);
    claw2.position.set(sx, 0.252, 0.088);
    claw2.rotation.x = 0.68;
    g.add(claw1, claw2);
  }

  g.add(shaft, grip, pommel, eye, neck, face);
  return shadowed(g);
}

/** Heavy Anodized Tactical Torch (used in Viewmodel & 3D Showcase) */
export function makeTorch(): { group: THREE.Group; lensMat: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  const metal = std(0x181b20, 0.38, 0.78);
  const bezelMat = std(0x2d333b, 0.3, 0.86);
  const rubber = std(0x111317, 0.92, 0.08);
  const brass = std(0xb48a3e, 0.35, 0.85);
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xfff5d6,
    emissive: 0xffe6a0,
    emissiveIntensity: 2.6,
    roughness: 0.2,
  });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.027, 0.23, 18), metal);
  body.rotation.x = Math.PI / 2;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.028, 8), bezelMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.z = -0.09;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.031, 0.062, 18), bezelMat);
  head.rotation.x = Math.PI / 2;
  head.position.z = -0.135;
  const crown = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0045, 8, 18), brass);
  crown.position.z = -0.166;
  const tailcap = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.028, 0.038, 16), rubber);
  tailcap.rotation.x = Math.PI / 2;
  tailcap.position.z = 0.13;
  const switchBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 10), std(0xb91c1c, 0.6, 0.1));
  switchBtn.position.set(0, 0.027, -0.055);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.04, 20), lensMat);
  lens.position.z = -0.167;
  lens.rotation.y = Math.PI;

  for (const z of [-0.03, 0.015, 0.06, 0.095]) {
    const knurl = new THREE.Mesh(new THREE.TorusGeometry(0.0265, 0.0032, 6, 18), bezelMat);
    knurl.position.z = z;
    g.add(knurl);
  }
  g.add(body, collar, head, crown, tailcap, switchBtn, lens);
  return { group: shadowed(g), lensMat };
}

let noteTex: THREE.Texture | null = null;
export function makeNote(): THREE.Group {
  if (!noteTex) {
    if (typeof document === 'undefined') {
      noteTex = new THREE.DataTexture(new Uint8Array([214, 205, 174, 255]), 1, 1);
      noteTex.needsUpdate = true;
    } else {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const x = c.getContext('2d')!;
      x.fillStyle = '#d6cdae';
      x.fillRect(0, 0, 128, 128);
      x.strokeStyle = 'rgba(40,30,20,0.55)';
      x.lineWidth = 2;
      for (let y = 20; y < 112; y += 10) {
        x.beginPath();
        x.moveTo(14, y);
        for (let px = 14; px < 114; px += 8) x.lineTo(px, y + Math.sin(px * 0.8 + y) * 2);
        x.stroke();
      }
      x.fillStyle = 'rgba(90,20,10,0.38)';
      x.beginPath();
      x.arc(96, 100, 9, 0, Math.PI * 2);
      x.fill();
      const ct = new THREE.CanvasTexture(c);
      ct.colorSpace = THREE.SRGBColorSpace;
      noteTex = ct;
    }
  }
  const g = new THREE.Group();
  const paper = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.005, 0.27),
    new THREE.MeshStandardMaterial({ map: noteTex, roughness: 0.95, emissive: 0x2a2418, emissiveIntensity: 0.6 }),
  );
  g.add(paper);
  g.rotation.y = Math.random() * Math.PI;
  return shadowed(g);
}

let glintTex: THREE.Texture | null = null;
export function makeGlint(color: number): THREE.Sprite {
  if (!glintTex) {
    if (typeof document === 'undefined') {
      glintTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
      glintTex.needsUpdate = true;
    } else {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const x = c.getContext('2d')!;
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.25, 'rgba(255,255,255,0.45)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, 64, 64);
      x.strokeStyle = 'rgba(255,255,255,0.8)';
      x.lineWidth = 1.5;
      x.beginPath();
      x.moveTo(32, 2);
      x.lineTo(32, 62);
      x.moveTo(2, 32);
      x.lineTo(62, 32);
      x.stroke();
      const ct = new THREE.CanvasTexture(c);
      ct.colorSpace = THREE.SRGBColorSpace;
      glintTex = ct;
    }
  }
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glintTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 }),
  );
  s.scale.setScalar(0.28);
  s.raycast = () => {};
  return s;
}

export interface TrapRT {
  group: THREE.Group;
  jawL: THREE.Group;
  jawR: THREE.Group;
  sprung: boolean;
  disarmed?: boolean;
  t: number;
  x: number;
  z: number;
  floor: 0 | 1;
}

export function makeTrap(): { group: THREE.Group; jawL: THREE.Group; jawR: THREE.Group } {
  const g = new THREE.Group();
  const rust = std(0x6a4630, 0.52, 0.78);
  const dark = std(0x252629, 0.45, 0.85);
  const blood = std(0x580a0a, 0.35, 0.2);

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.028, 0.34), rust);
  plate.position.y = 0.014;
  const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.032, 0.38), dark);
  crossBar.position.y = 0.016;
  const trig = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.014, 14), dark);
  trig.position.y = 0.038;
  g.add(plate, crossBar, trig);

  const mkJaw = (side: 1 | -1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.05, 0.04, 0);
    const geo = new THREE.TorusGeometry(0.155, 0.017, 6, 18, Math.PI);
    geo.rotateX(Math.PI / 2);
    geo.rotateY((side * Math.PI) / 2);
    const arc = new THREE.Mesh(geo, rust);
    pivot.add(arc);
    for (let i = 0; i <= 9; i++) {
      const a = (i / 9) * Math.PI;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.058, 5), i % 3 === 0 ? blood : dark);
      const px = side * Math.sin(a) * 0.155;
      const pz = Math.cos(a) * 0.155;
      tooth.position.set(px, 0.028, pz);
      pivot.add(tooth);
    }
    g.add(pivot);
    return pivot;
  };
  const jawL = mkJaw(-1);
  const jawR = mkJaw(1);

  for (let i = 0; i < 3; i++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.007, 6, 12), dark);
    link.position.set(0.28 + i * 0.045, 0.022, 0);
    link.rotation.x = i % 2 === 0 ? Math.PI / 2 : 0;
    g.add(link);
  }
  return { group: shadowed(g), jawL, jawR };
}

export function setTrapAngle(t: { jawL: THREE.Group; jawR: THREE.Group }, k: number) {
  t.jawL.rotation.z = -k * Math.PI * 0.47;
  t.jawR.rotation.z = k * Math.PI * 0.47;
}
