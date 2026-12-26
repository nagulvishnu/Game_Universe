import * as THREE from "three";
import type { CreatureDef } from "../data/creatures";
import { box, capsule, cone, cyl, glow, ico, joint, mergeRig, part, sphere, toon, torus } from "./kit";
import { animateHumanoid, makeHumanoid } from "./humanoid";

export type AnimState = "idle" | "move" | "windup" | "strike" | "hit" | "death" | "sleep" | "feed" | "fly" | "stagger";
export interface Anim { state: AnimState; t: number; p: number; speed: number }
export interface Rig {
  group: THREE.Group;
  height: number;
  radius: number;
  animate: (a: Anim, dt: number) => void;
}

const lerpTo = (o: { x: number; y: number; z: number }, x: number, y: number, z: number, k: number) => {
  o.x += (x - o.x) * k;
  o.y += (y - o.y) * k;
  o.z += (z - o.z) * k;
};

export function makeQuadruped(colors: [number, number, number], features: string[] = []): Rig {
  const [main, accent, gl] = colors;
  const m = toon(main, gl, gl ? 0.12 : 0), a = toon(accent), eye = glow(gl || (features.includes("antlers") ? 0x221100 : 0xffcc22));
  const group = new THREE.Group();
  const body = joint(group, [0, 0.82, 0]);
  part(body, capsule(0.3, 0.5), m, [0, 0.02, 0.02], [Math.PI / 2, 0, 0], [1, 1, 1.05], 0.06);
  part(body, sphere(0.34), m, [0, 0.06, 0.3], [0, 0, 0], [1, 1.05, 1], 0.05);
  part(body, sphere(0.2), a, [0, -0.08, 0.38]);
  const neck = joint(body, [0, 0.14, 0.5]);
  part(neck, capsule(0.14, 0.2), m, [0, 0.1, 0.06], [0.6, 0, 0], 1, 0.08);
  const head = joint(neck, [0, 0.28, 0.18]);
  part(head, sphere(0.2), m, [0, 0, 0], [0, 0, 0], [1, 0.92, 1], 0.07);
  part(head, cone(0.12, 0.3, 6), m, [0, -0.04, 0.22], [Math.PI / 2, 0, 0], 1, 0.09);
  part(head, sphere(0.045), toon(0x151015), [0, -0.035, 0.37]);
  for (const s of [-1, 1]) {
    part(head, sphere(0.038), eye, [s * 0.1, 0.05, 0.16]);
    part(head, cone(0.07, 0.19, 4), m, [s * 0.12, 0.21, -0.03], [-0.2, 0, -s * 0.35], 1, 0.1);
    if (features.includes("antlers")) {
      part(head, cyl(0.018, 0.028, 0.5), toon(0xd8c39a, gl, gl ? 0.6 : 0), [s * 0.16, 0.38, -0.04], [-0.2, 0, -s * 0.55]);
      part(head, cyl(0.012, 0.018, 0.26), toon(0xd8c39a, gl, gl ? 0.6 : 0), [s * 0.25, 0.46, 0.04], [0.6, 0, -s * 1]);
      part(head, cyl(0.01, 0.016, 0.22), toon(0xd8c39a, gl, gl ? 0.6 : 0), [s * 0.3, 0.56, -0.1], [-0.7, 0, -s * 0.2]);
    }
    if (features.includes("horns")) part(head, cone(0.055, 0.34, 6), toon(0xe9dfc4), [s * 0.17, 0.14, 0.14], [1, 0, -s * 0.8]);
  }
  if (features.includes("mane")) for (let i = 0; i < 9; i++) {
    const an = (i / 8 - 0.5) * 3.4;
    part(body, cone(0.09, 0.34, 5), a, [Math.sin(an) * 0.25, 0.2 + Math.cos(an) * 0.2, 0.36], [-1.1, 0, -an]);
  }
  if (features.includes("spikes")) for (let i = 0; i < 5; i++) part(body, cone(0.07, 0.3 - i * 0.02, 5), a, [0, 0.38 - i * 0.015, 0.32 - i * 0.19], [-0.45, 0, 0], 1, 0.1);
  if (features.includes("glow")) for (let i = 0; i < 4; i++) for (const s of [-1, 1]) part(body, ico(0.035), glow(gl || 0xaaddff), [s * 0.31, 0.12 - (i % 2) * 0.12, 0.28 - i * 0.18]);
  const tail = joint(body, [0, 0.1, -0.52]);
  if (features.includes("tail")) {
    part(tail, cone(0.14, 0.62, 6), m, [0, 0.02, -0.27], [-1.75, 0, 0], 1, 0.08);
    part(tail, cone(0.08, 0.3, 6), a, [0, 0.07, -0.52], [-1.75, 0, 0]);
  } else part(tail, sphere(0.09), a, [0, 0.05, -0.04]);
  const legs = [[-0.21, 0.32], [0.21, 0.32], [-0.2, -0.34], [0.2, -0.34]].map(([x, z]) => {
    const hip = joint(body, [x, -0.08, z]);
    part(hip, capsule(0.09, 0.2), m, [0, -0.16, 0], [0, 0, 0], 1, 0.09);
    const knee = joint(hip, [0, -0.34, 0]);
    part(knee, cyl(0.065, 0.05, 0.36), m, [0, -0.17, 0], [0, 0, 0], 1, 0.12);
    part(knee, box(0.13, 0.08, 0.19), a, [0, -0.35, 0.04], [0, 0, 0], 1, 0.1);
    return { hip, knee };
  });
  return {
    group, height: 1.4, radius: 0.65,
    animate(an, dt) {
      const k = 1 - Math.exp(-dt * 14);
      const run = an.speed > 4;
      const f = run ? 13 : 8;
      let by = 0.82 + Math.sin(an.t * 2) * 0.012, bp = 0, np = 0, hp = 0, roll = 0;
      legs.forEach((l, i) => {
        let h = 0, kn = 0;
        if (an.state === "move") {
          const ph = an.t * f + (run ? (i < 2 ? 0 : Math.PI) + i * 0.25 : i === 0 || i === 3 ? 0 : Math.PI);
          h = Math.sin(ph) * (run ? 0.85 : 0.45);
          kn = Math.max(0, Math.cos(ph)) * (run ? 1.1 : 0.7);
        } else if (an.state === "sleep") {
          h = i < 2 ? -1.45 : 1.3;
          kn = i < 2 ? 0.2 : -2.2;
        } else if (an.state === "windup") {
          h = i < 2 ? -0.5 : 0.5;
          kn = i < 2 ? 0.8 : -0.5;
        } else if (an.state === "strike") {
          h = i < 2 ? -1.2 : 0.8;
        }
        l.hip.rotation.x += (h - l.hip.rotation.x) * k;
        l.knee.rotation.x += (kn - l.knee.rotation.x) * k;
      });
      if (an.state === "move") { by += Math.abs(Math.sin(an.t * f)) * (run ? 0.11 : 0.04); bp = run ? Math.sin(an.t * f) * 0.09 : 0; }
      if (an.state === "sleep") { by = 0.38 + Math.sin(an.t * 1.3) * 0.02; np = 0.9; hp = -0.2; }
      if (an.state === "feed") { np = 1.25; hp = 0.2 + Math.sin(an.t * 6) * 0.12; bp = 0.08; }
      if (an.state === "windup") { by = 0.66; bp = 0.14; np = 0.25; hp = -0.2; }
      if (an.state === "strike") { bp = -0.2; np = 0.35; hp = 0.3; by = 0.95; }
      if (an.state === "hit" || an.state === "stagger") { bp = -0.2; hp = -0.5; roll = an.state === "stagger" ? Math.sin(an.t * 8) * 0.1 : 0.12; }
      if (an.state === "death") { roll = Math.PI / 2 * Math.min(1, an.p * 2.5); by = 0.82 - 0.5 * Math.min(1, an.p * 2.5); }
      body.position.y += (by - body.position.y) * k;
      body.rotation.x += (bp - body.rotation.x) * k;
      body.rotation.z += (roll - body.rotation.z) * k;
      neck.rotation.x += (np - neck.rotation.x) * k;
      head.rotation.x += (hp - head.rotation.x) * k;
      tail.rotation.y = Math.sin(an.t * (an.state === "move" ? 8 : 2.4)) * 0.45;
    },
  };
}

function makeSpider(colors: [number, number, number]): Rig {
  const [main, accent, gl] = colors;
  const m = toon(main), a = toon(accent, accent, 0.25);
  const group = new THREE.Group();
  const body = joint(group, [0, 0.6, 0]);
  part(body, sphere(0.42), m, [0, 0.12, -0.42], [0, 0, 0], [1, 0.9, 1.2], 0.06);
  part(body, sphere(0.26), m, [0, 0.02, 0.14], [0, 0, 0], 1, 0.08);
  part(body, ico(0.14), a, [0, 0.45, -0.44], [0, 0, 0], [0.8, 0.4, 1.2]);
  for (let i = 0; i < 6; i++) part(body, sphere(0.032), glow(gl), [((i % 3) - 1) * 0.09, 0.1 + (i > 2 ? 0.07 : 0), 0.38]);
  for (const s of [-1, 1]) part(body, cone(0.045, 0.22, 5), a, [s * 0.09, -0.12, 0.37], [Math.PI - 0.3, 0, 0]);
  const legs = Array.from({ length: 8 }, (_, i) => {
    const s = i < 4 ? -1 : 1, j = i % 4;
    const hip = joint(body, [s * 0.2, 0, 0.25 - j * 0.15]);
    hip.rotation.y = s * (0.6 + j * 0.45);
    const lift = joint(hip);
    part(lift, cyl(0.035, 0.055, 0.6), m, [s * 0.25, 0.15, 0], [0, 0, -s * 1.05], 1, 0.15);
    part(lift, cyl(0.015, 0.035, 0.9), m, [s * 0.66, -0.12, 0], [0, 0, s * 0.45], 1, 0.15);
    return lift;
  });
  return {
    group, height: 1.1, radius: 0.85,
    animate(an, dt) {
      legs.forEach((l, i) => {
        l.rotation.y = an.state === "move" ? Math.sin(an.t * 16 + i * 1.7) * 0.3 : 0;
        l.rotation.z = an.state === "move" ? Math.max(0, Math.cos(an.t * 16 + i * 1.7)) * (i < 4 ? -0.2 : 0.2) : an.state === "death" ? (i < 4 ? -1 : 1) * Math.min(1, an.p * 2) : 0;
      });
      const by = an.state === "sleep" ? 0.34 : an.state === "windup" ? 0.8 : an.state === "death" ? 0.3 : 0.58 + Math.sin(an.t * 3) * 0.02;
      const bp = an.state === "windup" ? -0.45 : an.state === "strike" ? 0.3 : an.state === "hit" || an.state === "stagger" ? -0.25 : 0;
      const k = 1 - Math.exp(-dt * 14);
      body.position.y += (by - body.position.y) * k;
      body.rotation.x += (bp - body.rotation.x) * k;
      body.rotation.z += ((an.state === "death" ? Math.PI * Math.min(1, an.p * 2) : 0) - body.rotation.z) * k;
    },
  };
}

function makeHumanoidRig(def: CreatureDef): Rig {
  const [main, accent, gl] = def.colors;
  const style = def.id === "goblin" ? "horns" : def.id === "raider" || def.id === "assassin" ? "hood" : def.id === "troll" || def.id === "giant" ? "horns" : "helm";
  const big = def.id === "troll" || def.id === "giant";
  const h = makeHumanoid({ cloth: main, trim: accent, armor: big ? main : accent, skin: def.id === "goblin" ? main : big ? main : 0xc9a58c, hairStyle: style, eyes: gl || 0xffcc33, bulk: big ? 1.6 : def.id === "assassin" ? 0.9 : 1.15, cape: def.id === "celknight" || def.id === "cursed" ? accent : undefined });
  const weapon = new THREE.Group();
  h.handR.add(weapon);
  weapon.rotation.x = 0.95;
  const steel = toon(0xc8ced8, gl, gl ? 0.3 : 0);
  if (def.id === "assassin") {
    part(weapon, box(0.06, 0.02, 0.6), glow(gl), [0, 0, 0.35]);
    const l = weapon.clone();
    h.handL.add(l);
  } else if (big || def.id === "goblin") {
    part(weapon, cyl(0.035, 0.05, 0.9), toon(0x5a4030), [0, 0, 0.35], [Math.PI / 2, 0, 0], 1, 0.15);
    part(weapon, ico(0.18), big ? glow(gl || accent) : toon(0x8a8f99), [0, 0, 0.85], [0, 0, 0], 1, 0.1);
  } else {
    part(weapon, box(0.1, 0.03, 1.05), steel, [0, 0, 0.6], [0, 0, 0], 1, 0.15);
    part(weapon, box(0.3, 0.06, 0.05), toon(accent), [0, 0, 0.1]);
    part(h.foreL, cyl(0.28, 0.28, 0.06, 6), toon(main), [0.1, -0.12, 0], [0, 0, Math.PI / 2], 1, 0.07);
  }
  const group = new THREE.Group();
  group.add(h.root);
  return {
    group, height: 1.85, radius: 0.5,
    animate(an, dt) {
      const map = { idle: "idle", move: "move", windup: "attack", strike: "attack", hit: "hit", death: "death", sleep: "death", feed: "idle", fly: "fall", stagger: "hit" } as const;
      const p = an.state === "windup" ? an.p * 0.33 : an.state === "strike" ? 0.33 + an.p * 0.67 : an.state === "sleep" ? 1 : an.state === "stagger" ? 0.5 : an.state === "death" ? Math.min(1, an.p * 2.5) : an.p;
      animateHumanoid(h, { state: map[an.state], t: an.t, speed: an.speed, p, swing: big ? "overhead" : def.id === "assassin" ? "spin" : "slashR" }, dt);
    },
  };
}

function makeFlyer(colors: [number, number, number], drake: boolean): Rig {
  const [main, accent, gl] = colors;
  const m = toon(main, gl, gl ? 0.1 : 0), a = toon(accent);
  const group = new THREE.Group();
  const body = joint(group, [0, drake ? 1.1 : 0.3, 0]);
  part(body, capsule(drake ? 0.34 : 0.14, drake ? 0.7 : 0.2), m, [0, 0, 0], [Math.PI / 2, 0, 0], 1, 0.06);
  const head = joint(body, [0, drake ? 0.4 : 0.12, drake ? 0.75 : 0.25]);
  if (drake) part(body, cyl(0.14, 0.24, 0.6), m, [0, 0.2, 0.6], [0.95, 0, 0], 1, 0.07);
  part(head, sphere(drake ? 0.22 : 0.11), m, [0, 0, 0], [0, 0, 0], 1, 0.07);
  part(head, cone(drake ? 0.14 : 0.045, drake ? 0.42 : 0.14, 6), drake ? m : toon(0xffaa22), [0, -0.02, drake ? 0.3 : 0.14], [Math.PI / 2, 0, 0]);
  for (const s of [-1, 1]) {
    part(head, sphere(drake ? 0.045 : 0.022), glow(gl || 0x222222), [s * (drake ? 0.12 : 0.07), 0.06, drake ? 0.16 : 0.07]);
    if (drake) part(head, cone(0.06, 0.4, 5), a, [s * 0.13, 0.2, -0.18], [-1.2, 0, -s * 0.3]);
  }
  const wing = (s: number) => {
    const w = joint(body, [s * (drake ? 0.28 : 0.1), drake ? 0.18 : 0.05, 0.08]);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.lineTo(0.9, 0.35); shape.lineTo(1.9, 0.05); shape.lineTo(1.35, -0.28); shape.lineTo(1.05, -0.12); shape.lineTo(0.75, -0.5); shape.lineTo(0.45, -0.3); shape.lineTo(0, -0.45); shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(Math.PI / 2);
    const mat = toon(accent).clone();
    mat.side = THREE.DoubleSide;
    const mesh = part(w, geo, mat);
    mesh.scale.set(s * (drake ? 1.25 : 0.45), 1, drake ? 1.25 : 0.45);
    if (drake) part(w, cyl(0.025, 0.05, 1.2), m, [s * 0.55, 0.01, 0.28], [0, 0, Math.PI / 2 - s * 0.02]);
    return w;
  };
  const wl = wing(1), wr = wing(-1);
  const tail = joint(body, [0, 0, drake ? -0.6 : -0.2]);
  part(tail, cone(drake ? 0.22 : 0.07, drake ? 1.3 : 0.3, 6), m, [0, 0, drake ? -0.6 : -0.14], [-Math.PI / 2, 0, 0]);
  if (drake) {
    part(tail, ico(0.13), a, [0, 0, -1.25], [0, 0, 0], [1, 0.4, 1.6]);
    for (const s of [-1, 1]) {
      part(body, capsule(0.1, 0.4), m, [s * 0.3, -0.45, -0.2], [0.3, 0, 0], 1, 0.09);
      part(body, capsule(0.08, 0.34), m, [s * 0.26, -0.45, 0.35], [-0.3, 0, 0], 1, 0.09);
    }
  }
  return {
    group, height: drake ? 2 : 0.6, radius: drake ? 1 : 0.3,
    animate(an) {
      const flying = an.state === "fly" || !drake && (an.state === "move" || an.state === "windup" || an.state === "strike");
      const flap = flying ? Math.sin(an.t * (drake ? 6 : 18)) * 0.8 : an.state === "windup" ? 0.9 : an.state === "move" ? Math.sin(an.t * 9) * 0.12 - 0.15 : -0.25 + Math.sin(an.t * 2) * 0.05;
      const fold = flying || an.state === "windup" || an.state === "strike" ? 0 : 0.85;
      wl.rotation.set(0, fold, flap);
      wr.rotation.set(0, -fold, -flap);
      tail.rotation.y = Math.sin(an.t * 2.5) * 0.3;
      head.rotation.x = an.state === "windup" ? -0.6 : an.state === "strike" ? 0.45 : an.state === "feed" ? 0.9 : 0;
      body.rotation.z = an.state === "death" ? Math.min(1.5, an.p * 4) : 0;
      body.position.y = an.state === "death" || an.state === "sleep" ? (drake ? 0.5 : 0.12) : (drake ? 1.1 : 0.3) + (flying ? Math.sin(an.t * 3) * 0.15 : 0);
    },
  };
}

function makeSerpent(colors: [number, number, number]): Rig {
  const [main, accent, gl] = colors;
  const group = new THREE.Group();
  const segs: THREE.Group[] = [];
  for (let i = 0; i < 10; i++) {
    const s = joint(group);
    const r = 0.34 - i * 0.027;
    part(s, sphere(r), toon(main), [0, 0, 0], [0, 0, 0], [1, 1, 1.35], 0.06);
    part(s, cone(r * 0.35, r * 1.3, 4), toon(accent), [0, r * 1.1, 0], [-0.4, 0, 0]);
    segs.push(s);
  }
  const head = segs[0];
  part(head, cone(0.28, 0.6, 6), toon(main), [0, 0, 0.5], [Math.PI / 2, 0, 0], [1, 1, 0.7], 0.06);
  for (const s of [-1, 1]) {
    part(head, sphere(0.06), glow(gl || 0xffee66), [s * 0.2, 0.14, 0.36]);
    part(head, cone(0.05, 0.3, 4), toon(0xf0ead8), [s * 0.12, -0.18, 0.55], [Math.PI, 0, 0]);
    part(head, cone(0.1, 0.55, 3), toon(accent), [s * 0.3, 0.1, 0], [-1.3, 0, -s * 0.6]);
  }
  return {
    group, height: 1.5, radius: 0.8,
    animate(an) {
      const rear = an.state === "windup" ? 1.6 : an.state === "strike" ? 0.6 : 1.05;
      segs.forEach((s, i) => {
        const up = an.state === "death" || an.state === "sleep" ? 0.25 : Math.max(0.28, rear * (1 - i / 4) + 0.28);
        const lunge = an.state === "strike" && i < 4 ? (4 - i) * 0.22 : 0;
        s.position.set(Math.sin(an.t * (an.state === "move" ? 7 : 2.2) - i * 0.8) * (i < 2 ? 0.08 : 0.3), up + Math.sin(an.t * 2 - i) * 0.05, 0.55 - i * 0.4 + lunge);
      });
    },
  };
}

function makeGolem(colors: [number, number, number]): Rig {
  const [main, accent, gl] = colors;
  const m = toon(main), a = toon(accent, gl ? accent : 0, gl ? 0.25 : 0), g = glow(gl || accent);
  const group = new THREE.Group();
  const body = joint(group, [0, 1.15, 0]);
  part(body, ico(0.62), m, [0, 0.25, 0], [0.3, 0.5, 0], [1.15, 1, 0.85], 0.06);
  part(body, ico(0.38), m, [0, -0.32, 0], [0.8, 0, 0.4], 1, 0.07);
  part(body, ico(0.2), g, [0, 0.22, 0.48]);
  for (let i = 0; i < 5; i++) part(body, ico(0.16 + (i % 2) * 0.07), a, [Math.cos(i * 2.2) * 0.4, 0.65 + Math.sin(i) * 0.1, -0.18 + (i % 3) * 0.12], [i, i, 0]);
  const head = joint(body, [0, 0.82, 0.16]);
  part(head, ico(0.26), m, [0, 0, 0], [0.4, 0, 0], 1, 0.08);
  for (const s of [-1, 1]) part(head, box(0.09, 0.05, 0.04), g, [s * 0.09, 0.03, 0.23]);
  const arm = (s: number) => {
    const sh = joint(body, [s * 0.75, 0.45, 0]);
    part(sh, ico(0.3), a, [0, 0, 0], [s, 0, 0], 1, 0.07);
    part(sh, cyl(0.17, 0.13, 0.6, 6), m, [s * 0.08, -0.4, 0], [0, 0, s * 0.15], 1, 0.09);
    part(sh, ico(0.29, 0), m, [s * 0.16, -0.9, 0.04], [0, s, 0], 1, 0.08);
    part(sh, torus(0.19, 0.035), g, [s * 0.12, -0.66, 0.02], [Math.PI / 2, 0, 0]);
    return sh;
  };
  const al = arm(1), ar = arm(-1);
  const leg = (s: number) => {
    const h = joint(body, [s * 0.32, -0.5, 0]);
    part(h, cyl(0.19, 0.22, 0.6, 6), m, [0, -0.32, 0], [0, 0, 0], 1, 0.08);
    part(h, box(0.4, 0.18, 0.5), a, [0, -0.58, 0.06], [0, 0, 0], 1, 0.08);
    return h;
  };
  const ll = leg(1), lr = leg(-1);
  return {
    group, height: 2.4, radius: 0.9,
    animate(an, dt) {
      const k = 1 - Math.exp(-dt * 10);
      const s = an.state === "move" ? Math.sin(an.t * 4.5) : 0;
      let ax = s * 0.5, bx = -s * 0.5, pitch = 0, y = 1.15 + Math.abs(s) * 0.08;
      if (an.state === "windup") { ax = bx = -2.7; pitch = -0.2; }
      if (an.state === "strike") { ax = bx = -0.5; pitch = 0.55; y = 0.95; }
      if (an.state === "hit" || an.state === "stagger") { pitch = an.state === "stagger" ? 0.5 : -0.2; y = an.state === "stagger" ? 0.9 : 1.15; }
      if (an.state === "sleep") { y = 0.7; pitch = 0.5; }
      if (an.state === "death") { y = 1.15 - 0.8 * Math.min(1, an.p * 2); pitch = 1.3 * Math.min(1, an.p * 2); }
      al.rotation.x += (ax - al.rotation.x) * k;
      ar.rotation.x += (bx - ar.rotation.x) * k;
      ll.rotation.x = -s * 0.5;
      lr.rotation.x = s * 0.5;
      body.rotation.x += (pitch - body.rotation.x) * k;
      body.position.y += (y - body.position.y) * k;
    },
  };
}

function makeSpirit(colors: [number, number, number]): Rig {
  const [main, accent, gl] = colors;
  const group = new THREE.Group();
  const body = joint(group, [0, 1.15, 0]);
  const veil = toon(main, gl, 0.35).clone();
  veil.transparent = true;
  veil.opacity = 0.82;
  part(body, cone(0.42, 1.1, 8), veil, [0, -0.35, 0], [Math.PI, 0, 0], 1, 0.05);
  part(body, sphere(0.28), veil, [0, 0.3, 0], [0, 0, 0], 1, 0.07);
  for (const s of [-1, 1]) part(body, sphere(0.055), glow(0xffffff), [s * 0.1, 0.34, 0.25], [0, 0, 0], [1, 1.5, 0.6]);
  part(body, ico(0.12), glow(gl), [0, -0.05, 0.22]);
  const orbit = joint(body);
  for (let i = 0; i < 4; i++) part(orbit, ico(0.1), toon(accent, accent, 0.5), [Math.cos((i / 4) * 6.28) * 0.65, Math.sin(i * 2) * 0.2, Math.sin((i / 4) * 6.28) * 0.65], [i, i, 0], [0.7, 1.8, 0.7]);
  return {
    group, height: 1.8, radius: 0.6,
    animate(an) {
      orbit.rotation.y = an.t * (an.state === "windup" ? 9 : 1.8);
      orbit.scale.setScalar(an.state === "windup" ? 1.5 - an.p : an.state === "strike" ? 1.6 : 1);
      body.position.y = 1.15 + Math.sin(an.t * 2.4) * 0.14;
      body.rotation.x = an.state === "move" ? 0.25 : an.state === "hit" || an.state === "stagger" ? -0.4 : 0;
      body.scale.setScalar(an.state === "death" ? Math.max(0.01, 1 - an.p * 1.8) : 1);
    },
  };
}

function makeFish(colors: [number, number, number]): Rig {
  const group = new THREE.Group();
  const body = joint(group);
  part(body, sphere(0.22), toon(colors[0]), [0, 0, 0], [0, 0, 0], [0.55, 0.8, 1.6]);
  const tail = joint(body, [0, 0, -0.32]);
  part(tail, cone(0.18, 0.28, 4), toon(colors[1]), [0, 0, -0.12], [Math.PI / 2, 0, 0], [0.2, 1, 1]);
  return { group, height: 0.4, radius: 0.3, animate: (an) => (tail.rotation.y = Math.sin(an.t * 12) * 0.6) };
}

function makeCrab(colors: [number, number, number]): Rig {
  const [main, accent] = colors;
  const group = new THREE.Group();
  const body = joint(group, [0, 0.45, 0]);
  part(body, sphere(0.5), toon(main), [0, 0, 0], [0, 0, 0], [1.2, 0.55, 0.9], 0.06);
  for (const s of [-1, 1]) {
    part(body, cyl(0.025, 0.03, 0.24), toon(accent), [s * 0.16, 0.3, 0.3]);
    part(body, sphere(0.06), toon(0x111111), [s * 0.16, 0.42, 0.3]);
  }
  const claws = [-1, 1].map((s) => {
    const c = joint(body, [s * 0.55, 0, 0.25]);
    part(c, capsule(0.09, 0.2), toon(main), [s * 0.1, 0, 0.12], [1.2, 0, -s * 0.5], 1, 0.1);
    part(c, cone(0.19, 0.45, 5), toon(accent), [s * 0.18, 0.05, 0.45], [1.57, 0, 0], [1, 1, 0.6], 0.08);
    return c;
  });
  const legs = Array.from({ length: 6 }, (_, i) => part(body, cyl(0.02, 0.05, 0.6), toon(main), [(i < 3 ? -1 : 1) * 0.65, -0.2, 0.15 - (i % 3) * 0.22], [0, 0, (i < 3 ? -1 : 1) * 0.8]));
  return {
    group, height: 0.9, radius: 0.75,
    animate(an) {
      legs.forEach((l, i) => (l.rotation.x = an.state === "move" ? Math.sin(an.t * 15 + i * 2) * 0.4 : 0));
      claws.forEach((c) => (c.rotation.x = an.state === "windup" ? -1.1 : an.state === "strike" ? 0.3 : Math.sin(an.t * 2) * 0.1));
      body.rotation.z = an.state === "death" ? Math.PI * Math.min(1, an.p * 2) : 0;
    },
  };
}

export function makeCreature(def: CreatureDef): Rig {
  let rig: Rig;
  switch (def.body) {
    case "quadruped": rig = makeQuadruped(def.colors, def.features); break;
    case "spider": rig = makeSpider(def.colors); break;
    case "humanoid": rig = makeHumanoidRig(def); break;
    case "bird": rig = makeFlyer(def.colors, false); break;
    case "drake": rig = makeFlyer(def.colors, true); break;
    case "serpent": rig = makeSerpent(def.colors); break;
    case "golem": rig = makeGolem(def.colors); break;
    case "spirit": rig = makeSpirit(def.colors); break;
    case "fish": rig = makeFish(def.colors); break;
    case "crab": rig = makeCrab(def.colors); break;
  }
  // the crab animates individual leg meshes, so it keeps its parts separate
  if (def.body !== "crab" && def.body !== "humanoid") mergeRig(rig.group);
  rig.group.scale.setScalar(def.size);
  rig.height *= def.size;
  rig.radius *= def.size;
  return rig;
}
