import * as THREE from "three";
import { optionOf, paintColor, type Custom, type VehicleSpec } from "../../game/vehicles";
import { box, disposeTree, glowPlane, headlightColor, limb, makeFlame, makeWheel, mergeStatic, mesh, paintMaterial, std, type AnimState, type VehicleModel } from "./common";

interface BikeShape {
  fairing: "full" | "half" | "none" | "touring" | "cruiser" | "adv";
  torso: number; // forward lean of rider
  barY: number;
  barZ: number;
  pegY: number;
  pegZ: number;
  seatY: number;
  rake: number;
  r: number;
  wb: number;
}

const BIKE_SHAPES: Record<string, BikeShape> = {
  light: { fairing: "none", torso: 0.45, barY: 1.02, barZ: 0.38, pegY: 0.42, pegZ: -0.08, seatY: 0.78, rake: 0.4, r: 0.31, wb: 1.34 },
  naked: { fairing: "none", torso: 0.42, barY: 1.06, barZ: 0.4, pegY: 0.42, pegZ: -0.12, seatY: 0.82, rake: 0.42, r: 0.33, wb: 1.42 },
  cruiser: { fairing: "cruiser", torso: -0.08, barY: 1.12, barZ: 0.18, pegY: 0.33, pegZ: 0.45, seatY: 0.68, rake: 0.58, r: 0.33, wb: 1.66 },
  adventure: { fairing: "adv", torso: 0.22, barY: 1.2, barZ: 0.34, pegY: 0.46, pegZ: -0.02, seatY: 0.92, rake: 0.42, r: 0.37, wb: 1.52 },
  sport: { fairing: "full", torso: 0.9, barY: 0.93, barZ: 0.45, pegY: 0.48, pegZ: -0.24, seatY: 0.84, rake: 0.4, r: 0.33, wb: 1.4 },
  touring: { fairing: "touring", torso: 0.2, barY: 1.12, barZ: 0.3, pegY: 0.38, pegZ: 0.08, seatY: 0.8, rake: 0.45, r: 0.33, wb: 1.58 },
  superbike: { fairing: "full", torso: 0.98, barY: 0.92, barZ: 0.46, pegY: 0.5, pegZ: -0.27, seatY: 0.86, rake: 0.39, r: 0.33, wb: 1.42 },
  racing: { fairing: "full", torso: 1.05, barY: 0.9, barZ: 0.46, pegY: 0.51, pegZ: -0.28, seatY: 0.86, rake: 0.38, r: 0.33, wb: 1.42 },
  trackbike: { fairing: "full", torso: 1.08, barY: 0.9, barZ: 0.46, pegY: 0.53, pegZ: -0.3, seatY: 0.88, rake: 0.37, r: 0.33, wb: 1.4 },
  hyperbike: { fairing: "full", torso: 0.92, barY: 0.94, barZ: 0.46, pegY: 0.47, pegZ: -0.22, seatY: 0.83, rake: 0.42, r: 0.34, wb: 1.5 },
};

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** two-bone inverse kinematics for rider arms & legs */
function joint(a: THREE.Vector3, b: THREE.Vector3, l1: number, l2: number, bend: THREE.Vector3) {
  const ab = b.clone().sub(a);
  const d = Math.min(ab.length(), l1 + l2 - 0.001);
  const dir = ab.normalize();
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const perp = bend.clone().addScaledVector(dir, -bend.dot(dir)).normalize();
  return a.clone().addScaledVector(dir, x).addScaledVector(perp, h);
}

function panel(points: [number, number][], width: number, mat: THREE.Material, parent: THREE.Object3D, taper = 0) {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.025, bevelSegments: 2 });
  g.translate(0, 0, -width / 2);
  g.rotateY(-Math.PI / 2);
  if (taper) {
    const p = g.attributes.position;
    const zs = points.map((q) => q[0]);
    const zMax = Math.max(...zs);
    const zMin = Math.min(...zs);
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - taper * Math.pow((p.getZ(i) - zMin) / (zMax - zMin), 2)));
    g.computeVertexNormals();
  }
  return mesh(g, mat, parent);
}

export function buildBike(spec: VehicleSpec, custom: Custom = {}, withRider = true): VehicleModel {
  const B = BIKE_SHAPES[spec.id] ?? BIKE_SHAPES.naked;
  const style = custom.fairing ?? "stock";
  let fairing = B.fairing;
  if (style === "stripped") fairing = "none";
  if (style === "race") fairing = "full";
  const fz = B.wb / 2 + 0.02;
  const rz = -B.wb / 2;
  const r = B.r;

  const root = new THREE.Group();
  const leanG = new THREE.Group();
  root.add(leanG);
  const wheelieG = new THREE.Group();
  wheelieG.position.set(0, 0, rz);
  leanG.add(wheelieG);
  const bike = new THREE.Group();
  bike.position.set(0, 0, -rz);
  wheelieG.add(bike);
  const sprung = new THREE.Group();
  bike.add(sprung);

  const color = paintColor(spec, custom);
  const paint = paintMaterial(color, custom.finish ?? "gloss");
  const dark = std("#17191d", 0.5, 0.5);
  const metal = std("#aab0b8", 0.28, 0.95);
  const engineMat = std("#4b4f57", 0.42, 0.85);
  const glass = new THREE.MeshPhysicalMaterial({ color: "#20384a", roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const lampColor = headlightColor(custom);
  const headMat = std("#ffffff", 0.2, 0.3, { emissive: new THREE.Color(lampColor), emissiveIntensity: 1.6 });
  const tailMat = std("#5a0508", 0.3, 0.2, { emissive: new THREE.Color("#ff1020"), emissiveIntensity: 0.7 });
  const gold = std("#b8912f", 0.3, 0.9);

  // ---- rear wheel & swingarm ----
  const rear = makeWheel(r, spec.id === "cruiser" ? 0.24 : 0.19, custom.wheels ?? "five", true);
  rear.pivot.position.set(0, r, rz);
  bike.add(rear.pivot);
  for (const s of [-1, 1]) limb(v3(s * 0.13, r, rz), v3(s * 0.12, 0.45, -0.18), 0.03, metal, sprung, false);
  limb(v3(0, r + 0.02, rz + 0.18), v3(0, B.seatY - 0.1, -0.28), 0.035, gold, sprung, false); // shock

  // ---- engine & frame ----
  mesh(box(0.28, 0.24, 0.4), engineMat, sprung, 0, 0.43, 0.04);
  const cyl = (x: number, y: number, z: number, rad: number, len: number, rot: number) => {
    const m = mesh(new THREE.CylinderGeometry(rad, rad, len, 14), engineMat, sprung, x, y, z);
    m.rotation.x = rot;
    for (let i = -2; i <= 2; i++) mesh(new THREE.CylinderGeometry(rad * 1.18, rad * 1.18, 0.012, 14), dark, m, 0, i * len * 0.16, 0, false);
  };
  if (spec.id === "cruiser") {
    cyl(0, 0.62, 0.2, 0.09, 0.28, 0.45);
    cyl(0, 0.62, -0.08, 0.09, 0.28, -0.45);
  } else cyl(0, 0.59, 0.14, 0.12, 0.2, 0.35);
  for (const s of [-1, 1]) {
    const c = mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 18), metal, sprung, s * 0.16, 0.42, 0.02);
    c.rotation.z = Math.PI / 2;
    limb(v3(s * 0.1, 0.92, 0.36), v3(s * 0.13, 0.5, -0.18), 0.032, dark, sprung, false);
    limb(v3(s * 0.08, 0.9, 0.38), v3(s * 0.1, 0.35, 0.22), 0.028, dark, sprung, false);
    limb(v3(s * 0.08, B.seatY - 0.06, -0.1), v3(s * 0.08, B.seatY, rz + 0.1), 0.022, dark, sprung, false);
    mesh(box(0.1, 0.025, 0.06), metal, sprung, s * 0.2, B.pegY - 0.05, B.pegZ);
  }

  // ---- tank, seat, tail ----
  const tank = mesh(new THREE.SphereGeometry(1, 24, 16), paint, sprung, 0, B.seatY + 0.09, 0.14);
  tank.scale.set(spec.id === "touring" || spec.id === "adventure" ? 0.22 : 0.18, 0.15, 0.32);
  mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12), metal, sprung, 0, B.seatY + 0.24, 0.18);
  const seat = std("#101012", 0.85, 0);
  mesh(box(0.23, 0.07, 0.48), seat, sprung, 0, B.seatY, -0.25);
  if (spec.id === "cruiser") panel([[rz - 0.3, 0.55], [rz - 0.22, 0.68], [rz, 0.76], [rz + 0.25, 0.68], [rz + 0.2, 0.62], [rz, 0.68]], 0.22, paint, sprung);
  else panel([[-0.45, B.seatY - 0.08], [-0.4, B.seatY + 0.03], [rz - 0.18, B.seatY + 0.14], [rz - 0.12, B.seatY + 0.02], [-0.45, B.seatY - 0.12]], 0.16, paint, sprung);
  mesh(box(0.14, 0.05, 0.04), tailMat, sprung, 0, spec.id === "cruiser" ? 0.68 : B.seatY + 0.07, rz - (spec.id === "cruiser" ? 0.33 : 0.23));
  mesh(box(0.14, 0.09, 0.015), std("#eeeeee", 0.6, 0), sprung, 0, B.seatY - 0.22, rz - 0.24, false);

  // ---- fairings ----
  const decal = custom.decal ?? "none";
  const decalColor = decal === "champion" ? "#d4af37" : new THREE.Color(color).getHSL({ h: 0, s: 0, l: 0 }).l > 0.6 ? "#111" : "#f5f5f5";
  const decalMat = std(decalColor, 0.35, decal === "champion" ? 0.8 : 0.1);
  if (fairing === "full" || fairing === "touring") {
    panel([[-0.16, 0.34], [0.34, 0.27], [0.5, 0.55], [fz - 0.02, 0.86], [fz - 0.08, 0.98], [0.44, 1.07], [0.3, 0.98], [0.24, 0.72], [-0.1, 0.56]], fairing === "touring" ? 0.42 : 0.33, paint, sprung, 0.45);
    panel([[0.44, 1.05], [fz - 0.1, 0.98], [0.5, fairing === "touring" ? 1.46 : style === "screen" ? 1.36 : 1.22], [0.42, fairing === "touring" ? 1.42 : style === "screen" ? 1.3 : 1.18]], 0.2, glass, sprung, 0.3);
    mesh(box(0.2, 0.07, 0.06), headMat, sprung, 0, 0.88, fz + 0.01);
    if (fairing === "touring") {
      for (const s of [-1, 1]) {
        mesh(box(0.2, 0.3, 0.52), paint, sprung, s * 0.33, 0.66, rz + 0.02);
        mesh(box(0.02, 0.05, 0.2), tailMat, sprung, s * 0.33, 0.72, rz - 0.25);
      }
      mesh(box(0.42, 0.26, 0.34), paint, sprung, 0, B.seatY + 0.26, rz - 0.04);
    }
  } else if (fairing === "adv") {
    panel([[0.28, 0.9], [fz - 0.05, 0.98], [fz + 0.18, 0.92], [fz - 0.1, 1.1], [0.42, 1.16]], 0.26, paint, sprung, 0.4);
    panel([[0.45, 1.14], [fz - 0.14, 1.09], [0.42, 1.45], [0.37, 1.43]], 0.24, glass, sprung, 0.2);
    mesh(box(0.18, 0.09, 0.05), headMat, sprung, 0, 1.0, fz + 0.04);
    for (const s of [-1, 1]) mesh(box(0.18, 0.28, 0.4), std("#8d939c", 0.4, 0.8), sprung, s * 0.3, 0.72, rz + 0.02);
    for (const s of [-1, 1]) panel([[0.02, 0.7], [0.45, 0.62], [0.5, 0.95], [0.05, 0.92]], 0.05, paint, sprung).position.x = s * 0.17;
  } else {
    // naked / cruiser headlight pod
    const pod = mesh(new THREE.SphereGeometry(0.11, 16, 12), spec.id === "cruiser" ? metal : paint, sprung, 0, 0.93, fz - 0.14);
    pod.scale.set(1, 1, 0.9);
    mesh(new THREE.CircleGeometry(0.08, 18), headMat, sprung, 0, 0.93, fz - 0.035);
    if (style === "screen") panel([[fz - 0.2, 1.0], [fz - 0.15, 1.02], [0.38, 1.34], [0.33, 1.32]], 0.24, glass, sprung);
    if (spec.id !== "cruiser") for (const s of [-1, 1]) panel([[0.1, 0.66], [0.5, 0.62], [0.42, 0.9], [0.14, 0.85]], 0.05, paint, sprung).position.x = s * 0.15;
  }
  if (decal !== "none") {
    const w = fairing === "full" ? 0.205 : 0.19;
    for (const s of [-1, 1]) {
      if (decal === "stripes" || decal === "side" || decal === "champion") {
        mesh(box(0.008, 0.045, 0.45), decalMat, sprung, s * w, B.seatY + 0.07, 0.12, false).rotation.x = -0.15;
        if (decal !== "side") mesh(box(0.008, 0.02, 0.45), decalMat, sprung, s * w, B.seatY + 0.02, 0.1, false).rotation.x = -0.15;
      }
      if (decal === "number") mesh(box(0.008, 0.16, 0.16), decalMat, sprung, s * w, 0.68, 0.3, false);
    }
    if (decal === "center" || decal === "champion") mesh(box(0.07, 0.008, 0.5), decalMat, sprung, 0, B.seatY + 0.242, 0.14, false);
  }

  // ---- exhaust ----
  const ex = custom.exhaust ?? "stock";
  const flames: THREE.Group[] = [];
  const sides = ex === "quad" || (spec.id === "cruiser" && ex !== "stock") ? [-1, 1] : [-1];
  const muffMat = ex === "quad" ? std("#8b7fb0", 0.22, 1) : ex === "dual" ? dark : metal;
  for (const s of sides) {
    const endY = spec.id === "cruiser" ? 0.36 : ex === "quad" ? B.seatY - 0.14 : 0.5;
    limb(v3(s * 0.08, 0.34, 0.25), v3(s * 0.16, 0.3, -0.2), 0.035, engineMat, sprung, false);
    limb(v3(s * 0.16, 0.3, -0.2), v3(s * 0.19, endY, rz + 0.22), 0.035, engineMat, sprung, false);
    const rad = ex === "stock" ? 0.06 : 0.078;
    limb(v3(s * 0.19, endY - 0.02, rz + 0.36), v3(s * 0.2, endY + 0.07, rz - 0.04), rad, muffMat, sprung, false);
    flames.push(makeFlame(sprung, v3(s * 0.2, endY + 0.08, rz - 0.1), 0.85));
  }

  // ---- steering assembly ----
  const fork = new THREE.Group();
  const clampZ = fz - Math.tan(B.rake) * (0.95 - r);
  fork.position.set(0, 0.95, clampZ);
  sprung.add(fork);
  const front = makeWheel(r, 0.14, custom.wheels ?? "five", true);
  front.pivot.position.set(0, r - 0.95, fz - clampZ);
  fork.add(front.pivot);
  for (const s of [-1, 1]) {
    limb(v3(s * 0.1, 0, 0), v3(s * 0.1, r - 0.95, fz - clampZ), 0.028, spec.id === "cruiser" ? metal : gold, fork, false);
  }
  const fender = new THREE.TorusGeometry(r + 0.03, 0.055, 6, 16, Math.PI * 0.62);
  fender.rotateZ(Math.PI * 0.2);
  fender.rotateY(Math.PI / 2);
  mesh(fender, paint, front.pivot);
  const barY = B.barY - 0.95;
  const barZ = B.barZ - clampZ;
  limb(v3(0, 0, 0), v3(0, barY, barZ), 0.03, dark, fork, false);
  limb(v3(-0.33, barY, barZ - 0.02), v3(0.33, barY, barZ - 0.02), 0.018, metal, fork, false);
  for (const s of [-1, 1]) {
    limb(v3(s * 0.25, barY, barZ - 0.02), v3(s * 0.36, barY, barZ - 0.03), 0.029, seat, fork, false);
    limb(v3(s * 0.24, barY, barZ), v3(s * 0.34, barY + 0.14, barZ + 0.04), 0.008, dark, fork, false);
    mesh(box(0.11, 0.06, 0.03), dark, fork, s * 0.36, barY + 0.16, barZ + 0.04);
  }
  const dash = mesh(box(0.18, 0.1, 0.03), new THREE.MeshBasicMaterial({ color: "#1e88b8" }), fork, 0, barY + 0.06, barZ + 0.09, false);
  dash.rotation.x = -0.6;

  // ---- rider ----
  const hip = v3(0, B.seatY + 0.13, spec.id === "cruiser" ? -0.3 : -0.25);
  const rider = new THREE.Group();
  rider.position.copy(hip);
  sprung.add(rider);
  const upper = new THREE.Group();
  rider.add(upper);
  const headG = new THREE.Group();
  if (withRider) {
    const suit = std(optionOf("suit", custom).color!, 0.55, 0.15);
    const suitDark = std("#0e0f12", 0.7, 0.1);
    const helmet = optionOf("helmet", custom);
    const helmetMat = std(helmet.color!, helmet.id === "chrome" ? 0.05 : 0.2, helmet.id === "chrome" ? 1 : 0.3);
    const local = (p: THREE.Vector3) => p.clone().sub(hip);
    const O = v3(0, 0, 0);
    const chest = v3(0, Math.cos(B.torso) * 0.46, Math.sin(B.torso) * 0.46);
    limb(O, chest.clone().multiplyScalar(0.55), 0.125, suit, rider);
    const torso = limb(chest.clone().multiplyScalar(0.45), chest, 0.145, suit, upper);
    torso.scale.x = 1.15;
    mesh(box(0.2, 0.16, 0.06), suitDark, upper, 0, chest.y * 0.75, chest.z * 0.75 - 0.13).rotation.x = B.torso;
    const head = chest.clone().add(v3(0, 0.19 + Math.max(0, 0.5 - B.torso) * 0.06, 0.07 + Math.max(0, B.torso - 0.7) * 0.05));
    headG.position.copy(head);
    upper.add(headG);
    const shell = mesh(new THREE.SphereGeometry(0.145, 22, 18), helmetMat, headG);
    shell.scale.set(0.96, 1, 1.08);
    const visor = mesh(new THREE.SphereGeometry(0.148, 22, 10, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.36, Math.PI * 0.24), std("#05070a", 0.05, 0.95), headG);
    visor.scale.set(0.97, 1, 1.09);
    mesh(box(0.035, 0.02, 0.2), suit, headG, 0, 0.142, -0.01, false);
    for (const s of [-1, 1]) {
      const shoulder = chest.clone().add(v3(s * 0.2, -0.04, 0));
      const hand = local(v3(s * 0.3, B.barY, B.barZ - 0.03));
      const elbow = joint(shoulder, hand, 0.31, 0.3, v3(s * 0.8, -0.6, -0.3));
      limb(shoulder, elbow, 0.062, suit, upper);
      limb(elbow, hand, 0.048, suit, upper);
      mesh(new THREE.SphereGeometry(0.052, 10, 8), suitDark, upper, hand.x, hand.y, hand.z);
      const hipS = v3(s * 0.11, 0, 0);
      const foot = local(v3(s * 0.21, B.pegY, B.pegZ));
      const knee = joint(hipS, foot, 0.43, 0.43, v3(s * 0.25, 0.5, 1));
      limb(hipS, knee, 0.082, suit, rider);
      limb(knee, foot, 0.06, suit, rider);
      mesh(box(0.1, 0.09, 0.22), suitDark, rider, foot.x, foot.y, foot.z + 0.05);
    }
  }

  glowPlane("#000000", 1.1, B.wb + 1.1, 0.55, root, 0.03, true);
  const beam = glowPlane(lampColor, 3.4, 8, 0.2, root, 0.07);
  beam.position.z = fz + 4.5;

  mergeStatic(root);

  return {
    root,
    hood: v3(0, B.barY + 0.24, B.barZ - 0.3),
    cockpit: v3(0, B.barY + 0.48, B.barZ - 0.5),
    rearWheels: [v3(0, 0.05, rz)],
    update(a: AnimState) {
      rear.spinner.rotation.x = front.spinner.rotation.x = a.spin / r;
      fork.rotation.y = -a.steer * 0.2 * (1 - Math.min(0.75, Math.abs(a.lean)));
      leanG.rotation.z = a.lean;
      wheelieG.rotation.x = -a.wheelie;
      sprung.position.y = a.heave * 0.7;
      sprung.rotation.x = a.pitch * 0.8;
      // the front wheel stays on the road while the chassis dives and rebounds on the forks
      front.pivot.position.y = r - 0.95 - sprung.position.y + sprung.rotation.x * fz;
      // rider hangs off into the bend and tucks under acceleration
      rider.rotation.z = a.lean * 0.16;
      rider.position.x = hip.x - a.lean * 0.07;
      headG.rotation.z = -a.lean * 0.45;
      upper.rotation.x = a.nitro ? 0.1 : a.braking ? -0.1 : 0;
      tailMat.emissiveIntensity = a.braking ? 3.2 : 0.7;
      headMat.emissiveIntensity = a.lightsOn ? 2.6 : 1.2;
      beam.visible = a.lightsOn && a.view === "external";
      headG.visible = a.view === "external";
      flames.forEach((f, i) => {
        f.visible = a.nitro;
        f.scale.setScalar(0.85 + Math.sin(a.time * 60 + i * 2) * 0.2);
      });
    },
    dispose() {
      disposeTree(root);
    },
  };
}
