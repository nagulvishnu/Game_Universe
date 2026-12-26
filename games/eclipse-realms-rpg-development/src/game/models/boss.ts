import * as THREE from "three";
import type { BossDef } from "../data/bosses";
import { box, cone, cyl, glow, ico, joint, part, sphere, toon, torus } from "./kit";
import { animateHumanoid, makeHumanoid } from "./humanoid";
import { makeQuadruped, type Anim, type Rig } from "./creature";

export interface BossRig extends Rig {
  weak: THREE.Object3D;
}

const wrap = (group: THREE.Group, height: number, radius: number, weak: THREE.Object3D, animate: Rig["animate"]): BossRig => ({ group, height, radius, weak, animate });
const approach = (cur: number, target: number, k: number) => cur + (target - cur) * k;

/** Elderwood Titan / Ember Colossus: towering golem of bark or stone. */
function titan(def: BossDef, stone: boolean): BossRig {
  const [bark, leaf, gl] = def.colors;
  const m = toon(bark), l = toon(leaf, stone ? leaf : 0, stone ? 0.4 : 0), g = glow(gl);
  const group = new THREE.Group();
  const body = joint(group, [0, 2.2, 0]);
  part(body, cyl(0.85, 0.55, 1.9, 7), m, [0, 0.5, 0], [0, 0, 0], [1, 1, 0.75], 0.04);
  for (let i = 0; i < 8; i++) part(body, cyl(0.07, 0.13, 1.6, 5), m, [Math.cos(i) * 0.6, 0.4 + Math.sin(i * 3) * 0.3, Math.sin(i) * 0.4], [Math.sin(i) * 0.4, 0, Math.cos(i * 2) * 0.35]);
  const weak = part(body, ico(0.3, 1), g, [0, 0.75, 0.66]);
  part(body, torus(0.36, 0.07), m, [0, 0.75, 0.62]);
  const head = joint(body, [0, 1.7, 0.2]);
  part(head, ico(0.45, 0), m, [0, 0, 0], [0.2, 0.6, 0], [1, 1.1, 0.9], 0.06);
  for (const s of [-1, 1]) {
    part(head, sphere(0.09), g, [s * 0.17, 0.06, 0.38], [0, 0, 0], [1.4, 0.7, 0.6]);
    if (!stone) {
      part(head, cyl(0.05, 0.11, 1.4, 5), m, [s * 0.6, 0.65, -0.1], [0, 0, -s * 0.8]);
      part(head, cyl(0.03, 0.06, 0.8, 5), m, [s * 1, 1.3, -0.1], [0, 0, -s * 0.1]);
      part(head, cyl(0.025, 0.05, 0.7, 5), m, [s * 1.15, 0.85, 0.1], [0.5, 0, -s * 1.5]);
      for (let i = 0; i < 4; i++) part(head, ico(0.27 - i * 0.03, 0), l, [s * (0.7 + i * 0.18), 1.1 + ((i * 7) % 3) * 0.24, -0.15 + (i % 2) * 0.2], [i, i, 0]);
    } else part(head, cone(0.14, 0.6, 5), l, [s * 0.35, 0.4, 0], [0, 0, -s * 0.6]);
  }
  for (let i = 0; i < 9; i++) part(body, ico(0.3 + (i % 3) * 0.08, 0), l, [Math.cos(i * 0.7) * 0.9, 1.25 + Math.sin(i * 2.3) * 0.2, -0.35 - (i % 2) * 0.2], [i, i * 2, 0], stone ? 0.7 : 1);
  const arm = (s: number) => {
    const sh = joint(body, [s * 1.05, 1.15, 0]);
    part(sh, ico(0.45, 0), stone ? m : l, [0, 0.05, 0], [s, 1, 0], 1, 0.05);
    part(sh, cyl(0.22, 0.16, 1.3, 6), m, [s * 0.2, -0.65, 0], [0, 0, s * 0.25], 1, 0.06);
    const el = joint(sh, [s * 0.38, -1.25, 0]);
    part(el, cyl(0.2, 0.34, 1.2, 6), m, [s * 0.08, -0.55, 0.05], [0, 0, s * 0.1], 1, 0.06);
    part(el, ico(0.42, 0), m, [s * 0.14, -1.25, 0.08], [0, s, 1], 1, 0.06);
    for (let i = 0; i < 3; i++) part(el, cone(0.08, 0.55, 4), stone ? g : m, [s * 0.14 + (i - 1) * 0.22, -1.65, 0.2], [Math.PI - 0.25, 0, 0]);
    return { sh, el };
  };
  const al = arm(1), ar = arm(-1);
  const legs = [1, -1].map((s) => {
    const h = joint(body, [s * 0.5, -0.35, 0]);
    part(h, cyl(0.33, 0.24, 1.1, 6), m, [s * 0.06, -0.55, 0], [0, 0, s * 0.08], 1, 0.05);
    part(h, cyl(0.28, 0.5, 0.9, 6), m, [s * 0.1, -1.4, 0.05], [0, 0, 0], 1, 0.05);
    for (let i = 0; i < 4; i++) part(h, cone(0.13, 0.7, 4), m, [s * 0.1 + Math.cos(i * 1.57) * 0.45, -1.75, Math.sin(i * 1.57) * 0.45], [Math.sin(i * 1.57) * 1.35, 0, -Math.cos(i * 1.57) * 1.35]);
    return h;
  });
  return wrap(group, 4.6, 1.5, weak, (a, dt) => {
    const k = 1 - Math.exp(-dt * 8);
    const s = a.state === "move" ? Math.sin(a.t * 3.4) : 0;
    let lx = s * 0.35, rx = -s * 0.35, el = -0.25, pitch = 0, y = 2.2 + Math.abs(s) * 0.12 + Math.sin(a.t * 1.4) * 0.03, lz = 0.1;
    if (a.state === "windup") { lx = rx = -2.8; el = -0.5; pitch = -0.22; lz = 0.3; }
    if (a.state === "strike") { lx = rx = -0.65; el = -0.1; pitch = 0.55; y = 1.85; }
    if (a.state === "stagger") { pitch = 0.65; y = 1.65; lx = rx = 0.3; }
    if (a.state === "sleep") { pitch = 0.6; y = 1.4; }
    if (a.state === "death") { const p = Math.min(1, a.p * 1.4); pitch = 0.9 * p; y = 2.2 - 1.4 * p; lx = rx = 0.4 * p; }
    al.sh.rotation.x = approach(al.sh.rotation.x, lx, k);
    ar.sh.rotation.x = approach(ar.sh.rotation.x, rx, k);
    al.sh.rotation.z = approach(al.sh.rotation.z, lz, k);
    ar.sh.rotation.z = approach(ar.sh.rotation.z, -lz, k);
    al.el.rotation.x = approach(al.el.rotation.x, el, k);
    ar.el.rotation.x = approach(ar.el.rotation.x, el, k);
    body.rotation.x = approach(body.rotation.x, pitch, k);
    body.position.y = approach(body.position.y, y, k);
    legs[0].rotation.x = -s * 0.4;
    legs[1].rotation.x = s * 0.4;
    weak.scale.setScalar(a.state === "stagger" ? 1.5 + Math.sin(a.t * 14) * 0.2 : 1 + Math.sin(a.t * 3) * 0.08);
  });
}

/** Leviathan: an immense segmented serpent with fins and crown. */
function leviathan(def: BossDef): BossRig {
  const [main, fin, gl] = def.colors;
  const group = new THREE.Group();
  const segs: THREE.Group[] = [];
  for (let i = 0; i < 18; i++) {
    const s = joint(group);
    const r = 0.95 - i * 0.043;
    part(s, sphere(r, 12), toon(main), [0, 0, 0], [0, 0, 0], [1, 1, 1.25], 0.04);
    part(s, sphere(r * 0.8, 8), toon(fin), [0, -r * 0.3, r * 0.15], [0, 0, 0], [0.9, 0.85, 1]);
    part(s, cone(r * 0.45, r * 1.5, 4), toon(fin, gl, 0.2), [0, r * 1.15, -0.1], [-0.55, 0, 0], [0.25, 1, 1]);
    if (i % 3 === 1) for (const sd of [-1, 1]) part(s, cone(r * 0.5, r * 1.8, 3), toon(fin, gl, 0.15), [sd * r * 1.2, -0.1, 0], [-0.6, 0, -sd * 1.4], [1, 1, 0.15]);
    if (i % 2 === 0) for (const sd of [-1, 1]) part(s, ico(r * 0.1), glow(gl), [sd * r * 0.95, 0.1, 0]);
    segs.push(s);
  }
  const head = segs[0];
  part(head, cone(0.85, 1.7, 7), toon(main), [0, 0.1, 1.3], [Math.PI / 2, 0, 0], [1, 1, 0.6], 0.04);
  const jaw = joint(head, [0, -0.4, 0.4]);
  part(jaw, cone(0.62, 1.5, 6), toon(fin), [0, -0.1, 0.8], [Math.PI / 2, 0, 0], [1, 1, 0.35], 0.05);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) part(jaw, cone(0.07, 0.34, 4), toon(0xf2efe0), [s * (0.42 - i * 0.07), 0.12, 0.4 + i * 0.28]);
  for (const s of [-1, 1]) {
    part(head, sphere(0.17), glow(0xfff07a), [s * 0.55, 0.45, 0.9]);
    part(head, cone(0.2, 1.8, 5), toon(0xbfe8e0), [s * 0.55, 0.9, -0.3], [-0.95, 0, -s * 0.45], 1, 0.05);
    part(head, cone(0.6, 1.4, 3), toon(fin, gl, 0.25), [s * 0.95, 0, 0], [-1, 0, -s * 1.25], [1, 1, 0.1]);
  }
  const weak = part(head, ico(0.28, 1), glow(gl), [0, 0.8, 0.45]);
  return wrap(group, 4.6, 2, weak, (a) => {
    const rear = a.state === "windup" ? 4.1 : a.state === "strike" ? 1.6 : a.state === "stagger" ? 0.7 : 3.1;
    const die = a.state === "death" ? Math.min(1, a.p * 1.2) : 0;
    segs.forEach((s, i) => {
      const lift = Math.max(0, 1 - i / 7);
      const y = Math.sin(lift * 1.5708) * rear * (1 - die) + 0.6 + Math.sin(a.t * 2 - i * 0.55) * 0.15;
      const x = Math.sin(a.t * (a.state === "move" ? 4 : 1.5) - i * 0.55) * (i < 3 ? 0.25 : 1.1);
      const z = 1 - i * 0.78 + (a.state === "strike" && i < 6 ? (6 - i) * 0.45 : 0);
      s.position.set(x, y - die * 0.3, z);
    });
    for (let i = 1; i < segs.length; i++) segs[i].rotation.set(Math.atan2(segs[i - 1].position.y - segs[i].position.y, 0.8) * -0.8, Math.atan2(segs[i - 1].position.x - segs[i].position.x, segs[i - 1].position.z - segs[i].position.z), 0);
    head.rotation.x = a.state === "windup" ? -0.45 : a.state === "strike" ? 0.35 : die * 0.5;
    jaw.rotation.x = a.state === "windup" ? 0.75 : a.state === "strike" ? 0.55 : 0.15 + Math.sin(a.t * 1.5) * 0.08;
  });
}

/** Inferno Sovereign: a crowned fire drake that walks and flies. */
function dragon(def: BossDef): BossRig {
  const [main, ember, gl] = def.colors;
  const m = toon(main), e = toon(ember, ember, 0.45);
  const group = new THREE.Group();
  const body = joint(group, [0, 2.1, 0]);
  part(body, sphere(0.95, 14), m, [0, 0, 0.1], [0, 0, 0], [1, 0.95, 1.35], 0.04);
  part(body, sphere(0.7, 12), m, [0, -0.1, -0.9], [0, 0, 0], 1, 0.05);
  const weak = part(body, ico(0.36, 1), glow(gl), [0, -0.25, 1.2]);
  for (let i = 0; i < 7; i++) part(body, cone(0.16, 0.8 - i * 0.06, 5), e, [0, 0.98 - i * 0.04, 0.7 - i * 0.36], [-0.6, 0, 0], 1, 0.07);
  const neck = joint(body, [0, 0.35, 1.1]);
  for (let i = 0; i < 4; i++) part(neck, sphere(0.46 - i * 0.04), m, [0, i * 0.36, i * 0.27], [0, 0, 0], 1, 0.05);
  const head = joint(neck, [0, 1.55, 1.15]);
  part(head, sphere(0.45), m, [0, 0, 0], [0, 0, 0], [1, 0.85, 1], 0.05);
  part(head, box(0.45, 0.25, 0.8), m, [0, -0.05, 0.6], [0, 0, 0], 1, 0.07);
  const jaw = joint(head, [0, -0.2, 0.2]);
  part(jaw, box(0.38, 0.12, 0.8), e, [0, -0.07, 0.4], [0, 0, 0], 1, 0.07);
  for (const s of [-1, 1]) {
    part(head, sphere(0.09), glow(0xffee44), [s * 0.26, 0.14, 0.34]);
    part(head, cone(0.13, 1.2, 5), toon(0x241410), [s * 0.34, 0.45, -0.5], [-1.1, 0, -s * 0.35], 1, 0.06);
    for (let i = 0; i < 4; i++) part(head, cone(0.04, 0.17, 4), toon(0xfff0d0), [s * 0.17, -0.2, 0.45 + i * 0.16], [Math.PI, 0, 0]);
  }
  for (let i = 0; i < 6; i++) part(head, cone(0.07, 0.55 - Math.abs(i - 2.5) * 0.08, 4), glow(gl), [(i - 2.5) * 0.14, 0.6, -0.05], [-0.25, 0, -(i - 2.5) * 0.15]);
  const wing = (s: number) => {
    const w = joint(body, [s * 0.7, 0.6, 0.3]);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.lineTo(1.7, 0.8); shape.lineTo(4.2, 0.4); shape.lineTo(3.3, -0.35); shape.lineTo(3.1, -1.25); shape.lineTo(2.3, -0.75); shape.lineTo(1.8, -1.7); shape.lineTo(1.1, -0.95); shape.lineTo(0, -1.3); shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(Math.PI / 2);
    const mat = toon(ember, ember, 0.2).clone();
    mat.side = THREE.DoubleSide;
    part(w, geo, mat, [0, 0, 0], [0, 0, 0], [s, 1, 1]);
    part(w, cyl(0.06, 0.16, 2, 5), m, [s * 0.85, 0.02, 0.4], [0, s * -0.4, s * -Math.PI / 2]);
    part(w, cyl(0.03, 0.08, 2.6, 5), m, [s * 2.9, 0.02, 0.6], [0, s * 0.16, s * -Math.PI / 2]);
    return w;
  };
  const wl = wing(1), wr = wing(-1);
  const tail: THREE.Group[] = [];
  let prev: THREE.Object3D = body;
  for (let i = 0; i < 7; i++) {
    const s = joint(prev, [0, i ? -0.05 : -0.2, i ? -0.55 : -1.4]);
    part(s, sphere(0.42 - i * 0.045), m, [0, 0, -0.15], [0, 0, 0], [1, 1, 1.5], 0.06);
    part(s, cone(0.09, 0.35, 4), e, [0, 0.4 - i * 0.04, -0.15], [-0.6, 0, 0]);
    tail.push(s);
    prev = s;
  }
  part(prev, cone(0.35, 0.8, 4), glow(gl), [0, 0, -0.8], [-Math.PI / 2, 0, 0], [1, 1, 0.3]);
  const legs = [[-0.7, 0.8], [0.7, 0.8], [-0.7, -0.8], [0.7, -0.8]].map(([x, z]) => {
    const h = joint(body, [x, -0.4, z]);
    part(h, cyl(0.3, 0.19, 0.95, 6), m, [x * 0.1, -0.45, 0], [0, 0, x * 0.15], 1, 0.06);
    part(h, cyl(0.19, 0.16, 0.8, 6), m, [x * 0.2, -1.15, 0.1], [-0.15, 0, 0], 1, 0.06);
    for (let i = -1; i <= 1; i++) part(h, cone(0.08, 0.42, 4), toon(0x1c100c), [x * 0.2 + i * 0.16, -1.6, 0.34], [1.45, 0, 0]);
    return h;
  });
  return wrap(group, 4.4, 1.9, weak, (a, dt) => {
    const k = 1 - Math.exp(-dt * 9);
    const fly = a.state === "fly";
    const flap = fly ? Math.sin(a.t * 5) * 0.65 : a.state === "windup" ? 0.75 : a.state === "stagger" || a.state === "death" ? -0.45 : 0.25 + Math.sin(a.t * 1.6) * 0.1;
    wl.rotation.z = approach(wl.rotation.z, flap, k * 1.5);
    wr.rotation.z = -wl.rotation.z;
    wl.rotation.y = fly || a.state === "windup" ? 0 : 0.5;
    wr.rotation.y = -wl.rotation.y;
    legs.forEach((l, i) => (l.rotation.x = approach(l.rotation.x, a.state === "move" ? Math.sin(a.t * 6 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.45 : fly ? 0.8 : 0, k)));
    neck.rotation.x = approach(neck.rotation.x, a.state === "windup" ? -0.45 : a.state === "strike" ? 0.55 : a.state === "stagger" ? 1 : 0, k);
    jaw.rotation.x = approach(jaw.rotation.x, a.state === "windup" || a.state === "strike" ? 0.7 : 0.08, k);
    body.position.y = approach(body.position.y, a.state === "death" ? 0.9 : a.state === "stagger" ? 1.4 : 2.1 + Math.sin(a.t * 2) * 0.06, k);
    body.rotation.z = approach(body.rotation.z, a.state === "death" ? 0.7 : 0, k * 0.4);
    body.rotation.x = approach(body.rotation.x, fly ? -0.2 : 0, k);
    tail.forEach((s, i) => (s.rotation.y = Math.sin(a.t * 2 - i * 0.5) * 0.18));
  });
}

/** Humanoid bosses: executioner, seraph, monarch, admiral. */
function lord(def: BossDef): BossRig {
  const [main, trim, gl] = def.colors;
  const kind = def.model;
  const h = makeHumanoid({
    cloth: main, trim, armor: kind === "seraph" ? 0xfff6dc : main, eyes: gl, cape: kind === "seraph" ? undefined : trim,
    skin: kind === "executioner" ? 0x3a3450 : kind === "admiral" ? 0x8fd8c0 : kind === "monarch" ? 0xbfe0f5 : 0xfff0e0,
    hair: kind === "monarch" ? 0xeaf8ff : 0xfff1c0, hairStyle: kind === "executioner" ? "hood" : kind === "admiral" ? "bald" : "crown", bulk: kind === "monarch" ? 1.4 : 1.15,
  });
  const group = new THREE.Group();
  group.add(h.root);
  const w = new THREE.Group();
  w.rotation.x = 0.95;
  h.handR.add(w);
  const extras = new THREE.Group();
  group.add(extras);
  if (kind === "executioner") {
    part(w, cyl(0.03, 0.035, 2.2), toon(0x1a1426), [0, 0, 0.45], [Math.PI / 2, 0, 0], 1, 0.25);
    part(w, torus(0.62, 0.075, Math.PI * 0.75), glow(gl), [0.6, 0, 1.45], [Math.PI / 2, 0, 0.25], [1, 1, 0.4]);
    for (let i = 0; i < 6; i++) part(h.spine, cone(0.05, 0.4, 4), glow(gl), [Math.cos((i / 5) * 3.14) * 0.42, 0.55 + Math.sin((i / 5) * 3.14) * 0.3, -0.22], [0, 0, ((i / 5) - 0.5) * -2.6]);
  } else if (kind === "seraph") {
    for (let pair = 0; pair < 3; pair++) for (const s of [-1, 1]) {
      const wing = joint(h.spine, [s * 0.12, 0.45 - pair * 0.14, -0.2]);
      wing.userData.side = s;
      wing.userData.pair = pair;
      for (let f = 0; f < 6; f++) part(wing, cone(0.1 - f * 0.006, 1.25 - pair * 0.2 - f * 0.1, 4), toon(0xfffaf0, gl, 0.4), [s * (0.3 + f * 0.17), 0.12 - f * 0.1, -0.02 * f], [0, 0, s * (-1.9 - f * 0.18)], [1, 1, 0.2]);
      extras.userData[`${pair}${s}`] = wing;
    }
    part(h.head, torus(0.3, 0.025), glow(gl), [0, 0.52, -0.05], [1.25, 0, 0]);
    part(w, box(0.09, 0.025, 1.6), glow(gl), [0, 0, 0.9]);
    part(w, torus(0.17, 0.035), toon(trim, trim, 0.4), [0, 0, 0.12]);
  } else if (kind === "monarch") {
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) part(s > 0 ? h.armL : h.armR, cone(0.07, 0.5 - i * 0.08, 4), toon(0xd8f4ff, gl, 0.5), [s * (0.08 + i * 0.06), 0.18, -0.06 + i * 0.07], [0, 0, -s * (0.4 + i * 0.3)]);
    part(w, cyl(0.035, 0.045, 2), toon(trim), [0, 0, 0.35], [Math.PI / 2, 0, 0], 1, 0.2);
    part(w, ico(0.22), glow(gl), [0, 0, 1.45], [0, 0, 0], [1, 1, 2]);
    for (let i = 0; i < 5; i++) part(w, cone(0.06, 0.45, 4), toon(0xe0f8ff, gl, 0.5), [Math.cos(i * 1.26) * 0.2, Math.sin(i * 1.26) * 0.2, 1.4], [1.2, 0, i * 1.26]);
  } else {
    part(h.head, cyl(0.32, 0.32, 0.05, 3), toon(0x14201e), [0, 0.34, 0], [0, Math.PI, 0], [1.15, 1, 1], 0.08);
    part(h.head, cyl(0.13, 0.17, 0.2), toon(0x14201e), [0, 0.43, 0]);
    part(h.head, cone(0.13, 0.32, 6), toon(0xcfeee4), [0, 0.02, 0.12], [Math.PI - 0.2, 0, 0]);
    part(w, box(0.09, 0.025, 1.15), glow(gl), [0, 0, 0.65]);
    part(w, torus(0.13, 0.025, Math.PI), toon(0xc9a84a), [0, -0.02, 0.05], [0, Math.PI / 2, 0]);
    part(h.handL, ico(0.13, 1), glow(0xffe28a), [0, -0.1, 0.1]);
  }
  const weak = part(h.spine, ico(0.1, 1), glow(0xffffff), [0, 0.33, 0.2]);
  h.root.scale.setScalar(1.6);
  return wrap(group, 3.4, 0.9, weak, (a, dt) => {
    const states = { idle: "idle", move: "move", windup: "attack", strike: "attack", hit: "hit", death: "death", sleep: "idle", feed: "idle", fly: "cast", stagger: "hit" } as const;
    const p = a.state === "windup" ? a.p * 0.33 : a.state === "strike" ? 0.33 + a.p * 0.67 : a.state === "stagger" ? 0.5 : a.state === "death" ? Math.min(1, a.p * 1.5) : a.state === "fly" ? 0.2 : a.p;
    animateHumanoid(h, { state: states[a.state], t: a.t, speed: a.speed, p, swing: kind === "monarch" ? "overhead" : kind === "seraph" ? "slashL" : "slashR" }, dt);
    if (kind === "seraph") {
      h.root.position.y = a.state === "death" ? 0 : a.state === "stagger" ? 0.2 : 0.9 + Math.sin(a.t * 2) * 0.2;
      for (const key of Object.keys(extras.userData)) {
        const wing = extras.userData[key] as THREE.Group;
        const s = wing.userData.side as number, pr = wing.userData.pair as number;
        wing.rotation.z = s * ((1 - pr) * 0.45 + Math.sin(a.t * 3 - pr * 0.6) * 0.18 + (a.state === "windup" ? 0.35 : 0));
        wing.rotation.y = -s * 0.25;
      }
    } else if (kind === "executioner") h.root.position.y = a.state === "death" ? 0 : 0.25 + Math.sin(a.t * 2.4) * 0.1;
  });
}

/** The Eclipse Devourer: a colossal eye in a crown of horns, tendrils and orbiting seals. */
function devourer(def: BossDef): BossRig {
  const [dark, red, violet] = def.colors;
  const group = new THREE.Group();
  const body = joint(group, [0, 3.2, 0]);
  const flesh = toon(dark, violet, 0.12);
  part(body, ico(1.5, 1), flesh, [0, 0, -0.1], [0, 0, 0], [1.1, 1, 0.9], 0.05);
  const eye = joint(body, [0, 0.1, 1.15]);
  part(eye, sphere(0.72, 18), toon(0xf2e8ff, 0x552244, 0.4), [0, 0, 0], [0, 0, 0], [1.25, 1, 0.55]);
  const weak = part(eye, sphere(0.38, 14), glow(red), [0, 0, 0.3], [0, 0, 0], [1, 1, 0.6]);
  part(eye, sphere(0.2, 10), toon(0x050005), [0, 0, 0.53], [0, 0, 0], [0.35, 1.5, 0.3]);
  const lids = [1, -1].map((s) => part(eye, sphere(0.8, 14), flesh, [0, s * 0.75, -0.08], [0, 0, 0], [1.3, 0.4, 0.62]));
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI * 1.5 - Math.PI * 0.25;
    part(body, cone(0.22, 1.6 + (i % 2) * 0.7, 5), flesh, [Math.cos(a) * 1.7, Math.sin(a) * 1.7, 0], [0, 0, a - Math.PI / 2], 1, 0.05);
    part(body, ico(0.1), glow(i % 2 ? red : violet), [Math.cos(a) * 1.55, Math.sin(a) * 1.45, 0.65]);
  }
  const tendrils: THREE.Group[][] = [];
  for (let t = 0; t < 6; t++) {
    const chain: THREE.Group[] = [];
    let prev: THREE.Object3D = body;
    for (let i = 0; i < 6; i++) {
      const j: THREE.Group = joint(prev, i ? [0, -0.55, 0] : [Math.cos((t / 6) * 6.28) * 0.9, -0.9, Math.sin((t / 6) * 6.28) * 0.7]);
      part(j, cyl(0.2 - i * 0.03, 0.23 - i * 0.03, 0.62, 6), flesh, [0, -0.28, 0], [0, 0, 0], 1, 0.07);
      if (i % 2) part(j, ico(0.06), glow(violet), [0, -0.28, 0.2]);
      chain.push(j);
      prev = j;
    }
    tendrils.push(chain);
  }
  const seals = joint(body);
  const sealColors = [0x9dff6a, 0x6affee, 0xff7a2a, 0xb050ff, 0xffe28a, 0x88e0ff, 0xff3070];
  sealColors.forEach((c, i) => {
    const g = joint(seals, [Math.cos((i / 7) * 6.28) * 2.9, 0, Math.sin((i / 7) * 6.28) * 2.9]);
    part(g, ico(0.2), glow(c), [0, 0, 0], [0, 0, 0], [1, 1.7, 1]);
    part(g, torus(0.34, 0.025), toon(c, c, 0.5));
  });
  return wrap(group, 5.4, 2.1, weak, (a, dt) => {
    const k = 1 - Math.exp(-dt * 8);
    seals.rotation.y = a.t * (a.state === "windup" ? 3 : 0.6);
    seals.rotation.x = Math.sin(a.t * 0.5) * 0.25;
    tendrils.forEach((c, t) => c.forEach((j, i) => {
      const out = a.state === "windup" ? 0.42 : a.state === "strike" ? -0.15 : 0.12;
      j.rotation.z = approach(j.rotation.z, Math.cos((t / 6) * 6.28) * out + Math.sin(a.t * 2 + i * 0.7 + t) * 0.18, k);
      j.rotation.x = approach(j.rotation.x, -Math.sin((t / 6) * 6.28) * out + Math.cos(a.t * 1.6 + i * 0.6 + t) * 0.18, k);
    }));
    const lid = a.state === "stagger" ? 0.95 : a.state === "death" ? 0.75 - Math.min(0.75, a.p) : a.state === "windup" ? 0.85 : 0.72 + (Math.sin(a.t * 0.9) > 0.985 ? -0.6 : 0);
    lids[0].position.y = approach(lids[0].position.y, lid, k * 2);
    lids[1].position.y = -lids[0].position.y;
    body.position.y = approach(body.position.y, a.state === "death" ? 1.2 : a.state === "stagger" ? 2.1 : a.state === "fly" ? 6 : 3.2 + Math.sin(a.t * 1.3) * 0.25, k * 0.6);
    body.rotation.x = approach(body.rotation.x, a.state === "strike" ? 0.3 : a.state === "windup" ? -0.2 : 0, k);
    if (a.state === "death") body.scale.setScalar(Math.max(0.05, 1 - a.p * 0.85));
    else body.scale.setScalar(1);
  });
}

export function makeBoss(def: BossDef): BossRig {
  let rig: BossRig;
  switch (def.model) {
    case "titan": rig = titan(def, false); break;
    case "colossus": rig = titan(def, true); break;
    case "leviathan": rig = leviathan(def); break;
    case "dragon": rig = dragon(def); break;
    case "devourer": rig = devourer(def); break;
    case "wolf": {
      const q = makeQuadruped(def.colors, ["horns", "mane", "spikes", "tail", "glow"]);
      q.group.scale.setScalar(2);
      const outer = new THREE.Group();
      outer.add(q.group);
      const weak = part(outer, ico(0.22, 1), glow(def.colors[2]), [0, 2.55, 0.1]);
      rig = wrap(outer, 3, 1.4, weak, (a: Anim, dt) => q.animate(a.state === "fly" ? { ...a, state: "move", speed: 9 } : a, dt));
      break;
    }
    default: rig = lord(def);
  }
  rig.group.scale.setScalar(def.size);
  rig.height *= def.size;
  rig.radius *= def.size;
  return rig;
}
