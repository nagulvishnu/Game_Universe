import * as THREE from "three";
import type { CharacterId, EnemyKind, WeaponId } from "./data";
import { characterFor } from "./data";

const std = (color: number, o: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.2, flatShading: true, ...o });

const glow = (color: number, i = 2) =>
  new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: i, roughness: 0.4 });

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** weapons point along +z from the hand at the origin */
export function makeWeapon(id: WeaponId): THREE.Group {
  const g = new THREE.Group();
  const steel = std(0xdde6f5, { metalness: 0.8, roughness: 0.25 });
  const dark = std(0x3a2a22);
  const gold = std(0xf5c451, { metalness: 0.7, roughness: 0.3 });
  if (id === "sword") {
    g.add(box(0.1, 0.1, 0.35, dark, 0, 0, 0));
    g.add(box(0.6, 0.1, 0.1, gold, 0, 0, 0.2));
    g.add(box(0.2, 0.05, 1.45, steel, 0, 0, 0.95));
    g.add(box(0.05, 0.07, 1.3, glow(0x55ccff, 2.5), 0, 0, 0.92));
    const tip = mesh(new THREE.ConeGeometry(0.1, 0.28, 4), steel, 0, 0, 1.8);
    tip.rotation.x = Math.PI / 2;
    tip.scale.z = 0.3;
    g.add(tip);
  } else if (id === "hammer") {
    g.add(box(0.12, 0.12, 1.5, dark, 0, 0, 0.55));
    g.add(box(0.55, 0.75, 0.55, std(0x777788, { metalness: 0.7 }), 0, 0, 1.45));
    g.add(box(0.58, 0.12, 0.58, glow(0xffaa33), 0, 0.2, 1.45));
    g.add(box(0.58, 0.12, 0.58, glow(0xffaa33), 0, -0.2, 1.45));
  } else if (id === "daggers") {
    g.add(box(0.09, 0.09, 0.25, dark));
    g.add(box(0.3, 0.08, 0.07, gold, 0, 0, 0.14));
    g.add(box(0.13, 0.04, 0.65, steel, 0, 0, 0.5));
    g.add(box(0.04, 0.06, 0.6, glow(0xff44aa, 2.5), 0, 0, 0.5));
  } else if (id === "bow") {
    const bow = mesh(new THREE.TorusGeometry(0.75, 0.06, 6, 24, Math.PI * 1.1), std(0x4a6b3a), 0, 0, -0.25);
    bow.rotation.set(0, -Math.PI / 2, -Math.PI * 0.55);
    g.add(bow);
    g.add(box(0.015, 1.45, 0.015, glow(0x77ff77), 0, 0, -0.12));
    g.add(box(0.12, 0.3, 0.12, gold, 0, 0, 0.5));
  } else {
    g.add(box(0.1, 0.1, 1.5, dark, 0, 0, 0.4));
    const orb = mesh(new THREE.IcosahedronGeometry(0.22, 0), glow(0xff6622, 3), 0, 0, 1.35);
    orb.name = "orb";
    g.add(orb);
    const ring = mesh(new THREE.TorusGeometry(0.3, 0.035, 6, 16), gold, 0, 0, 1.25);
    g.add(ring);
  }
  return g;
}

export interface PlayerModel {
  root: THREE.Group;
  body: THREE.Group;
  armR: THREE.Group;
  armL: THREE.Group;
  handR: THREE.Group;
  handL: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  cape: THREE.Mesh;
  mats: THREE.MeshStandardMaterial[];
  appearance: (id: CharacterId) => void;
}

export function makePlayer(id: CharacterId = "kael"): PlayerModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const armor = std(0x2f4f9e, { metalness: 0.55, roughness: 0.35 });
  const trim = std(0xf5c451, { metalness: 0.7, roughness: 0.3 });
  const dark = std(0x1d2238);
  const visor = glow(0x66eeff, 3);
  const capeMat = std(0xd92b3a, { side: THREE.DoubleSide });
  const gear = { kael: new THREE.Group(), nyx: new THREE.Group(), solara: new THREE.Group() };
  const shoulders: THREE.Mesh[] = [];

  body.add(box(0.8, 0.8, 0.48, armor, 0, 1.25, 0));
  body.add(box(0.84, 0.14, 0.52, trim, 0, 0.9, 0));
  body.add(box(0.24, 0.24, 0.05, visor, 0, 1.35, 0.26));
  body.add(box(0.56, 0.52, 0.54, armor, 0, 1.95, 0));
  body.add(box(0.42, 0.09, 0.05, visor, 0, 1.96, 0.28));
  gear.kael.add(box(0.1, 0.3, 0.6, capeMat, 0, 2.3, -0.06));
  gear.nyx.add(box(0.72, 0.62, 0.18, dark, 0, 2, -0.22));
  gear.nyx.add(box(0.13, 0.54, 0.48, dark, -0.33, 1.95, -0.02));
  gear.nyx.add(box(0.13, 0.54, 0.48, dark, 0.33, 1.95, -0.02));
  const hood = mesh(new THREE.ConeGeometry(0.46, 0.48, 4), dark, 0, 2.34, -0.04);
  hood.rotation.y = Math.PI / 4;
  gear.nyx.add(hood);
  gear.solara.add(mesh(new THREE.TorusGeometry(0.48, 0.045, 6, 32), trim, 0, 2.25, -0.15));
  for (const [x, y] of [[-0.47, 2.32], [0.47, 2.32], [0, 2.68]]) {
    const shard = mesh(new THREE.OctahedronGeometry(0.13), visor, x, y, -0.12);
    shard.scale.y = 1.6;
    gear.solara.add(shard);
  }
  Object.values(gear).forEach((g) => body.add(g));

  const capeGeo = new THREE.PlaneGeometry(0.8, 1.25, 1, 4);
  capeGeo.translate(0, -0.625, 0);
  const cape = mesh(capeGeo, capeMat, 0, 1.62, -0.3);
  cape.rotation.x = 0.25;
  body.add(cape);

  const arm = (side: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.52, 1.5, 0);
    const shoulder = box(0.34, 0.26, 0.4, trim, side * 0.06, 0.1, 0);
    shoulders.push(shoulder);
    pivot.add(shoulder);
    pivot.add(box(0.22, 0.22, 0.55, armor, 0, -0.1, 0.25));
    const hand = new THREE.Group();
    hand.position.set(0, -0.12, 0.6);
    hand.add(box(0.22, 0.22, 0.22, dark));
    pivot.add(hand);
    body.add(pivot);
    return { pivot, hand };
  };
  // character faces +z, so its right hand is at -x
  const r = arm(-1);
  const l = arm(1);

  const leg = (side: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.22, 0.85, 0);
    pivot.add(box(0.27, 0.8, 0.3, dark, 0, -0.4, 0));
    pivot.add(box(0.31, 0.22, 0.42, armor, 0, -0.74, 0.05));
    root.add(pivot);
    return pivot;
  };

  const appearance = (selected: CharacterId) => {
    const c = characterFor(selected);
    armor.color.setHex(c.armor);
    trim.color.setHex(c.trim);
    capeMat.color.setHex(c.cape);
    visor.color.setHex(c.visor);
    visor.emissive.setHex(c.visor);
    dark.color.setHex(selected === "nyx" ? 0x21132f : selected === "solara" ? 0x301b2b : 0x1d2238);
    Object.entries(gear).forEach(([key, group]) => { group.visible = key === selected; });
    shoulders.forEach((s) => s.scale.setScalar(selected === "nyx" ? 0.78 : selected === "solara" ? 1.1 : 1));
    cape.scale.set(selected === "nyx" ? 0.73 : selected === "solara" ? 1.12 : 1, selected === "nyx" ? 0.82 : selected === "solara" ? 1.08 : 1, 1);
  };
  appearance(id);

  return {
    root, body,
    armR: r.pivot, armL: l.pivot, handR: r.hand, handL: l.hand,
    legL: leg(1), legR: leg(-1), cape,
    mats: [armor, trim, dark, capeMat], appearance,
  };
}

export interface EnemyModel {
  root: THREE.Group;
  body: THREE.Group;
  arm: THREE.Group;
  mats: THREE.MeshStandardMaterial[];
  color: number;
}

export function makeEnemy(kind: EnemyKind): EnemyModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const arm = new THREE.Group();
  root.add(body);
  const colors: Record<EnemyKind, number> = { grunt: 0x6fae3c, runner: 0xd9a22b, brute: 0xb8482f, mage: 0x7b3fc4, boss: 0x8c1530 };
  const color = colors[kind];
  const skin = std(color);
  const dark = std(0x221a26);
  const eye = std(0xff2a2a, { emissive: kind === "mage" ? 0xff55ff : 0xff3311, emissiveIntensity: 3 });
  const bone = std(0xe8dfc8);

  const eyes = (y: number, z: number, s = 1) => {
    body.add(box(0.13 * s, 0.09 * s, 0.05, eye, -0.14 * s, y, z));
    body.add(box(0.13 * s, 0.09 * s, 0.05, eye, 0.14 * s, y, z));
  };
  const horn = (x: number, y: number, tilt: number, s = 1) => {
    const h = mesh(new THREE.ConeGeometry(0.1 * s, 0.45 * s, 5), bone, x, y, 0);
    h.rotation.z = tilt;
    body.add(h);
  };
  arm.position.set(-0.55, 1.15, 0);
  body.add(arm);

  if (kind === "grunt") {
    body.add(box(0.75, 0.7, 0.5, skin, 0, 0.95, 0));
    body.add(box(0.6, 0.5, 0.5, skin, 0, 1.55, 0.05));
    eyes(1.6, 0.31);
    horn(-0.3, 1.9, 0.5);
    horn(0.3, 1.9, -0.5);
    body.add(box(0.24, 0.6, 0.28, dark, -0.2, 0.3, 0));
    body.add(box(0.24, 0.6, 0.28, dark, 0.2, 0.3, 0));
    body.add(box(0.2, 0.6, 0.22, skin, 0.52, 0.9, 0));
    arm.add(box(0.2, 0.2, 0.6, skin, 0, 0, 0.2));
    arm.add(box(0.12, 0.12, 0.9, dark, 0, 0, 0.7));
    arm.add(box(0.1, 0.45, 0.35, std(0x999999, { metalness: 0.8 }), 0, 0.12, 1.05));
  } else if (kind === "runner") {
    const torso = mesh(new THREE.ConeGeometry(0.42, 1, 5), skin, 0, 0.9, 0);
    torso.rotation.x = 0.5;
    body.add(torso);
    body.add(box(0.45, 0.4, 0.5, skin, 0, 1.4, 0.35));
    eyes(1.45, 0.62, 0.9);
    horn(-0.2, 1.75, 0.3, 0.8);
    horn(0.2, 1.75, -0.3, 0.8);
    body.add(box(0.14, 0.6, 0.16, dark, -0.2, 0.3, -0.1));
    body.add(box(0.14, 0.6, 0.16, dark, 0.2, 0.3, -0.1));
    arm.position.set(-0.4, 1.05, 0.2);
    for (const x of [0, 0.8]) {
      arm.add(box(0.12, 0.12, 0.5, skin, x, 0, 0.15));
      const claw = mesh(new THREE.ConeGeometry(0.08, 0.5, 4), bone, x, 0, 0.6);
      claw.rotation.x = Math.PI / 2;
      arm.add(claw);
    }
  } else if (kind === "brute" || kind === "boss") {
    body.add(box(1.25, 1, 0.8, skin, 0, 1.2, 0));
    body.add(box(1.0, 0.45, 0.7, dark, 0, 0.65, 0));
    body.add(box(0.55, 0.45, 0.5, skin, 0, 1.9, 0.2));
    eyes(1.95, 0.47);
    horn(-0.42, 2.1, 1.0, 1.4);
    horn(0.42, 2.1, -1.0, 1.4);
    body.add(box(0.38, 0.55, 0.45, skin, -0.3, 0.28, 0));
    body.add(box(0.38, 0.55, 0.45, skin, 0.3, 0.28, 0));
    body.add(box(0.4, 1.1, 0.45, skin, 0.88, 1.05, 0));
    body.add(box(0.5, 0.5, 0.55, dark, 0.88, 0.45, 0));
    arm.position.set(-0.88, 1.5, 0);
    arm.add(box(0.4, 0.4, 0.9, skin, 0, -0.1, 0.3));
    arm.add(box(0.2, 0.2, 1, dark, 0, -0.1, 1.1));
    arm.add(box(0.65, 0.65, 0.65, std(0x555566, { metalness: 0.7 }), 0, -0.1, 1.7));
    if (kind === "boss") {
      const crown = mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.3, 6, 1, true), std(0xffcc33, { metalness: 0.8, side: THREE.DoubleSide }), 0, 2.3, 0.2);
      body.add(crown);
      const core = mesh(new THREE.OctahedronGeometry(0.25), std(0xff3355, { emissive: 0xff2244, emissiveIntensity: 3 }), 0, 1.3, 0.45);
      body.add(core);
      for (const x of [-0.75, 0.75]) {
        for (let i = 0; i < 3; i++) horn(x + (i - 1) * 0.15, 1.85, (x > 0 ? -1 : 1) * 0.4, 1.1);
      }
    }
  } else {
    body.add(mesh(new THREE.ConeGeometry(0.6, 1.4, 7), skin, 0, 0.95, 0));
    body.add(box(0.42, 0.42, 0.42, dark, 0, 1.75, 0));
    body.add(mesh(new THREE.ConeGeometry(0.38, 0.8, 6), skin, 0, 2.25, -0.04));
    eyes(1.76, 0.23, 0.85);
    arm.position.set(-0.55, 1.2, 0);
    arm.add(box(0.08, 0.08, 1.1, dark, 0, 0, 0.3));
    arm.add(mesh(new THREE.IcosahedronGeometry(0.2), std(0xff66ff, { emissive: 0xff44ff, emissiveIntensity: 3 }), 0, 0, 0.95));
  }

  if (kind === "brute") root.scale.setScalar(1.3);
  if (kind === "boss") root.scale.setScalar(2.1);

  const mats = new Set<THREE.MeshStandardMaterial>();
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m) mats.add(m);
  });
  return { root, body, arm, mats: [...mats], color };
}

export interface Arena {
  braziers: THREE.Vector3[];
  runes: THREE.Object3D;
}

export function buildArena(scene: THREE.Scene, radius: number): Arena {
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const x = c.getContext("2d")!;
  x.fillStyle = "#14131f";
  x.fillRect(0, 0, 1024, 1024);
  const t = 64;
  for (let j = 0; j < 16; j++) {
    for (let i = -1; i < 16; i++) {
      const l = 17 + Math.random() * 9;
      x.fillStyle = `hsl(${235 + Math.random() * 25}, 16%, ${l}%)`;
      x.fillRect(i * t + (j % 2) * 32 + 2, j * t + 2, t - 4, t - 4);
    }
  }
  for (let i = 0; i < 4000; i++) {
    x.fillStyle = Math.random() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.2)";
    x.fillRect(Math.random() * 1024, Math.random() * 1024, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const floor = mesh(new THREE.CircleGeometry(radius + 1, 72), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.castShadow = false;
  scene.add(floor);

  const side = mesh(new THREE.CylinderGeometry(radius + 1, radius - 3, 6, 72, 1, true), std(0x1c1a2b), 0, -3.01, 0);
  side.castShadow = false;
  scene.add(side);

  const runes = new THREE.Group();
  const runeMat = new THREE.MeshBasicMaterial({ color: 0x4433aa, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const [a, b] of [[5.8, 6], [6.6, 6.68], [radius - 0.5, radius - 0.3]]) {
    const r = new THREE.Mesh(new THREE.RingGeometry(a, b, 96), runeMat);
    r.rotation.x = -Math.PI / 2;
    r.position.y = 0.02;
    scene.add(r);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const g = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.3, i % 2 ? 3 : 4), runeMat);
    g.rotation.x = -Math.PI / 2;
    g.position.set(Math.cos(a) * 6.3, 0.025, Math.sin(a) * 6.3);
    runes.add(g);
  }
  scene.add(runes);

  const braziers: THREE.Vector3[] = [];
  const stone = std(0x3b3854, { roughness: 0.9 });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.2;
    const px = Math.cos(a) * (radius + 0.4);
    const pz = Math.sin(a) * (radius + 0.4);
    // keep the near (camera) side low so it never blocks the view
    const near = pz > radius * 0.5;
    const h = near ? 1 : i % 2 ? 3 : 5;
    scene.add(box(1.4, h, 1.4, stone, px, h / 2, pz));
    scene.add(box(1.8, 0.35, 1.8, stone, px, h + 0.15, pz));
    const flame = mesh(new THREE.OctahedronGeometry(0.4), glow(i % 2 ? 0xff7a22 : 0x8855ff, 3), px, h + 0.8, pz);
    flame.castShadow = false;
    scene.add(flame);
    braziers.push(new THREE.Vector3(px, h + 0.8, pz));
  }

  // floating rocks in the void
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = radius + 7 + Math.random() * 30;
    const r = mesh(new THREE.DodecahedronGeometry(0.5 + Math.random() * 2, 0), stone, Math.cos(a) * d, -4 - Math.random() * 14, Math.sin(a) * d);
    r.rotation.set(Math.random() * 6, Math.random() * 6, 0);
    r.castShadow = false;
    scene.add(r);
  }

  const stars = new Float32Array(1500 * 3);
  for (let i = 0; i < 1500; i++) {
    stars[i * 3] = (Math.random() - 0.5) * 200;
    stars[i * 3 + 1] = -20 - Math.random() * 40;
    stars[i * 3 + 2] = (Math.random() - 0.5) * 200;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(stars, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0x9999ff, size: 0.25, fog: false })));

  return { braziers, runes };
}
