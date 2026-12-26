import * as THREE from "three";
import { addOutlines, bake, ball, box, cone, cyl, mesh, sphere, toon } from "../render/geo";
import type { BodyPlan, Feature } from "../data/species";

export type CreatureState = "idle" | "move" | "attack" | "hurt" | "sleep" | "dead" | "feed";

export interface CreatureModel {
  root: THREE.Group;
  height: number;
  radius: number;
  materials: THREE.MeshToonMaterial[];
  animate(state: CreatureState, t: number, phase: number, attackT: number, dt: number): void;
}

export interface CreatureSpec { plan: BodyPlan; color: number; accent: number; eye?: number; features?: Feature[]; scale: number }

const V = (x: number, y: number, z: number): [number, number, number] => [x, y, z];

export function buildCreature(spec: CreatureSpec, outline = true): CreatureModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skin = toon({ color: spec.color });
  const acc = toon({ color: spec.accent });
  const eye = toon({ color: spec.eye ?? 0xffe14a, emissive: spec.eye ?? 0xffe14a, emissiveIntensity: 0.9 });
  const horn = toon({ color: 0xefe6cf });
  const dark = toon({ color: 0x241a22 });
  const has = (f: Feature) => spec.features?.includes(f) ?? false;
  const grp = (parent: THREE.Object3D, pos: [number, number, number]) => {
    const g = new THREE.Group();
    g.position.set(...pos);
    parent.add(g);
    return g;
  };
  const m = (geo: THREE.BufferGeometry, mat: THREE.Material, pos: [number, number, number], parent: THREE.Object3D, rot?: [number, number, number]) => {
    const o = mesh(geo, mat, pos, parent);
    if (rot) o.rotation.set(...rot);
    return o;
  };
  const eyes = (parent: THREE.Object3D, x: number, y: number, z: number, r: number) => {
    for (const s of [-1, 1]) m(ball(r, 1), eye, V(s * x, y, z), parent).userData.noOutline = true;
  };
  const wing = (parent: THREE.Object3D, side: number, span: number, y: number, z: number, mat: THREE.Material) => {
    const w = grp(parent, V(side * 0.35, y, z));
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.25);
    shape.quadraticCurveTo(span * 0.6, 0.75, span, 0.25);
    shape.lineTo(span * 0.78, -0.25);
    shape.lineTo(span * 0.62, -0.02);
    shape.lineTo(span * 0.42, -0.6);
    shape.lineTo(span * 0.25, -0.3);
    shape.lineTo(0, -0.4);
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(Math.PI / 2);
    g.scale(side, 1, 1);
    const membrane = (mat as THREE.MeshToonMaterial).clone();
    membrane.side = THREE.DoubleSide;
    const o = mesh(g, membrane, V(0, 0, 0), w);
    o.userData.noOutline = true;
    m(cyl(0.05, 0.08, span * 0.9, 5).rotateZ(Math.PI / 2), skin, V(side * span * 0.45, 0.03, 0.27), w);
    return w;
  };

  let height = 1.2, radius = 0.8;
  let animate: CreatureModel["animate"] = () => {};

  if (spec.plan === "quad" || spec.plan === "lizard") {
    const low = spec.plan === "lizard";
    const hipY = low ? 0.45 : 0.82;
    const torso = grp(body, V(0, hipY + 0.14, 0));
    m(sphere(0.46, 12, 9).scale(0.95, 0.9, 1.35), skin, V(0, 0, 0.08), torso);
    m(sphere(0.38, 10, 8).scale(0.95, 0.95, 1.1), skin, V(0, -0.02, -0.45), torso);
    m(sphere(0.34, 10, 8).scale(0.8, 0.55, 1.6), acc, V(0, -0.24, -0.05), torso);
    const head = grp(torso, V(0, low ? 0.08 : 0.34, 0.68));
    m(sphere(0.29, 12, 9).scale(1, 0.92, 1), skin, V(0, 0, 0.08), head);
    m(box(0.25, 0.17, low ? 0.55 : 0.34), skin, V(0, -0.07, low ? 0.45 : 0.37), head);
    m(ball(0.07, 0), dark, V(0, -0.02, low ? 0.73 : 0.55), head);
    const jaw = m(box(0.21, 0.07, low ? 0.5 : 0.3), acc, V(0, -0.2, low ? 0.4 : 0.31), head);
    jaw.userData.keep = true;
    eyes(head, 0.14, 0.08, 0.31, 0.05);
    for (const s of [-1, 1]) {
      if (!low) m(cone(0.1, 0.25, 4), skin, V(s * 0.19, 0.3, 0.02), head, V(0, 0, -s * 0.35));
      if (has("fangs")) m(cone(0.035, 0.18, 4), horn, V(s * 0.09, -0.19, low ? 0.6 : 0.45), head, V(Math.PI, 0, 0));
      if (has("tusks")) m(cone(0.06, 0.42, 5), horn, V(s * 0.18, -0.12, 0.45), head, V(0.7, 0, -s * 0.5));
      if (has("horns")) m(cone(0.08, 0.55, 5), horn, V(s * 0.2, 0.38, -0.02), head, V(-0.6, 0, -s * 0.45));
      if (has("antlers")) {
        const a = grp(head, V(s * 0.15, 0.24, 0));
        a.rotation.z = -s * 0.5;
        m(cyl(0.035, 0.05, 0.75, 5), horn, V(0, 0.37, 0), a);
        for (let i = 0; i < 3; i++) m(cyl(0.015, 0.03, 0.4, 4), horn, V(s * 0.12, 0.3 + i * 0.2, 0.05), a, V(0.2, 0, -s * 0.9));
      }
    }
    const legs: THREE.Group[] = [];
    for (const [x, z] of [[0.3, 0.45], [-0.3, 0.45], [0.3, -0.5], [-0.3, -0.5]]) {
      const l = grp(body, V(x * (low ? 1.3 : 1), hipY, z));
      m(cyl(0.13, 0.08, hipY * 0.62), skin, V(0, -hipY * 0.25, 0), l);
      m(cyl(0.08, 0.07, hipY * 0.5), skin, V(0, -hipY * 0.7, 0.03), l);
      m(box(0.18, 0.11, 0.27), acc, V(0, -hipY + 0.06, 0.07), l);
      legs.push(l);
    }
    const tail = grp(torso, V(0, 0.08, -0.72));
    m(cone(low ? 0.2 : 0.13, low ? 1.3 : 0.8, 6).rotateX(-Math.PI / 2), has("flame") ? eye : skin, V(0, 0, low ? -0.6 : -0.38), tail);
    if (has("mane")) for (let i = 0; i < 7; i++) m(cone(0.13, 0.48, 4), acc, V(Math.sin(i * 2) * 0.16, 0.36 - (i % 3) * 0.05, 0.55 - i * 0.14), torso, V(-0.9, 0, Math.sin(i * 2) * 0.5));
    if (has("spikes") || has("crystals")) for (let i = 0; i < 6; i++) m(has("crystals") ? new THREE.OctahedronGeometry(0.17).scale(0.7, 2, 0.7) : cone(0.09, 0.4, 4), has("crystals") ? eye : horn, V((i % 2 ? 1 : -1) * 0.1, 0.48, 0.4 - i * 0.18), torso, V(-0.35, 0, (i % 2 ? -1 : 1) * 0.25));
    const wings = has("wings") ? [wing(torso, 1, 1.7, 0.3, 0.1, acc), wing(torso, -1, 1.7, 0.3, 0.1, acc)] : [];
    height = hipY + 0.9;
    radius = 0.75;
    animate = (state, t, phase, atk) => {
      const move = state === "move" ? 1 : 0;
      legs.forEach((l, i) => (l.rotation.x = move * Math.sin(phase + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.75));
      torso.position.y = hipY + 0.14 + Math.abs(Math.cos(phase)) * 0.07 * move + Math.sin(t * 2) * 0.015;
      const wind = state === "attack" ? (atk < 0.5 ? atk * 2 : Math.max(0, 1 - (atk - 0.5) * 3)) : 0;
      const strike = state === "attack" && atk >= 0.5 ? Math.sin(Math.min(1, (atk - 0.5) * 3) * Math.PI) : 0;
      body.position.z = strike * 0.7 - (atk < 0.5 ? wind * 0.3 : 0);
      body.rotation.x = -(atk < 0.5 ? wind * 0.25 : 0) + strike * 0.12;
      jaw.rotation.x = state === "attack" ? 0.6 * wind : 0;
      head.rotation.x = state === "feed" ? 0.9 + Math.sin(t * 5) * 0.15 : state === "sleep" ? 0.7 : state === "hurt" ? -0.5 : wind * 0.3;
      head.rotation.y = state === "idle" ? Math.sin(t * 0.7) * 0.5 : 0;
      tail.rotation.y = Math.sin(t * (move ? 8 : 2)) * 0.35;
      body.position.y = state === "sleep" ? -hipY * 0.6 : 0;
      if (state === "sleep") legs.forEach((l, i) => (l.rotation.x = i < 2 ? -1.45 : 1.45));
      wings.forEach((w, i) => (w.rotation.z = (i ? -1 : 1) * (state === "attack" ? Math.sin(t * 14) * 0.6 : 0.5 + Math.sin(t * 2) * 0.1)));
    };
  } else if (spec.plan === "spider" || spec.plan === "scorpion" || spec.plan === "crab") {
    const core = grp(body, V(0, 0.55, 0));
    const crab = spec.plan === "crab";
    m(sphere(0.42, 12, 9).scale(crab ? 1.5 : 1, crab ? 0.55 : 0.75, 1), skin, V(0, 0, 0.1), core);
    if (spec.plan === "spider") {
      m(sphere(0.55, 12, 9).scale(1, 0.85, 1.15), skin, V(0, 0.18, -0.65), core);
      m(sphere(0.28, 8, 6).scale(0.8, 0.3, 1.4), acc, V(0, 0.64, -0.65), core);
    }
    const head = grp(core, V(0, 0, 0.5));
    m(sphere(0.22, 10, 8), skin, V(0, 0, 0), head);
    eyes(head, 0.1, 0.1, 0.17, 0.055);
    eyes(head, 0.05, 0.19, 0.13, 0.03);
    for (const s of [-1, 1]) m(cone(0.05, 0.28, 4), horn, V(s * 0.09, -0.14, 0.2), head, V(Math.PI - 0.4, 0, 0));
    const claws: THREE.Group[] = [];
    if (spec.plan !== "spider") for (const s of [-1, 1]) {
      const c = grp(core, V(s * 0.55, 0, 0.45));
      m(cyl(0.08, 0.11, 0.6).rotateX(Math.PI / 2), skin, V(s * 0.1, 0, 0.25), c);
      for (const j of [-1, 1]) m(cone(0.12, 0.45, 5).rotateX(Math.PI / 2), acc, V(s * 0.1 + j * 0.1, 0, 0.75), c, V(0, -j * 0.25, 0));
      claws.push(c);
    }
    const tail: THREE.Group[] = [];
    if (spec.plan === "scorpion") {
      let parent: THREE.Object3D = grp(core, V(0, 0.15, -0.4));
      for (let i = 0; i < 5; i++) {
        const seg = grp(parent, i ? V(0, 0, -0.32) : V(0, 0, 0));
        seg.rotation.x = 0.5;
        m(sphere(0.18 - i * 0.015, 8, 6), skin, V(0, 0, -0.16), seg);
        tail.push(seg);
        parent = seg;
      }
      m(cone(0.1, 0.42, 5), eye, V(0, 0, -0.45), parent, V(-Math.PI / 2, 0, 0));
    }
    const legs: THREE.Group[] = [];
    for (let i = 0; i < 8; i++) {
      const s = i < 4 ? 1 : -1;
      const l = grp(core, V(s * 0.3, 0, 0.35 - (i % 4) * 0.24));
      l.rotation.y = s * ((i % 4) - 1.3) * 0.38;
      m(cyl(0.045, 0.06, 0.7, 5).rotateZ(Math.PI / 2), skin, V(s * 0.3, 0.14, 0), l, V(0, 0, s * 0.45));
      m(cyl(0.02, 0.045, 0.9, 5), acc, V(s * 0.72, -0.14, 0), l, V(0, 0, s * 0.22));
      legs.push(l);
    }
    if (has("crystals")) for (let i = 0; i < 5; i++) m(new THREE.OctahedronGeometry(0.2).scale(0.7, 2, 0.7), eye, V(Math.sin(i * 2) * 0.25, 0.55, -0.2 - i * 0.13), core, V(Math.cos(i) * 0.4, 0, Math.sin(i * 2) * 0.4));
    height = 1.2;
    radius = 0.9;
    animate = (state, t, phase, atk) => {
      const move = state === "move" ? 1 : 0;
      legs.forEach((l, i) => (l.rotation.z = move * Math.max(0, Math.sin(phase * 1.5 + i * 1.9)) * 0.45 * (i < 4 ? 1 : -1)));
      const strike = state === "attack" && atk > 0.5 ? Math.sin(Math.min(1, (atk - 0.5) * 3) * Math.PI) : 0;
      const wind = state === "attack" && atk <= 0.5 ? atk * 2 : 0;
      core.position.y = state === "sleep" ? 0.3 : 0.55 + Math.sin(t * 3) * 0.02;
      core.rotation.x = -wind * 0.3 + strike * 0.2;
      body.position.z = strike * 0.6;
      claws.forEach((c, i) => (c.rotation.y = (i ? -1 : 1) * (wind * 0.8 - strike * 0.6 + Math.sin(t * 2 + i) * 0.08)));
      tail.forEach((s, i) => (s.rotation.x = 0.5 + Math.sin(t * 2 - i * 0.4) * 0.06 - wind * 0.12 + strike * (i > 1 ? 0.45 : 0)));
    };
  } else if (spec.plan === "golem" || spec.plan === "treant" || spec.plan === "skeleton") {
    const thin = spec.plan === "skeleton", tree = spec.plan === "treant";
    const hips = grp(body, V(0, 1, 0));
    const torso = grp(hips, V(0, 0.1, 0));
    const chunk = (r: number) => (thin ? cyl(r * 0.3, r * 0.3, r * 2, 5) : tree ? cyl(r * 0.7, r, r * 2, 7) : ball(r, 0));
    if (thin) {
      m(cyl(0.05, 0.05, 0.75), skin, V(0, 0.35, 0), torso);
      for (let i = 0; i < 4; i++) m(new THREE.TorusGeometry(0.2 - i * 0.018, 0.028, 4, 10), skin, V(0, 0.62 - i * 0.13, 0), torso, V(Math.PI / 2, 0, 0));
      m(ball(0.08, 0), eye, V(0, 0.48, 0), torso);
    } else {
      m(chunk(tree ? 0.42 : 0.55), skin, V(0, 0.42, 0), torso);
      if (!tree) m(ball(0.3, 0), skin, V(0, -0.05, 0), torso);
      m(new THREE.OctahedronGeometry(0.15), eye, V(0, 0.45, tree ? 0.34 : 0.5), torso);
    }
    const head = grp(torso, V(0, thin ? 0.88 : 1.05, 0.1));
    m(thin ? sphere(0.2, 10, 8) : chunk(0.24), skin, V(0, 0, 0), head);
    eyes(head, 0.09, 0.02, thin ? 0.18 : 0.21, 0.045);
    if (tree) for (let i = 0; i < 6; i++) m(ball(0.3, 0), acc, V(Math.sin(i * 1.9) * 0.45, 0.3 + (i % 3) * 0.16, Math.cos(i * 1.9) * 0.4), head);
    if (has("horns")) for (const s of [-1, 1]) m(cone(0.09, 0.5, 5), horn, V(s * 0.24, 0.24, 0), head, V(0, 0, -s * 0.6));
    const arms: THREE.Group[] = [];
    for (const s of [-1, 1]) {
      const a = grp(torso, V(s * (thin ? 0.28 : 0.68), 0.65, 0));
      if (!thin && !tree) m(ball(0.27, 0), acc, V(0, 0.05, 0), a);
      m(cyl(thin ? 0.045 : 0.14, thin ? 0.04 : 0.11, 0.6), skin, V(s * 0.06, -0.28, 0), a);
      m(cyl(thin ? 0.04 : 0.12, thin ? 0.035 : 0.18, 0.6), skin, V(s * 0.1, -0.82, 0.04), a);
      m(thin ? ball(0.07, 0) : ball(tree ? 0.16 : 0.27, 0), tree ? acc : skin, V(s * 0.1, -1.18, 0.05), a);
      if (thin && s === -1) {
        m(box(0.07, 0.04, 1), toon({ color: 0xb9c4cf }), V(s * 0.1, -1.18, 0.55), a);
        m(box(0.28, 0.06, 0.06), acc, V(s * 0.1, -1.18, 0.1), a);
      }
      arms.push(a);
    }
    const legs: THREE.Group[] = [];
    for (const s of [-1, 1]) {
      const l = grp(hips, V(s * (thin ? 0.13 : 0.3), 0, 0));
      m(cyl(thin ? 0.05 : 0.17, thin ? 0.045 : 0.14, 0.95), skin, V(0, -0.46, 0), l);
      m(box(thin ? 0.14 : 0.34, 0.14, thin ? 0.24 : 0.44), acc, V(0, -0.93, 0.08), l);
      legs.push(l);
    }
    if (has("crystals")) for (let i = 0; i < 6; i++) m(new THREE.OctahedronGeometry(0.2).scale(0.7, 2.1, 0.7), eye, V((i % 2 ? 1 : -1) * (0.25 + (i % 3) * 0.14), 0.95 - (i % 3) * 0.12, -0.3), torso, V(-0.5, 0, (i % 2 ? -1 : 1) * 0.5));
    height = 2.4;
    radius = thin ? 0.55 : 0.9;
    animate = (state, t, phase, atk) => {
      const move = state === "move" ? 1 : 0;
      legs.forEach((l, i) => (l.rotation.x = move * Math.sin(phase * 0.8 + i * Math.PI) * 0.6));
      hips.position.y = state === "sleep" ? 0.55 : 1 + Math.abs(Math.cos(phase * 0.8)) * 0.07 * move;
      const raise = state === "attack" ? (atk < 0.5 ? atk * 2 : Math.max(0, 1 - (atk - 0.5) * 7)) : 0;
      const slam = state === "attack" && atk > 0.5 ? Math.sin(Math.min(1, (atk - 0.5) * 2.4) * Math.PI) : 0;
      arms.forEach((a, i) => (a.rotation.x = move * Math.sin(phase * 0.8 + (i ? 0 : Math.PI)) * 0.5 - raise * 2.8 - slam * 0.8 + Math.sin(t * 1.5 + i) * 0.04));
      torso.rotation.x = state === "sleep" ? 0.7 : slam * 0.55 - raise * 0.25 - (state === "hurt" ? 0.3 : 0);
      head.rotation.y = state === "idle" ? Math.sin(t * 0.5) * 0.5 : 0;
    };
  } else if (spec.plan === "flyer" || spec.plan === "insect") {
    const insect = spec.plan === "insect";
    const core = grp(body, V(0, insect ? 1.3 : 1.7, 0));
    m(sphere(0.38, 12, 9).scale(0.85, 0.8, 1.4), skin, V(0, 0, 0), core);
    m(sphere(0.25, 10, 8).scale(0.8, 0.6, 1.3), acc, V(0, -0.16, 0), core);
    const head = grp(core, V(0, insect ? 0.05 : 0.32, 0.58));
    if (!insect) m(cyl(0.13, 0.2, 0.55), skin, V(0, -0.14, -0.13), head, V(0.8, 0, 0));
    m(sphere(0.23, 10, 8), skin, V(0, 0.05, 0.05), head);
    eyes(head, 0.12, 0.1, 0.22, insect ? 0.09 : 0.045);
    if (!insect) m(cone(0.12, 0.45, 5).rotateX(Math.PI / 2), has("fangs") ? skin : toon({ color: 0xffb83d }), V(0, 0, 0.45), head);
    if (has("horns")) for (const s of [-1, 1]) m(cone(0.06, 0.45, 5), horn, V(s * 0.14, 0.27, -0.08), head, V(-0.9, 0, -s * 0.35));
    let tail: THREE.Group;
    if (insect) {
      tail = grp(core, V(0, -0.05, -0.55));
      for (let i = 0; i < 3; i++) m(sphere(0.3 - i * 0.04, 10, 8), i % 2 ? dark : acc, V(0, -i * 0.08, -i * 0.25), tail);
      m(cone(0.06, 0.4, 5), dark, V(0, -0.26, -0.85), tail, V(-1.8, 0, 0));
    } else {
      tail = grp(core, V(0, 0, -0.45));
      m(cone(0.17, 1.2, 6).rotateX(-Math.PI / 2), skin, V(0, 0, -0.55), tail);
      m(cone(0.26, 0.5, 3).rotateX(-Math.PI / 2).scale(1.6, 0.2, 1), acc, V(0, 0, -1.2), tail);
    }
    const span = insect ? 1 : 2.2;
    const wingMat = insect ? toon({ color: 0xdff4ff, transparent: true, opacity: 0.55 }) : has("flame") ? eye : acc;
    const wings = [wing(core, 1, span, 0.18, 0.05, wingMat), wing(core, -1, span, 0.18, 0.05, wingMat)];
    for (const s of [-1, 1]) m(cyl(0.05, 0.03, 0.45, 5), dark, V(s * 0.17, -0.42, -0.05), core);
    height = insect ? 1.8 : 2.4;
    radius = 0.8;
    animate = (state, t, _phase, atk) => {
      const down = state === "sleep" || state === "dead" || state === "feed";
      const rate = insect ? 38 : state === "move" || state === "attack" ? 9 : 5;
      wings.forEach((w, i) => (w.rotation.z = (i ? -1 : 1) * (down ? -0.5 : Math.sin(t * rate) * 0.62 + 0.08)));
      const dive = state === "attack" && atk > 0.45 ? Math.sin(Math.min(1, (atk - 0.45) * 2) * Math.PI) : 0;
      const wind = state === "attack" && atk <= 0.45 ? atk / 0.45 : 0;
      core.position.y = down ? 0.45 : (insect ? 1.3 : 1.7) + Math.sin(t * (insect ? 4 : 2.2)) * 0.18 + wind * 0.8 - dive * 1.1;
      core.rotation.x = dive * 0.7 - wind * 0.35;
      body.position.z = dive * 1.1;
      head.rotation.x = state === "feed" ? 0.8 : -dive * 0.4;
      tail.rotation.y = Math.sin(t * 2.5) * 0.25;
    };
  } else if (spec.plan === "serpent") {
    const segs: THREE.Group[] = [];
    for (let i = 0; i < 12; i++) {
      const g = grp(body, V(0, 0.4, -i * 0.42));
      const r = 0.36 * (1 - i * 0.062);
      m(sphere(r, 10, 8).scale(1, 1, 1.25), skin, V(0, 0, 0), g);
      m(sphere(r * 0.75, 8, 6).scale(1, 0.5, 1.2), acc, V(0, -r * 0.6, 0), g);
      if (has("spikes") && i > 0 && i % 2) m(cone(r * 0.35, r * 1.3, 4), horn, V(0, r * 1.2, 0), g, V(-0.4, 0, 0));
      segs.push(g);
    }
    const head = grp(body, V(0, 0.9, 0.35));
    m(sphere(0.4, 12, 9).scale(0.95, 0.85, 1.15), skin, V(0, 0, 0.1), head);
    const jaw = m(box(0.4, 0.1, 0.55), acc, V(0, -0.28, 0.3), head);
    jaw.userData.keep = true;
    m(box(0.42, 0.16, 0.5), skin, V(0, -0.05, 0.42), head);
    eyes(head, 0.24, 0.14, 0.38, 0.07);
    for (const s of [-1, 1]) {
      m(cone(0.05, 0.25, 4), horn, V(s * 0.13, -0.22, 0.62), head, V(Math.PI, 0, 0));
      if (has("horns")) m(cone(0.09, 0.65, 5), horn, V(s * 0.25, 0.35, -0.12), head, V(-1, 0, -s * 0.4));
      if (has("mane")) m(cone(0.28, 0.6, 3).scale(0.25, 1, 1), acc, V(s * 0.42, 0.05, -0.1), head, V(0, 0, -s * 1.3));
    }
    height = 1.7;
    radius = 1;
    animate = (state, t, phase, atk) => {
      const sp = state === "move" ? phase : t * 1.6;
      const wind = state === "attack" && atk <= 0.5 ? atk * 2 : 0;
      const strike = state === "attack" && atk > 0.5 ? Math.sin(Math.min(1, (atk - 0.5) * 2.6) * Math.PI) : 0;
      const rest = state === "sleep";
      segs.forEach((g, i) => {
        g.position.x = Math.sin(sp - i * 0.7) * (rest ? 0.5 : 0.24) * Math.min(1, i / 3);
        g.position.y = 0.34 + (i < 4 && !rest ? (4 - i) * 0.14 : 0);
      });
      head.position.set(Math.sin(sp) * 0.06, rest ? 0.45 : 1.02 + Math.sin(t * 2) * 0.06 + wind * 0.45 - strike * 0.55, 0.35 - wind * 0.35 + strike * 1.1);
      head.rotation.x = -wind * 0.4 + strike * 0.3;
      jaw.rotation.x = wind * 0.7;
    };
  } else {
    // elemental: a floating heart orbited by shards
    const core = grp(body, V(0, 1.35, 0));
    const heart = m(ball(0.36, 1), eye, V(0, 0, 0), core);
    const shell = toon({ color: spec.color, transparent: true, opacity: 0.55 });
    m(ball(0.56, 1), shell, V(0, 0, 0), core).userData.noOutline = true;
    eyes(core, 0.17, 0.08, 0.52, 0.07);
    const shards: THREE.Mesh[] = [];
    for (let i = 0; i < 9; i++) shards.push(m(new THREE.OctahedronGeometry(0.15 + (i % 3) * 0.05).scale(0.7, 1.8, 0.7), i % 2 ? skin : acc, V(0, 0, 0), core));
    shards.forEach((s) => (s.userData.keep = true));
    if (has("horns")) for (const s of [-1, 1]) m(cone(0.1, 0.55, 5), skin, V(s * 0.3, 0.65, 0), core, V(0, 0, -s * 0.5));
    height = 2.1;
    radius = 0.7;
    animate = (state, t, _phase, atk) => {
      const burst = state === "attack" ? (atk < 0.5 ? -atk * 0.6 : Math.sin(Math.min(1, (atk - 0.5) * 2) * Math.PI) * 1.6) : 0;
      shards.forEach((s, i) => {
        const a = t * (state === "attack" ? 5 : 1.6) + (i / shards.length) * Math.PI * 2;
        const r = 0.85 + burst * 0.7;
        s.position.set(Math.cos(a) * r, Math.sin(t * 2 + i) * 0.3 - 0.1, Math.sin(a) * r);
        s.rotation.set(a, i, 0);
      });
      core.position.y = state === "sleep" ? 0.6 : 1.35 + Math.sin(t * 2.4) * 0.16;
      heart.scale.setScalar(1 + Math.sin(t * 6) * 0.07 + Math.max(0, burst) * 0.5);
    };
  }

  // one material per creature so a hit flash affects only that creature
  bake(body, toon({ vertexColors: true }));
  if (outline) addOutlines(body);
  root.scale.setScalar(spec.scale);
  const materials = new Set<THREE.MeshToonMaterial>();
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshToonMaterial) materials.add(o.material);
  });
  return { root, height: height * spec.scale, radius: radius * spec.scale, materials: [...materials], animate };
}

export { box };
