import * as THREE from "three";
import { addOutlines, bake, ball, box, cone, cyl, mesh, sphere, toon } from "../render/geo";
import type { ZephyrSpecialId } from "../systems/zephyr";

export type PetFlight = "ground" | "flying" | "landing";
export const PET_SPEEDS = { ground: { normal: 16, boost: 27 }, flight: { normal: 32, boost: 56 } } as const;
export const PET_FLIGHT = { rise: 16, descend: 20, takeoff: 3.2, maxAltitude: 700, dismountClearance: 2.5 } as const;

/** What Zephyr should be doing this frame. Everything is blended, so transitions never snap. */
export interface ZephyrPose {
  flying: boolean;
  moving: boolean;
  boost: boolean;
  /** Dive pitch while Skyfall Talon is active, otherwise null. */
  special: ZephyrSpecialId | null;
  /** 0..1 progress through the active special. */
  specialT: number;
  /** Ground speed in units per second, used for gait timing. */
  speed: number;
  /** Mounted: the rider is on Zephyr, so the aura and idle sway are calmer. */
  mounted: boolean;
}

export interface ZephyrModel {
  root: THREE.Group;
  height: number;
  radius: number;
  materials: THREE.MeshToonMaterial[];
  /** Advances the rig. `phase` is a gait phase accumulated by the caller. */
  pose(p: ZephyrPose, t: number, phase: number, dt: number): void;
}

type Blend = { fly: number; move: number; boost: number; dive: number; flare: number; rear: number; veil: number };

/**
 * Zephyr: a winged, scarfed sky fox with a crystal mane, twin glowing tails and a
 * ground aura. Built from simple primitives and animated with blended poses.
 */
export function buildCompanion(): ZephyrModel {
  const root = new THREE.Group(), body = new THREE.Group();
  root.name = "Zephyr"; body.name = "body";
  root.add(body);
  const fur = toon({ color: 0x386aa8 }), dark = toon({ color: 0x243859 }), pale = toon({ color: 0xe5f6f3 });
  const accent = toon({ color: 0x72dce4 }), gold = toon({ color: 0xf5be66 }), leather = toon({ color: 0x634374 });
  const scarfMat = toon({ color: 0x2fb7c8, side: THREE.DoubleSide });
  const eye = toon({ color: 0x8df8e6, emissive: 0x48e8ce, emissiveIntensity: 0.9 });
  const crystalMat = toon({ color: 0xbdf7ff, emissive: 0x3fd8e8, emissiveIntensity: 0.55, transparent: true, opacity: 0.88 });
  const gemMat = toon({ color: 0xfff1b8, emissive: 0xffc860, emissiveIntensity: 0.8 });
  const wingMat = toon({ color: 0x76dbe8, side: THREE.DoubleSide });
  const group = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g;
  };
  const add = (geo: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D, x: number, y: number, z: number, rotation?: [number, number, number]) => {
    const m = mesh(geo, material, [x, y, z], parent); if (rotation) m.rotation.set(...rotation); return m;
  };

  /* body and torso */
  const torso = group(body, 0, 1.04, 0);
  torso.name = "torso";
  add(sphere(0.47, 13, 9).scale(0.93, 0.82, 1.45), fur, torso, 0, 0, 0);
  add(sphere(0.40, 11, 8).scale(0.95, 1, 1), fur, torso, 0, 0.09, 0.46);
  add(sphere(0.27, 10, 8).scale(0.8, 0.65, 1.35), pale, torso, 0, -0.13, 0.48);
  add(sphere(0.31, 10, 8).scale(1, 0.55, 1.25), fur, torso, 0, -0.02, -0.48);
  add(sphere(0.25, 10, 8).scale(1.1, 0.5, 1.3), pale, torso, 0, -0.2, -0.22);
  add(sphere(0.26, 10, 8).scale(1.25, 0.26, 1.65), leather, torso, 0, 0.37, -0.12);
  add(box(0.48, 0.045, 0.13), gold, torso, 0, 0.45, -0.1);
  add(new THREE.OctahedronGeometry(0.10).scale(0.8, 1.15, 0.45), eye, torso, 0, 0.50, -0.10);
  for (const s of [-1, 1]) {
    add(box(0.09, 0.07, 0.62), gold, torso, s * 0.31, 0.33, -0.12, [0, 0, s * 0.16]);
    add(box(0.08, 0.29, 0.12), leather, torso, s * 0.42, 0.08, -0.15, [0, 0, s * 0.22]);
    add(box(0.11, 0.055, 0.18), gold, torso, s * 0.43, -0.07, -0.15);
    add(sphere(0.045, 8, 6), gemMat, torso, s * 0.43, 0.02, -0.15).userData.noOutline = true;
  }

  /* crystal mane: five shards that pulse along the spine */
  const crystals: THREE.Group[] = [];
  for (let i = 0; i < 5; i++) {
    const shard = group(torso, 0, 0.36 - i * 0.02, 0.30 - i * 0.17);
    shard.name = `crystal-${i}`; crystals.push(shard);
    const h = 0.34 - i * 0.04;
    const m = add(new THREE.OctahedronGeometry(0.075 - i * 0.006).scale(0.7, h / 0.075, 0.55), crystalMat, shard, 0, h * 0.5, 0);
    m.userData.noOutline = true;
    shard.rotation.x = -0.45;
  }

  /* scarf: a teal wrap that streams back from the neck */
  const scarf = group(torso, 0, 0.14, 0.40);
  scarf.name = "scarf";
  add(new THREE.TorusGeometry(0.24, 0.05, 6, 16).rotateX(Math.PI / 2), scarfMat, scarf, 0, 0, 0).userData.noOutline = true;
  for (const s of [-1, 1]) {
    const strip = group(scarf, s * 0.12, -0.02, 0);
    add(box(0.13, 0.025, 0.62), scarfMat, strip, 0, 0, -0.30).userData.noOutline = true;
    add(box(0.13, 0.027, 0.08), gold, strip, 0, 0, -0.60).userData.noOutline = true;
  }

  /* head */
  const head = group(torso, 0, 0.37, 0.70);
  head.name = "head";
  add(sphere(0.33, 12, 9).scale(1, 0.85, 1), fur, head, 0, 0, 0.03);
  add(cone(0.21, 0.42, 5).rotateX(Math.PI / 2), fur, head, 0, -0.09, 0.37);
  add(sphere(0.18, 9, 7).scale(0.95, 0.55, 1.2), pale, head, 0, -0.12, 0.37);
  add(ball(0.065, 0).scale(1, 0.75, 0.7), dark, head, 0, -0.07, 0.56);
  for (const s of [-1, 1]) {
    add(cone(0.14, 0.43, 4), fur, head, s * 0.21, 0.28, -0.01, [0.12, 0, -s * 0.28]);
    add(cone(0.075, 0.27, 3), accent, head, s * 0.21, 0.29, 0.05, [0.12, 0, -s * 0.28]);
    add(sphere(0.065, 8, 6).scale(0.65, 1, 1), dark, head, s * 0.15, 0.045, 0.27, [0, s * 0.30, 0]);
    add(ball(0.041, 0), eye, head, s * 0.15, 0.055, 0.305).userData.noOutline = true;
    add(cone(0.13, 0.29, 4).rotateX(-Math.PI / 2), pale, head, s * 0.22, -0.10, 0.19, [0, s * 0.5, 0]);
    add(new THREE.OctahedronGeometry(0.035), gemMat, head, s * 0.2, 0.05, 0.2).userData.noOutline = true;
  }
  add(cone(0.07, 0.22, 4).rotateX(-Math.PI / 2), accent, head, 0, 0.13, 0.28, [-0.1, 0, 0]);
  for (let i = 0; i < 4; i++) add(cone(0.11 - i * 0.012, 0.29, 4), accent, torso, 0, 0.25 - i * 0.045, 0.40 - i * 0.13, [-0.65, 0, 0]);

  /* legs */
  const legs: THREE.Group[] = [];
  for (const [x, z] of [[0.32, 0.40], [-0.32, 0.40], [0.32, -0.43], [-0.32, -0.43]]) {
    const leg = group(body, x, 0.87, z); leg.name = `leg-${legs.length}`; legs.push(leg);
    add(cyl(0.115, 0.085, 0.48, 6), fur, leg, 0, -0.20, 0);
    add(cyl(0.075, 0.063, 0.35, 6), dark, leg, 0, -0.57, 0.035, [0.08, 0, 0]);
    add(sphere(0.14, 8, 6).scale(0.85, 0.55, 1.25), dark, leg, 0, -0.74, 0.09);
    add(box(0.13, 0.06, 0.12), accent, leg, 0, -0.66, 0.10);
  }

  /* tails: a plume of three per side, glowing at the tips */
  const tails: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const tail = group(torso, s * 0.13, 0.02, -0.67); tail.name = `tail-${tails.length}`; tails.push(tail);
    add(sphere(0.28, 10, 8).scale(0.75, 0.75, 1.7), fur, tail, s * 0.08, 0.04, -0.32, [0.15, s * 0.15, 0]);
    add(sphere(0.21, 9, 7).scale(0.8, 0.65, 1.6), pale, tail, s * 0.16, 0.08, -0.66, [0.15, s * 0.30, 0]);
    add(cone(0.13, 0.33, 5).rotateX(-Math.PI / 2), accent, tail, s * 0.23, 0.13, -0.92, [0.25, s * 0.32, 0]);
    add(sphere(0.07, 8, 6), crystalMat, tail, s * 0.25, 0.14, -1.12).userData.noOutline = true;
  }

  /* wings: a membrane with feathered trailing edge, bright joints and veins */
  const wings: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const wing = group(torso, s * 0.32, 0.21, -0.15); wing.name = `wing-${wings.length}`; wings.push(wing);
    wing.scale.x = 0.72; wing.rotation.y = s * 1.05; wing.rotation.z = s * 0.12;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.25); shape.quadraticCurveTo(0.65, 0.75, 1.43, 0.22);
    shape.lineTo(1.20, -0.17); shape.lineTo(1.08, 0.02); shape.lineTo(0.93, -0.39); shape.lineTo(0.78, -0.14);
    shape.lineTo(0.60, -0.52); shape.lineTo(0.43, -0.25); shape.lineTo(0.18, -0.35); shape.closePath();
    const geometry = new THREE.ShapeGeometry(shape); geometry.rotateX(Math.PI / 2); geometry.scale(s, 1, 1);
    add(geometry, wingMat, wing, 0, 0, 0).userData.noOutline = true;
    add(cyl(0.035, 0.065, 1.23, 5).rotateZ(Math.PI / 2), pale, wing, s * 0.59, 0.025, 0.25, [0, 0, -s * 0.05]);
    add(new THREE.SphereGeometry(0.075, 8, 6), gemMat, wing, 0, 0.03, 0.25).userData.noOutline = true;
    for (let i = 0; i < 3; i++) add(cone(0.065, 0.30, 4).rotateX(-Math.PI / 2), i === 2 ? gold : pale, wing, s * (0.66 + i * 0.22), 0.025, -0.20 - i * 0.025, [0, s * 0.22, 0]);
  }

  bake(body, toon({ vertexColors: true }));
  addOutlines(body);

  /* ground aura: a soft ring that breathes under Zephyr while it walks */
  const auraMat = new THREE.MeshBasicMaterial({ color: 0x72dce4, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending });
  const aura = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.05, 48).rotateX(-Math.PI / 2), auraMat);
  aura.position.y = -0.7; aura.userData.noOutline = true; aura.userData.ownMaterial = true; aura.renderOrder = 2;
  root.add(aura);

  root.scale.setScalar(1.22);
  const materials = new Set<THREE.MeshToonMaterial>();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshToonMaterial)) return;
    if (!materials.has(o.material)) { o.userData.ownMaterial = true; materials.add(o.material); }
  });
  const blend: Blend = { fly: 0, move: 0, boost: 0, dive: 0, flare: 0, rear: 0, veil: 0 };
  const ease = (current: number, target: number, rate: number) => current + (target - current) * rate;

  return {
    root, height: 2.25, radius: 0.85, materials: [...materials],
    pose: (p, t, phase, dt) => {
      const rate = Math.min(1, dt * 7);
      const special = p.special;
      blend.fly = ease(blend.fly, p.flying ? 1 : 0, rate);
      blend.move = ease(blend.move, p.moving && !p.flying ? 1 : 0, rate);
      blend.boost = ease(blend.boost, p.boost ? 1 : 0, rate);
      blend.dive = ease(blend.dive, special === "talon" ? Math.sin(Math.PI * Math.min(1, p.specialT * 1.2)) : 0, rate);
      blend.flare = ease(blend.flare, special === "gust" || special === "gale" ? Math.sin(Math.PI * p.specialT) : 0, rate);
      blend.rear = ease(blend.rear, special === "gust" ? Math.sin(Math.PI * p.specialT) : 0, rate);
      blend.veil = ease(blend.veil, special === "veil" ? Math.sin(Math.PI * p.specialT) : 0, rate);
      const { fly, move, boost, dive, flare, rear, veil } = blend;
      const lunge = special === "gale" ? Math.sin(Math.PI * p.specialT) : 0;

      // legs: a diagonal trot on the ground, tucked back in flight
      legs.forEach((leg, i) => {
        const side = i === 0 || i === 3 ? 0 : Math.PI;
        const trot = Math.sin(phase + side) * 0.7 * move * (1 - fly);
        const tuck = i < 2 ? -1.05 : 0.85;
        leg.rotation.x = trot + tuck * fly + Math.sin(t * 1.5 + i) * 0.025 * (1 - move) * (1 - fly) + lunge * -0.5 * (i < 2 ? 1 : 0.3);
      });

      // torso: breathing, a bob while trotting, a forward lean in flight, dive pitch for Talon
      const bob = Math.abs(Math.cos(phase)) * 0.07 * move * (1 - fly);
      torso.position.y = 1.04 + bob + Math.sin(t * 2.4) * 0.025 * (1 - move * 0.5) - rear * 0.05;
      torso.rotation.x = -0.34 * fly + 0.05 * move + 0.9 * dive - 0.38 * rear - 0.1 * lunge;
      torso.rotation.y = Math.sin(t * 0.9) * 0.02 * (1 - fly);

      // head: looks around while idle, levels out in flight, raised for the Veil
      head.rotation.y = (move ? Math.sin(t * 2) * 0.08 : Math.sin(t * 0.8) * 0.23) * (1 - fly * 0.5);
      head.rotation.x = -0.08 * fly - 0.32 * veil;

      // tails: lag behind movement, trail straight back in flight
      tails.forEach((tail, i) => {
        const s = i ? 1 : -1;
        const swing = (0.2 + Math.sin(t * (move || fly ? 5 : 2) + i) * (0.13 + boost * 0.12)) * (1 + fly * 0.3);
        tail.rotation.y = s * swing;
        tail.rotation.x = -0.12 * fly + Math.sin(t * 3 + i) * 0.05 * (1 - move * 0.6);
      });

      // scarf streams back and flutters harder in flight
      scarf.rotation.x = -0.25 - 0.35 * fly - 0.25 * boost + Math.sin(t * (fly ? 9 : 3.2)) * (0.05 + 0.1 * fly);
      scarf.rotation.y = Math.sin(t * 1.7) * 0.05;

      // crystal mane pulses; it flares brighter when boosting or casting
      crystals.forEach((c, i) => {
        const pulse = 1 + Math.sin(t * 3 + i * 0.7) * 0.07 + boost * 0.2 + veil * 0.45 + flare * 0.15;
        c.scale.set(1, pulse, 1);
      });

      // wings: a flap cycle in flight (faster and wider when boosting), a folded idle
      const flapRate = 9 + boost * 6;
      const flap = Math.sin(t * flapRate);
      wings.forEach((wing, i) => {
        const s = i ? -1 : 1;
        const span = 0.72 + 0.28 * fly + 0.3 * flare + 0.22 * rear;
        wing.scale.x = ease(wing.scale.x, span, rate);
        const fold = 1.05 - 0.9 * fly + 0.15 * flare;
        wing.rotation.y = ease(wing.rotation.y, s * fold, rate);
        const idle = 0.12 + Math.sin(t * 1.6 + i) * 0.02;
        const beat = (0.22 + flap * 0.62 + boost * 0.12) * fly + 0.9 * flare * (1 - fly * 0.5) + 0.5 * rear;
        wing.rotation.z = ease(wing.rotation.z, s * (idle + beat), rate);
        wing.position.y = 0.21 + flap * 0.02 * fly;
      });

      // the aura pulses on the ground and fades in the air
      aura.visible = !p.flying;
      const pulse = 1 + Math.sin(t * 2.6) * 0.06 + veil * 0.3;
      aura.scale.set(pulse, 1, pulse);
      auraMat.opacity = (p.mounted ? 0.2 : 0.34) + veil * 0.3;
    },
  };
}
