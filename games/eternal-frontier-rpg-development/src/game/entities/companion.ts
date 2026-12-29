import * as THREE from "three";
import { addOutlines, bake, ball, box, cone, cyl, mesh, sphere, toon } from "../render/geo";
import type { CreatureModel } from "./creature";

export type PetFlight = "ground" | "flying" | "landing";
export const PET_SPEEDS = { ground: { normal: 16, boost: 27 }, flight: { normal: 32, boost: 56 } } as const;
export const PET_FLIGHT = { rise: 16, descend: 20, takeoff: 3.2, maxAltitude: 700, dismountClearance: 2.5 } as const;

/** Zephyr: a rideable winged fox with a saddle, twin tails and an animated ground/flight rig. */
export function buildCompanion(): CreatureModel {
  const root = new THREE.Group(), body = new THREE.Group();
  root.name = "Zephyr"; body.name = "body";
  root.add(body);
  const fur = toon({ color: 0x386aa8 }), dark = toon({ color: 0x243859 }), pale = toon({ color: 0xe5f6f3 });
  const accent = toon({ color: 0x72dce4 }), gold = toon({ color: 0xf5be66 }), leather = toon({ color: 0x634374 });
  const eye = toon({ color: 0x8df8e6, emissive: 0x48e8ce, emissiveIntensity: 0.9 });
  const wingMat = toon({ color: 0x76dbe8, side: THREE.DoubleSide });
  const group = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g;
  };
  const add = (geo: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D, x: number, y: number, z: number, rotation?: [number, number, number]) => {
    const m = mesh(geo, material, [x, y, z], parent); if (rotation) m.rotation.set(...rotation); return m;
  };
  const torso = group(body, 0, 1.04, 0);
  add(sphere(0.47, 13, 9).scale(0.93, 0.82, 1.45), fur, torso, 0, 0, 0);
  add(sphere(0.40, 11, 8).scale(0.95, 1, 1), fur, torso, 0, 0.09, 0.46);
  add(sphere(0.27, 10, 8).scale(0.8, 0.65, 1.35), pale, torso, 0, -0.13, 0.48);
  add(sphere(0.31, 10, 8).scale(1, 0.55, 1.25), fur, torso, 0, -0.02, -0.48);
  add(sphere(0.26, 10, 8).scale(1.25, 0.26, 1.65), leather, torso, 0, 0.37, -0.12);
  add(box(0.48, 0.045, 0.13), gold, torso, 0, 0.45, -0.1);
  add(new THREE.OctahedronGeometry(0.10).scale(0.8, 1.15, 0.45), eye, torso, 0, 0.50, -0.10);
  for (const s of [-1, 1]) {
    add(box(0.09, 0.07, 0.62), gold, torso, s * 0.31, 0.33, -0.12, [0, 0, s * 0.16]);
    add(box(0.08, 0.29, 0.12), leather, torso, s * 0.42, 0.08, -0.15, [0, 0, s * 0.22]);
    add(box(0.11, 0.055, 0.18), gold, torso, s * 0.43, -0.07, -0.15);
  }
  const head = group(torso, 0, 0.37, 0.70);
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
  }
  add(cone(0.07, 0.22, 4).rotateX(-Math.PI / 2), accent, head, 0, 0.13, 0.28, [-0.1, 0, 0]);
  for (let i = 0; i < 4; i++) add(cone(0.11 - i * 0.012, 0.29, 4), accent, torso, 0, 0.25 - i * 0.045, 0.40 - i * 0.13, [-0.65, 0, 0]);
  const legs: THREE.Group[] = [];
  for (const [x, z] of [[0.32, 0.40], [-0.32, 0.40], [0.32, -0.43], [-0.32, -0.43]]) {
    const leg = group(body, x, 0.87, z); leg.name = `leg-${legs.length}`; legs.push(leg);
    add(cyl(0.115, 0.085, 0.48, 6), fur, leg, 0, -0.20, 0);
    add(cyl(0.075, 0.063, 0.35, 6), dark, leg, 0, -0.57, 0.035, [0.08, 0, 0]);
    add(sphere(0.14, 8, 6).scale(0.85, 0.55, 1.25), dark, leg, 0, -0.74, 0.09);
    add(box(0.13, 0.06, 0.12), accent, leg, 0, -0.66, 0.10);
  }
  const tails: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const tail = group(torso, s * 0.13, 0.02, -0.67); tail.name = `tail-${tails.length}`; tails.push(tail);
    add(sphere(0.28, 10, 8).scale(0.75, 0.75, 1.7), fur, tail, s * 0.08, 0.04, -0.32, [0.15, s * 0.15, 0]);
    add(sphere(0.21, 9, 7).scale(0.8, 0.65, 1.6), pale, tail, s * 0.16, 0.08, -0.66, [0.15, s * 0.30, 0]);
    add(cone(0.13, 0.33, 5).rotateX(-Math.PI / 2), accent, tail, s * 0.23, 0.13, -0.92, [0.25, s * 0.32, 0]);
  }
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
    for (let i = 0; i < 3; i++) add(cone(0.065, 0.30, 4).rotateX(-Math.PI / 2), i === 2 ? gold : pale, wing, s * (0.66 + i * 0.22), 0.025, -0.20 - i * 0.025, [0, s * 0.22, 0]);
  }
  bake(body, toon({ vertexColors: true }));
  addOutlines(body);
  root.scale.setScalar(1.22);
  const materials = new Set<THREE.MeshToonMaterial>();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshToonMaterial)) return;
    if (!materials.has(o.material)) { o.userData.ownMaterial = true; materials.add(o.material); }
  });
  return {
    root, height: 2.25, radius: 0.85, materials: [...materials],
    animate: (state, t, phase, attackT, dt) => {
      const flying = state === "attack", moving = state === "move" || flying, rate = Math.min(1, dt * 9);
      legs.forEach((leg, i) => { leg.rotation.x = flying ? (i < 2 ? -0.25 : 0.25) : moving ? Math.sin(phase + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.68 : Math.sin(t * 1.5 + i) * 0.025; });
      torso.position.y = 1.04 + (moving && !flying ? Math.abs(Math.cos(phase)) * 0.07 : Math.sin(t * 2.4) * 0.025);
      head.rotation.y = moving ? Math.sin(t * 2) * 0.08 : Math.sin(t * 0.8) * 0.23;
      head.rotation.x = flying ? -0.08 : 0;
      tails.forEach((tail, i) => { tail.rotation.y = (i ? 1 : -1) * (0.20 + Math.sin(t * (moving ? 5 : 2) + i) * 0.13); });
      wings.forEach((wing, i) => {
        const s = i ? -1 : 1, span = flying ? 1 : 0.72, fold = flying ? 0.12 : 1.05;
        wing.scale.x += (span - wing.scale.x) * rate;
        wing.rotation.y += (s * fold - wing.rotation.y) * rate;
        wing.rotation.z += (s * (flying ? 0.22 + Math.sin(t * (attackT > 0 ? 13 : 8)) * 0.62 : 0.12) - wing.rotation.z) * rate;
      });
    },
  };
}
