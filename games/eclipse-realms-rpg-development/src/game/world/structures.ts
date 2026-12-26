import * as THREE from "three";
import type { Poi } from "../data/world";
import { box, cone, cyl, glow, ico, mergeRig, part, sphere, toon, torus } from "../models/kit";
import { animateHumanoid, makeHumanoid, type Humanoid } from "../models/humanoid";
import type { Physics, ColliderHandle } from "../physics";
import { height } from "./terrain";

export interface Climbable {
  x: number;
  z: number;
  top: number;
  bottom: number;
  nx: number; // outward normal of the climbable face
  nz: number;
}

export interface Built {
  poi: Poi;
  group: THREE.Group;
  colliders: ColliderHandle[];
  npc?: Humanoid;
  climb?: Climbable;
  update?: (t: number, dt: number) => void;
  flag?: THREE.Object3D; // toggled when opened / lit / harvested
  lit?: THREE.Object3D;
  platforms?: { x: number; z: number; y: number; r: number }[];
}

const NPC_LOOKS: Record<string, Parameters<typeof makeHumanoid>[0]> = {
  maren: { cloth: 0x6a4a8a, trim: 0xd8b46a, hair: 0xdedede, hairStyle: "long" },
  bram: { cloth: 0x4a6a3a, trim: 0x8a5a30, hair: 0x4a3020, hairStyle: "hood", cape: 0x2f4a2a },
  isla: { cloth: 0x2a7a9a, trim: 0xf0e0c0, hair: 0xb0502a, hairStyle: "long" },
  rook: { cloth: 0x7a2a22, trim: 0x8a8f99, armor: 0x6a707c, hair: 0x222222, hairStyle: "spiky", bulk: 1.3, cape: 0x5a1a1a },
  vesper: { cloth: 0x1f1830, trim: 0x8a4dff, hair: 0x2a1a3a, eyes: 0xc060ff, hairStyle: "long", cape: 0x3a1a5a },
  seren: { cloth: 0xf0ead8, trim: 0xe0b040, hair: 0xfff0b0, hairStyle: "crown" },
  ivo: { cloth: 0x4a5a7a, trim: 0xcfe8ff, hair: 0xffffff, hairStyle: "hood", cape: 0x6a7a9a },
  echo: { cloth: 0x2d4a8a, trim: 0x88e0ff, skin: 0x9ac8ff, hair: 0xc0e8ff, eyes: 0xffffff },
};
const SERVICE_COLORS: Record<string, [number, number]> = { inn: [0xa0603a, 0xe8c070], blacksmith: [0x4a3a34, 0xc86a30], merchant: [0x8a3a6a, 0xf0d060], healer: [0xe8e8f0, 0x50c890], guild: [0x35506a, 0xd0a040] };

export function buildPoi(poi: Poi, physics: Physics): Built {
  const group = new THREE.Group();
  const y = height(poi.x, poi.z);
  group.position.set(poi.x, y, poi.z);
  const b: Built = { poi, group, colliders: [] };
  const solid = (dx: number, dy: number, dz: number, hx: number, hy: number, hz: number, rot = 0) => b.colliders.push(physics.box(poi.x + dx, y + dy, poi.z + dz, hx, hy, hz, rot));
  const post = (dx: number, dz: number, h: number, r: number) => b.colliders.push(physics.cylinder(poi.x + dx, height(poi.x + dx, poi.z + dz) + h / 2, poi.z + dz, h / 2, r));
  const gy = (dx: number, dz: number) => height(poi.x + dx, poi.z + dz) - y;
  const stone = toon(0x9a968c), wood = toon(0x7a5434), dark = toon(0x2a2430), gold = toon(0xe0b450, 0xe0b450, 0.2);

  const house = (dx: number, dz: number, w: number, d: number, rot: number, roof: number, wall: number) => {
    const h = new THREE.Group();
    h.position.set(dx, gy(dx, dz), dz);
    h.rotation.y = rot;
    group.add(h);
    part(h, box(w, 3, d), toon(wall), [0, 1.5, 0]);
    part(h, box(w + 0.2, 0.3, d + 0.2), stone, [0, 0.15, 0]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) part(h, box(0.24, 3.1, 0.24), wood, [(sx * w) / 2, 1.55, (sz * d) / 2]);
    part(h, cone(Math.max(w, d) * 0.82, 2.3, 4), toon(roof), [0, 4.1, 0], [0, Math.PI / 4, 0], [w / Math.max(w, d), 1, d / Math.max(w, d)], 0.03);
    part(h, box(1, 1.9, 0.1), dark, [0, 0.95, d / 2 + 0.02]);
    for (const sx of [-1, 1]) part(h, box(0.7, 0.7, 0.08), glow(0xffc860), [sx * w * 0.3, 1.8, d / 2 + 0.02]);
    part(h, box(0.5, 1.4, 0.5), stone, [w * 0.25, 4, -d * 0.15]);
    solid(dx, gy(dx, dz) + 1.6, dz, w / 2, 1.6, d / 2, rot);
  };
  const person = (look: Parameters<typeof makeHumanoid>[0], dz = 0) => {
    const h = makeHumanoid(look);
    h.root.position.set(0, gy(0, dz), dz);
    group.add(h.root);
    b.npc = h;
    post(0, dz, 2, 0.4);
  };
  const banner = (color: number) => {
    part(group, cyl(0.06, 0.08, 3.4), wood, [-1.6, 1.7, -0.6]);
    part(group, box(0.9, 1.3, 0.04), toon(color), [-1.1, 2.6, -0.6]);
  };

  switch (poi.kind) {
    case "village": {
      const roofs = { verdant: 0x8a3a2a, tidemark: 0x2a6a8a, ashen: 0x3a2a2a, shadow: 0x3a2a5a, celestial: 0xc8a040, frost: 0x4a6a9a, abyss: 0x2a1a3a }[poi.region];
      const walls = { verdant: 0xe8dcc0, tidemark: 0xf4ecd8, ashen: 0x8a7468, shadow: 0x6a6478, celestial: 0xfaf4e4, frost: 0xa89080, abyss: 0x4a4058 }[poi.region];
      house(-24, -14, 7, 6, 0.7, roofs, walls);
      house(2, -24, 8, 6, 0, roofs, walls);
      house(25, -13, 6, 6, -0.7, roofs, walls);
      house(26, 16, 6, 5, -2.2, roofs, walls);
      house(-24, 17, 7, 5, 2.2, roofs, walls);
      part(group, cyl(1.5, 1.6, 0.9, 10), stone, [0, 0.45, -5]);
      part(group, cyl(1.2, 1.2, 0.05, 10), glow(0x4ac0ff), [0, 0.92, -5]);
      part(group, cone(1.9, 1, 8), toon(roofs), [0, 3.4, -5]);
      for (const s of [-1, 1]) part(group, cyl(0.1, 0.1, 2.6), wood, [s * 1.3, 1.7, -5]);
      post(0, -5, 1, 1.6);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.047 + 0.5, dx = Math.cos(a) * 19, dz = Math.sin(a) * 19;
        part(group, cyl(0.08, 0.1, 2.6), dark, [dx, gy(dx, dz) + 1.3, dz]);
        part(group, ico(0.22), glow(0xffd070), [dx, gy(dx, dz) + 2.75, dz]);
        post(dx, dz, 2.6, 0.15);
      }
      break;
    }
    case "inn": case "blacksmith": case "merchant": case "healer": case "guild": {
      const [c, t] = SERVICE_COLORS[poi.kind];
      person({ cloth: c, trim: t, hair: poi.kind === "blacksmith" ? 0x2a1a10 : 0x9a6a40, hairStyle: poi.kind === "healer" ? "hood" : poi.kind === "merchant" ? "long" : "spiky", bulk: poi.kind === "blacksmith" ? 1.4 : 1 });
      banner(t);
      if (poi.kind === "blacksmith") {
        part(group, box(1, 0.5, 0.5), dark, [1.3, 0.75, 0.4]);
        part(group, box(0.5, 0.5, 0.35), dark, [1.3, 0.25, 0.4]);
        part(group, box(1.2, 1.2, 1), stone, [2.2, 0.6, -1]);
        part(group, box(0.7, 0.3, 0.1), glow(0xff6a20), [2.2, 0.7, -0.48]);
        post(1.8, -0.2, 1.2, 0.9);
      } else if (poi.kind === "merchant") {
        part(group, box(2.4, 0.9, 0.8), wood, [0.4, 0.45, 1.1]);
        part(group, box(2.8, 0.12, 2), toon(t), [0.4, 2.7, 0.4], [0.18, 0, 0]);
        for (let i = 0; i < 4; i++) part(group, sphere(0.14), glow([0xff5060, 0x50a0ff, 0x60e080, 0xffd040][i]), [-0.4 + i * 0.5, 1.05, 1.1]);
        solid(0.4, 0.45, 1.1, 1.2, 0.45, 0.4);
      } else if (poi.kind === "inn") {
        part(group, torus(0.5, 0.08), gold, [-1.1, 3.5, -0.6]);
        part(group, ico(0.2), glow(0xffd070), [-1.1, 3.5, -0.6]);
        part(group, box(1.4, 0.8, 0.9), wood, [1.8, 0.4, 0]);
        part(group, box(1.5, 0.2, 1), gold, [1.8, 0.88, 0]);
      }
      break;
    }
    case "npc":
      person(NPC_LOOKS[poi.npc!] ?? { cloth: 0x555577, trim: 0xaaaacc });
      part(group, ico(0.18), glow(0xffe060), [0, 2.55, 0]);
      b.flag = group.children[group.children.length - 1];
      break;
    case "board": {
      part(group, box(2.4, 1.5, 0.15), wood, [0, 1.7, 0]);
      for (const s of [-1, 1]) part(group, box(0.18, 2.6, 0.18), wood, [s * 1.2, 1.3, 0]);
      for (let i = 0; i < 5; i++) part(group, box(0.4, 0.5, 0.02), toon(0xf0e4c0), [-0.8 + i * 0.4, 1.6 + (i % 2) * 0.3, 0.1], [0, 0, (i - 2) * 0.07]);
      part(group, box(2.8, 0.2, 0.6), toon(0x7a3a2a), [0, 2.65, 0]);
      solid(0, 1.3, 0, 1.3, 1.3, 0.15);
      break;
    }
    case "waypoint": {
      part(group, cyl(1.8, 2.1, 0.3, 8), stone, [-4, gy(-4, 3) + 0.15, 3]);
      const gem = part(group, new THREE.OctahedronGeometry(0.55), glow(0x50e0ff), [-4, gy(-4, 3) + 2.4, 3], [0, 0, 0], [1, 1.8, 1], 0.08);
      const ring = part(group, torus(1.1, 0.06), glow(0x50e0ff), [-4, gy(-4, 3) + 2.4, 3], [Math.PI / 2, 0, 0]);
      post(-4, 3, 3, 0.5);
      b.update = (t) => {
        gem.rotation.y = t;
        ring.rotation.set(Math.PI / 2 + Math.sin(t) * 0.3, 0, t * 0.7);
      };
      break;
    }
    case "chest": {
      part(group, box(1.1, 0.6, 0.75), toon(0x8a5428), [0, 0.3, 0], [0, 0, 0], 1, 0.06);
      part(group, box(1.16, 0.1, 0.8), gold, [0, 0.55, 0]);
      const lid = new THREE.Group();
      lid.position.set(0, 0.6, -0.37);
      group.add(lid);
      part(lid, cyl(0.38, 0.38, 1.1, 10), toon(0x9a6030), [0, 0, 0.37], [0, 0, Math.PI / 2], [0.7, 1, 1], 0.05);
      part(lid, box(0.18, 0.24, 0.06), gold, [0, 0, 0.77]);
      b.flag = lid;
      post(0, 0, 0.9, 0.55);
      break;
    }
    case "node_herb": {
      const n = new THREE.Group();
      group.add(n);
      for (let i = 0; i < 5; i++) part(n, cone(0.09, 0.6, 4), toon(0x4ac070), [Math.cos(i * 1.26) * 0.22, 0.3, Math.sin(i * 1.26) * 0.22], [Math.sin(i * 1.26) * 0.4, 0, -Math.cos(i * 1.26) * 0.4]);
      part(n, ico(0.14), glow(0xbaffe0), [0, 0.7, 0]);
      b.flag = n;
      break;
    }
    case "node_ore": case "node_crystal": {
      part(group, ico(0.8), toon(0x5a5660), [0, 0.25, 0], [1, 2, 0], [1.2, 0.8, 1], 0.05);
      const n = new THREE.Group();
      group.add(n);
      const col = poi.kind === "node_ore" ? 0xffa860 : 0x80d0ff;
      for (let i = 0; i < 5; i++) part(n, new THREE.OctahedronGeometry(0.2), glow(col), [Math.cos(i * 2) * 0.55, 0.55 + (i % 2) * 0.3, Math.sin(i * 2) * 0.55], [i, i, 0], [1, 1.7, 1]);
      b.flag = n;
      post(0, 0, 1.2, 0.85);
      break;
    }
    case "fishing": {
      group.rotation.y = Number(poi.data ?? 0);
      if (poi.region === "frost") part(group, cyl(2.2, 2.2, 0.08, 20), toon(0x1c4a70), [0, 0.06, 2.6]);
      part(group, box(1.6, 0.2, 2.6), wood, [0, 0.5, 0]);
      for (const s of [-1, 1]) part(group, cyl(0.1, 0.1, 2), wood, [s * 0.7, 0, 1.1]);
      const bob = part(group, sphere(0.16), glow(0xff4040), [0, 1, 3]);
      part(group, cyl(0.02, 0.03, 2), wood, [0.6, 1.3, 0.8], [0.8, 0, 0]);
      b.update = (t) => (bob.position.y = 0.9 + Math.sin(t * 3) * 0.1);
      break;
    }
    case "lore": {
      part(group, box(1, 1.6, 0.3), toon(0x7a7a8a), [0, 0.8, 0], [-0.08, 0, 0], 1, 0.05);
      for (let i = 0; i < 5; i++) part(group, box(0.7 - (i % 2) * 0.2, 0.06, 0.04), glow(0x70f0d0), [0, 1.35 - i * 0.2, 0.18 - i * 0.015]);
      post(0, 0, 1.6, 0.5);
      break;
    }
    case "ruin": case "temple": {
      const temple = poi.kind === "temple";
      const col = temple ? 0xd8c8a0 : 0x8a8678;
      const m = toon(col);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2, dx = Math.cos(a) * 9, dz = Math.sin(a) * 9;
        const hh = temple ? 5.5 : 1.5 + ((i * 37) % 5);
        part(group, cyl(0.55, 0.65, hh, 8), m, [dx, gy(dx, dz) + hh / 2, dz], [0, 0, temple ? 0 : ((i % 3) - 1) * 0.07], 1, 0.03);
        part(group, box(1.4, 0.35, 1.4), m, [dx, gy(dx, dz) + hh, dz], [0, a, 0]);
        post(dx, dz, hh, 0.65);
      }
      if (temple) {
        part(group, torus(9, 0.45), m, [0, 6, 0], [Math.PI / 2, 0, 0]);
        part(group, cone(3.5, 2.5, 4), gold, [0, 8.5, 0], [Math.PI, 0, 0]);
      } else {
        part(group, box(8, 0.7, 0.9), m, [2, 0.4, -12], [0, 0.3, 0.06]);
        part(group, box(1.2, 4, 1.2), m, [-12, gy(-12, 3) + 2, 3], [0, 0.5, 0.12]);
      }
      part(group, cyl(1.3, 1.6, 0.6, 6), m, [0, 0.3, 0]);
      const orb = part(group, ico(0.45, 1), glow(temple ? 0xffd860 : 0x60ffd0), [0, 1.7, 0]);
      post(0, 0, 0.6, 1.4);
      b.update = (t) => (orb.position.y = 1.7 + Math.sin(t * 2) * 0.2);
      break;
    }
    case "cave": {
      const m = toon(poi.region === "frost" ? 0xaacbe8 : 0x6a6260);
      for (let i = 0; i < 13; i++) {
        const a = -0.45 + (i / 12) * (Math.PI * 2 - 1.0) + Math.PI / 2 + 0.45;
        const dx = Math.cos(a) * 7.5, dz = Math.sin(a) * 7.5;
        part(group, ico(2.8), m, [dx, gy(dx, dz) + 1.2, dz], [i, i * 2, 0], [1, 1.35, 1], 0.03);
        post(dx, dz, 4.5, 2.2);
      }
      for (let i = 0; i < 7; i++) part(group, ico(3.6), m, [Math.cos(i) * (i ? 4 : 0), 6.2, Math.sin(i) * (i ? 4 : 0) - 1], [i, i, i], [1.2, 0.55, 1.2]);
      for (let i = 0; i < 6; i++) part(group, new THREE.OctahedronGeometry(0.3), glow(i % 2 ? 0x60e0ff : 0xc080ff), [Math.cos(i * 2.1) * 4.5, 0.6, Math.sin(i * 2.1) * 4.5 - 1], [0.3, 0, 0.3], [1, 2.2, 1]);
      part(group, box(1.2, 0.3, 0.6), toon(0xd04060), [0, 0.2, -3]);
      break;
    }
    case "dungeon": {
      const m = toon(0x4a4458);
      for (const s of [-1, 1]) {
        part(group, box(1.6, 6, 2), m, [s * 3, 3, 0], [0, 0, 0], 1, 0.03);
        solid(s * 3, 3, 0, 0.8, 3, 1);
        part(group, cyl(0.3, 0.2, 0.8), dark, [s * 3, 3, 1.3]);
        part(group, ico(0.35), glow(0xff8030), [s * 3, 3.7, 1.3]);
      }
      part(group, box(9, 1.6, 2.4), m, [0, 6.6, 0]);
      part(group, cone(1.2, 1.6, 4), gold, [0, 8.2, 0]);
      const veil = part(group, box(4.4, 5.6, 0.2), glow(0x8040ff).clone(), [0, 2.8, 0]);
      const vm = veil.material as THREE.MeshToonMaterial;
      vm.transparent = true;
      veil.castShadow = false;
      b.update = (t) => (vm.opacity = 0.45 + Math.sin(t * 2.5) * 0.15);
      break;
    }
    case "lair": {
      const colors: Record<string, number> = { elderwood: 0x5a7a3a, leviathan: 0x4aa0a0, inferno: 0x5a2a20, executioner: 0x3a2a5a, seraph: 0xe8dcae, monarch: 0xb0d8f0, devourer: 0x40184a, colossus: 0x6a5a50, stormfang: 0x4a5a80, admiral: 0x2a5a50 };
      const c = colors[poi.data!] ?? 0x777777;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2, dx = Math.cos(a) * 27, dz = Math.sin(a) * 27;
        if (i % 7 === 3) continue;
        part(group, cone(1.1, 5 + (i % 3) * 1.8, 5), toon(c), [dx, gy(dx, dz) + 2.4, dz], [Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18], 1, 0.03);
        part(group, ico(0.25), glow(c), [dx * 0.95, gy(dx, dz) + 1.6, dz * 0.95]);
        post(dx, dz, 5, 0.9);
      }
      break;
    }
    case "puzzle": {
      if (poi.data === "fire") {
        part(group, cyl(0.35, 0.5, 1.2, 8), stone, [0, 0.6, 0]);
        part(group, cyl(0.8, 0.35, 0.5, 8), dark, [0, 1.4, 0]);
        const flame = new THREE.Group();
        group.add(flame);
        part(flame, cone(0.45, 1.2, 7), glow(0xff7a20), [0, 2.2, 0]);
        part(flame, cone(0.25, 0.8, 6), glow(0xffd040), [0, 2.1, 0.1]);
        b.lit = flame;
        b.update = (t) => flame.scale.set(1, 1 + Math.sin(t * 11) * 0.12, 1);
      } else {
        part(group, cyl(0.5, 0.7, 0.8, 6), stone, [0, 0.4, 0]);
        part(group, torus(0.8, 0.1), gold, [0, 1.8, 0]);
        part(group, cyl(0.75, 0.75, 0.06, 16), toon(0xa8c0d8), [0, 1.8, 0], [Math.PI / 2, 0, 0]);
        const beam = part(group, cyl(0.25, 0.25, 30), glow(0xfff0a0), [0, 16, 0]);
        beam.castShadow = false;
        b.lit = beam;
      }
      post(0, 0, 1.6, 0.6);
      break;
    }
    case "clue": {
      const kind = poi.name;
      if (kind === "Monster Tracks") for (let i = 0; i < 6; i++) {
        const dx = (i % 2) * 0.9 - 0.45, dz = i * 1.1 - 3;
        part(group, cyl(0.35, 0.35, 0.06, 7), dark, [dx, gy(dx, dz) + 0.05, dz]);
        for (let j = -1; j <= 1; j++) part(group, cone(0.1, 0.4, 3), dark, [dx + j * 0.22, gy(dx, dz) + 0.07, dz + 0.45], [Math.PI / 2, 0, 0], [1, 1, 0.2]);
      } else if (kind === "Hunter's Record") {
        part(group, box(0.6, 0.12, 0.8), toon(0x8a3020), [0, 0.6, 0], [0, 0.4, 0]);
        part(group, cyl(0.3, 0.35, 0.55), wood, [0, 0.28, 0]);
      } else {
        for (let i = 0; i < 5; i++) part(group, box(2.2, 0.18, 0.22), dark, [Math.cos(i) * 1.4, gy(Math.cos(i) * 1.4, Math.sin(i * 2)) + 0.2, Math.sin(i * 2) * 1.4], [0, i * 1.3, 0.25]);
        part(group, cone(1, 1.2, 4), toon(0x9a8a6a), [1.5, 0.4, -1.2], [0.6, 0, 0.3]);
      }
      part(group, new THREE.OctahedronGeometry(0.14), glow(0xffb020), [0, 1.6, 0]);
      b.flag = group.children[group.children.length - 1];
      break;
    }
    case "shipwreck": {
      const hull = new THREE.Group();
      hull.rotation.set(0.12, 0.6, 0.22);
      hull.position.set(-6, 0.6, -3);
      group.add(hull);
      part(hull, box(4.5, 2.2, 13), toon(0x5a4030), [0, 0, 0], [0, 0, 0], 1, 0.02);
      part(hull, cone(2.6, 4, 4), toon(0x4a3428), [0, 0, 8.4], [Math.PI / 2, Math.PI / 4, 0]);
      part(hull, cyl(0.25, 0.35, 10), wood, [0, 5, 1], [0.1, 0, 0.2]);
      part(hull, box(4.5, 3, 0.1), toon(0xb8b09a), [0.6, 7, 1.2], [0.1, 0.2, 0.2]);
      solid(-6, 0.8, -3, 2.3, 1.1, 6.5, 0.6);
      part(group, ico(0.3), glow(0xffd070), [0, 1, 0]);
      break;
    }
    case "updraft": {
      const rings: THREE.Mesh[] = [];
      part(group, torus(2.6, 0.18), glow(0x90ffd8), [0, 0.25, 0], [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 5; i++) rings.push(part(group, torus(2.2, 0.05), glow(0xc0fff0), [0, i * 3, 0], [Math.PI / 2, 0, 0]));
      const islandY = 15;
      const ix = 12, iz = 0;
      part(group, cyl(8, 8, 1, 10), toon(0x9ac870), [ix, islandY, iz]);
      part(group, cone(8, 9, 10), toon(0xb0a088), [ix, islandY - 5, iz], [Math.PI, 0, 0], 1, 0.02);
      part(group, cyl(0.2, 0.35, 2.4), toon(0xd8c8b0), [ix + 4, islandY + 1.6, iz - 3]);
      part(group, ico(1.7, 1), toon(0xffc4dc), [ix + 4, islandY + 3.4, iz - 3]);
      for (let i = 0; i < 4; i++) part(group, box(0.25, 40, 0.1), glow(0xa0e0ff), [ix + 7.6, islandY - 19, iz - 1 + i * 0.6]).castShadow = false;
      part(group, box(1.1, 0.7, 0.75), toon(0x8a5428), [ix, islandY + 0.85, iz]);
      part(group, box(1.16, 0.12, 0.8), gold, [ix, islandY + 1.1, iz]);
      b.colliders.push(physics.cylinder(poi.x + ix, y + islandY, poi.z + iz, 0.5, 8));
      b.platforms = [{ x: poi.x + ix, z: poi.z + iz, y: y + islandY + 0.5, r: 8 }];
      b.update = (t) => rings.forEach((r, i) => {
        r.position.y = ((t * 7 + i * 4) % 20) + 0.5;
        r.scale.setScalar(1 - r.position.y / 45);
      });
      break;
    }
    case "climb": {
      const h = 11;
      const base = Math.min(gy(0, 3.4), 0);
      part(group, box(6, h - base, 6), toon(0x8a8272), [0, (h + base) / 2, 0], [0, 0, 0], 1, 0.015);
      for (let i = 0; i < 22; i++) part(group, box(2.6 - (i % 3) * 0.4, 0.16, 0.12), toon(0x3f8a3a), [((i % 2) - 0.5) * 0.5, 0.3 + i * 0.5, 3.08]);
      for (const s of [-1, 1]) part(group, cyl(0.07, 0.07, h), toon(0x4a7a30), [s * 1.2, h / 2, 3.08]);
      for (let i = 0; i < 8; i++) part(group, box(1, 0.8, 1), toon(0x7a7264), [Math.cos(i * 0.785) * 2.7, h + 0.4, Math.sin(i * 0.785) * 2.7]).visible = Math.sin(i * 0.785) < 0.7;
      solid(0, (h + base) / 2, 0, 3, (h - base) / 2, 3);
      part(group, box(1.1, 0.7, 0.75), toon(0x8a5428), [0, h + 0.35, -1]);
      part(group, box(1.16, 0.12, 0.8), gold, [0, h + 0.6, -1]);
      b.climb = { x: poi.x, z: poi.z + 3, top: y + h, bottom: y + gy(0, 3.6), nx: 0, nz: 1 };
      break;
    }
    case "seal": {
      part(group, cyl(5, 5.4, 0.4, 7), stone, [0, 0.2, 0]);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        part(group, box(0.7, 2.6 + (i === 0 ? -1.4 : 0), 0.4), toon(0x6a6878), [Math.cos(a) * 4.4, 1.5, Math.sin(a) * 4.4], [0, -a + Math.PI / 2, i === 0 ? 0.4 : 0]);
        part(group, ico(0.16), glow([0x555566, 0x6affee, 0xff7a2a, 0xb050ff, 0xffe28a, 0x88e0ff, 0x9dff6a][i]), [Math.cos(a) * 4.1, 1.8, Math.sin(a) * 4.1]);
      }
      const core = part(group, new THREE.OctahedronGeometry(0.7), glow(0x9dff6a), [0, 2, 0], [0, 0, 0], [1, 1.6, 1], 0.08);
      post(0, 0, 0.7, 0.8);
      b.update = (t) => {
        core.rotation.y = t * 0.8;
        core.position.y = 2 + Math.sin(t * 1.5) * 0.25;
      };
      break;
    }
    case "portal": {
      part(group, torus(2.6, 0.45), toon(0x2a2038), [0, 2.8, 0]);
      const sw = part(group, torus(1.7, 0.6), glow(0x8a30ff), [0, 2.8, 0], [0, 0, 0], [1, 1, 0.1]);
      const sw2 = part(group, ico(1.3, 1), glow(0x300860), [0, 2.8, 0], [0, 0, 0], [1, 1, 0.08]);
      for (const s of [-1, 1]) post(s * 2.6, 0, 3, 0.5);
      b.update = (t) => {
        sw.rotation.z = t * 2;
        sw2.rotation.z = -t * 3;
      };
      break;
    }
  }
  // static scenery collapses into a handful of draw calls
  if (["village", "lair", "climb", "board", "cave"].includes(poi.kind)) mergeRig(group);
  if (b.npc) {
    const npc = b.npc;
    const prev = b.update;
    b.update = (t, dt) => {
      prev?.(t, dt);
      animateHumanoid(npc, { state: "idle", t: t + poi.x, speed: 0, p: 0 }, dt);
    };
  }
  return b;
}
