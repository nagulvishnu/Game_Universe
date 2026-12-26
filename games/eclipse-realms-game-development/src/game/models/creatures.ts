import * as THREE from 'three';
import { Geo, addOutline, toonMat, sharedGlow } from './toon';
import { buildHumanoid, type Pose, type Rig } from './humanoid';
import type { CreatureDef } from '../data/creatures';
import type { BossDef } from '../data/bosses';

interface Ctx { mat: THREE.MeshToonMaterial; outline: boolean }
function attach(ctx: Ctx, parent: THREE.Object3D, g: Geo) {
  if (g.empty) return;
  const m = g.mesh(ctx.mat);
  if (ctx.outline) addOutline(m);
  parent.add(m);
}
const group = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
};
const glow = (parent: THREE.Object3D, g: Geo) => parent.add(g.mesh(sharedGlow, false));

function quad(ctx: Ctx, body: THREE.Group, color: number, accent: number, feature?: string) {
  const torso = group(body, 0, 0.82, 0);
  const t = new Geo().cap(color, 0.34, 0.7, { r: [Math.PI / 2, 0, 0] }).ball(color, 0.38, { p: [0, 0.03, 0.32] }).ball(accent, 0.26, { p: [0, -0.14, 0.34] });
  if (feature === 'crystals') for (let i = 0; i < 6; i++) t.cone(accent, 0.09, 0.34 + (i % 3) * 0.1, { p: [(i % 2 ? 0.12 : -0.12), 0.38, -0.45 + i * 0.17], r: [-0.4, 0, i % 2 ? -0.4 : 0.4] }, 5);
  if (feature === 'tail' || !feature) t.cone(accent, 0.1, 0.55, { p: [0, 0.18, -0.82], r: [-2.1, 0, 0] }, 6);
  attach(ctx, torso, t);
  const neck = group(torso, 0, 0.18, 0.55);
  const h = new Geo().cap(color, 0.15, 0.25, { p: [0, 0.14, 0.08], r: [0.7, 0, 0] }).ball(color, 0.25, { p: [0, 0.34, 0.24] })
    .box(color, 0.2, 0.17, 0.3, { p: [0, 0.27, 0.48] }).ball(0x1a1420, 0.055, { p: [0, 0.3, 0.64] });
  for (const sx of [-1, 1]) {
    h.cone(color, 0.08, 0.22, { p: [sx * 0.15, 0.58, 0.18], r: [0, 0, -sx * 0.35] }, 5).ball(0xffe27a, 0.04, { p: [sx * 0.13, 0.39, 0.45] });
    if (feature === 'antlers') h.cyl(accent, 0.025, 0.035, 0.55, { p: [sx * 0.22, 0.8, 0.18], r: [0, 0, -sx * 0.5] }).cyl(accent, 0.018, 0.022, 0.3, { p: [sx * 0.38, 0.95, 0.24], r: [0.6, 0, sx * 0.3] }).cyl(accent, 0.018, 0.022, 0.28, { p: [sx * 0.27, 1.05, 0.14], r: [-0.3, 0, -sx * 0.1] });
    if (feature === 'tusks') h.cone(0xf5efdc, 0.07, 0.7, { p: [sx * 0.2, 0.12, 0.64], r: [1.9, 0, sx * 0.2] }, 6);
    if (feature === 'horns') h.cone(accent, 0.08, 0.5, { p: [sx * 0.2, 0.62, 0.3], r: [0.5, 0, -sx * 0.7] }, 6);
  }
  if (feature === 'tusks') h.cyl(color, 0.07, 0.11, 0.7, { p: [0, 0.0, 0.66], r: [0.25, 0, 0] });
  attach(ctx, neck, h);
  const legs = [[-0.24, 0.4], [0.24, 0.4], [-0.24, -0.4], [0.24, -0.4]].map(([x, z]) => {
    const l = group(torso, x, -0.12, z);
    attach(ctx, l, new Geo().cap(color, 0.1, 0.42, { p: [0, -0.28, 0] }).ball(accent, 0.12, { p: [0, -0.63, 0.04], s: [1, 0.6, 1.2] }));
    return l;
  });
  let walk = 0;
  return (p: Pose) => {
    walk += p.dt * (p.speed > 0.1 ? 3 + p.speed * 1.2 : 0);
    const amp = p.speed > 0.1 ? Math.min(0.85, 0.3 + p.speed * 0.07) : 0;
    legs.forEach((l, i) => { l.rotation.x = Math.sin(walk + (i === 0 || i === 3 ? 0 : Math.PI)) * amp; });
    let neckX = Math.sin(p.t * 1.6) * 0.05, pitch = 0, y = 0.82, z = 0;
    if (p.action === 'attack') { const q = p.phase; neckX = q < 0.45 ? -0.6 * (q / 0.45) : 0.55; z = q < 0.45 ? -0.2 : Math.sin(((q - 0.45) / 0.55) * Math.PI) * 0.7; pitch = q < 0.45 ? -0.2 : 0.1; }
    if (p.action === 'telegraph') { pitch = -0.45; neckX = -0.4; legs[0].rotation.x = -1.2; legs[1].rotation.x = -1.2; y = 1; }
    if (p.action === 'feed') neckX = 1.05 + Math.sin(p.t * 7) * 0.08;
    if (p.action === 'sleep') { y = 0.34; neckX = 0.8; legs.forEach((l, i) => { l.rotation.x = i < 2 ? -1.5 : 1.5; }); }
    if (p.action === 'stagger' || p.action === 'hit') { pitch = -0.25; neckX = -0.5; }
    body.rotation.z += ((p.action === 'dead' ? 1.5 : 0) - body.rotation.z) * Math.min(1, p.dt * 8);
    if (p.action === 'dead') y = 0.4;
    neck.rotation.x += (neckX - neck.rotation.x) * Math.min(1, p.dt * 12);
    torso.rotation.x += (pitch - torso.rotation.x) * Math.min(1, p.dt * 10);
    torso.position.y = y + (p.speed > 0.1 ? Math.abs(Math.cos(walk)) * 0.07 : Math.sin(p.t * 2) * 0.01);
    torso.position.z = z;
  };
}

function spider(ctx: Ctx, body: THREE.Group, color: number, accent: number, shell: boolean) {
  const core = group(body, 0, 0.55, 0);
  const t = new Geo().ball(color, shell ? 0.55 : 0.42, { p: [0, 0.05, -0.35], s: shell ? [1.3, 0.55, 1.1] : [1, 0.85, 1.15] }, 12)
    .ball(color, 0.3, { p: [0, 0, 0.18] }).ball(accent, 0.14, { p: [0, shell ? 0.34 : 0.4, -0.4], s: [1, 0.3, 1.6] });
  for (const sx of [-1, 1]) {
    t.ball(accent, 0.06, { p: [sx * 0.11, 0.12, 0.43] });
    if (shell) t.cap(accent, 0.12, 0.3, { p: [sx * 0.42, 0, 0.55], r: [1.4, 0, -sx * 0.4] }).cone(color, 0.1, 0.35, { p: [sx * 0.55, 0.06, 0.88], r: [1.5, 0, sx * 0.3] }, 5);
    else t.cone(0xf0eadc, 0.04, 0.22, { p: [sx * 0.09, -0.14, 0.45], r: [2.7, 0, 0] }, 5);
  }
  attach(ctx, core, t);
  const legs: THREE.Group[] = [];
  for (let i = 0; i < 8; i++) {
    const sx = i < 4 ? -1 : 1, j = i % 4;
    const l = group(core, sx * 0.22, 0, 0.25 - j * 0.19);
    l.rotation.y = sx * (-0.55 + j * 0.36);
    attach(ctx, l, new Geo().cyl(color, 0.05, 0.06, 0.55, { p: [sx * 0.24, 0.16, 0], r: [0, 0, -sx * 0.95] }).cyl(color, 0.02, 0.045, 0.82, { p: [sx * 0.6, -0.07, 0], r: [0, 0, sx * 0.45] }));
    legs.push(l);
  }
  let walk = 0;
  return (p: Pose) => {
    walk += p.dt * p.speed * 3.5;
    legs.forEach((l, i) => { l.rotation.z = p.speed > 0.1 ? Math.sin(walk + i * 1.7) * 0.25 : Math.sin(p.t * 2 + i) * 0.03; });
    const q = p.phase;
    core.rotation.x = p.action === 'telegraph' ? -0.5 : p.action === 'attack' ? (q < 0.45 ? -0.5 : 0.3) : 0;
    core.position.z = p.action === 'attack' && q > 0.45 ? Math.sin((q - 0.45) * 5.7) * 0.5 : 0;
    core.position.y = p.action === 'sleep' || p.action === 'dead' ? 0.3 : 0.55;
    body.rotation.z = p.action === 'dead' ? Math.min(Math.PI, body.rotation.z + p.dt * 10) : 0;
  };
}

function bird(ctx: Ctx, body: THREE.Group, color: number, accent: number) {
  const core = group(body, 0, 1.4, 0);
  attach(ctx, core, new Geo().ball(color, 0.3, { s: [0.85, 0.8, 1.4] }).ball(color, 0.19, { p: [0, 0.22, 0.36] }).cone(accent, 0.07, 0.24, { p: [0, 0.2, 0.62], r: [Math.PI / 2, 0, 0] }, 5)
    .ball(0x151020, 0.035, { p: [0.11, 0.27, 0.48] }).ball(0x151020, 0.035, { p: [-0.11, 0.27, 0.48] }).cone(accent, 0.2, 0.55, { p: [0, 0.03, -0.6], r: [-1.7, 0, 0], s: [1, 1, 0.25] }, 5));
  const wings = [-1, 1].map((sx) => {
    const w = group(core, sx * 0.2, 0.08, 0.05);
    attach(ctx, w, new Geo().box(color, 0.62, 0.05, 0.38, { p: [sx * 0.3, 0, 0] }).cone(accent, 0.2, 0.6, { p: [sx * 0.85, 0, -0.04], r: [0, 0, -sx * Math.PI / 2], s: [0.2, 1, 1] }, 4));
    return w;
  });
  let flap = 0;
  return (p: Pose) => {
    flap += p.dt * (p.speed > 0.2 ? 11 : p.action === 'sleep' || p.action === 'feed' ? 0 : 6);
    const f = p.action === 'dead' || p.action === 'sleep' ? -1.2 : Math.sin(flap) * 0.7;
    wings[0].rotation.z = -f; wings[1].rotation.z = f;
    const grounded = p.action === 'feed' || p.action === 'sleep' || p.action === 'dead' || p.action === 'stagger';
    const ty = grounded ? 0.3 : p.action === 'attack' ? 0.8 : 1.6 + Math.sin(p.t * 3) * 0.15;
    core.position.y += (ty - core.position.y) * Math.min(1, p.dt * 5);
    core.rotation.x = p.action === 'attack' ? Math.sin(p.phase * Math.PI) * 0.8 : p.action === 'feed' ? 0.5 : 0;
  };
}

function fish(ctx: Ctx, body: THREE.Group, color: number, accent: number) {
  const core = group(body, 0, 0, 0);
  attach(ctx, core, new Geo().ball(color, 0.3, { s: [0.55, 0.8, 1.7] }).ball(accent, 0.16, { p: [0, -0.1, 0.15], s: [0.7, 0.6, 2] }).cone(accent, 0.18, 0.35, { p: [0, 0.3, 0], s: [0.15, 1, 1] }, 4)
    .ball(0xfff6a8, 0.045, { p: [0.13, 0.06, 0.38] }).ball(0xfff6a8, 0.045, { p: [-0.13, 0.06, 0.38] }));
  const tail = group(core, 0, 0, -0.45);
  attach(ctx, tail, new Geo().cone(color, 0.14, 0.4, { p: [0, 0, -0.14], r: [-Math.PI / 2, 0, 0] }, 6).cone(accent, 0.26, 0.3, { p: [0, 0, -0.42], r: [Math.PI / 2, 0, 0], s: [0.12, 1, 1] }, 4));
  return (p: Pose) => {
    tail.rotation.y = Math.sin(p.t * (5 + p.speed * 2)) * 0.6;
    core.rotation.y = -tail.rotation.y * 0.2;
    core.position.z = p.action === 'attack' ? Math.sin(p.phase * Math.PI) * 0.6 : 0;
    body.rotation.z = p.action === 'dead' ? Math.PI : 0;
  };
}

function wisp(ctx: Ctx, body: THREE.Group, color: number, accent: number) {
  const core = group(body, 0, 1.3, 0);
  attach(ctx, core, new Geo().gem(accent, 0.34, { s: [1, 1.35, 1] }).cone(accent, 0.24, 0.6, { p: [0, -0.55, 0], r: [Math.PI, 0, 0] }, 6));
  glow(core, new Geo().ball(color, 0.16, { p: [0, 0.05, 0.22] }).ball(0xffffff, 0.04, { p: [0.08, 0.12, 0.36] }).ball(0xffffff, 0.04, { p: [-0.08, 0.12, 0.36] }));
  const ring = group(core);
  const r = new Geo();
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; r.gem(color, 0.13, { p: [Math.cos(a) * 0.62, Math.sin(a * 2) * 0.2, Math.sin(a) * 0.62], s: [0.6, 1.5, 0.6] }); }
  attach(ctx, ring, r);
  return (p: Pose) => {
    ring.rotation.y = p.t * (p.action === 'telegraph' ? 9 : 2);
    const s = p.action === 'telegraph' ? 1.3 : p.action === 'attack' ? 1.5 - p.phase * 0.5 : p.action === 'dead' ? Math.max(0.05, 1 - p.phase) : 1;
    core.scale.setScalar(s);
    core.position.y = 1.3 + Math.sin(p.t * 2.4) * 0.14;
  };
}

function golem(ctx: Ctx, body: THREE.Group, color: number, accent: number, lamp = false) {
  const torso = group(body, 0, 1.05, 0);
  attach(ctx, torso, new Geo().rock(color, 0.55, { p: [0, 0.35, 0], s: [1.2, 1, 0.85] }).rock(color, 0.34, { p: [0, -0.1, 0] }).rock(color, 0.24, { p: [-0.55, 0.72, 0] }).rock(color, 0.24, { p: [0.55, 0.72, 0] }));
  const head = group(torso, 0, 0.92, 0.1);
  attach(ctx, head, new Geo().rock(color, 0.26));
  glow(head, new Geo().box(accent, 0.09, 0.05, 0.04, { p: [-0.09, 0.02, 0.22] }).box(accent, 0.09, 0.05, 0.04, { p: [0.09, 0.02, 0.22] }));
  const core = group(torso, 0, 0.34, 0.46);
  glow(core, new Geo().gem(lamp ? 0xfff3a0 : accent, 0.19));
  const arms = [-1, 1].map((sx) => {
    const a = group(torso, sx * 0.72, 0.62, 0);
    attach(ctx, a, new Geo().rock(color, 0.22, { p: [sx * 0.05, -0.28, 0], s: [1, 1.4, 1] }).rock(color, 0.3, { p: [sx * 0.08, -0.8, 0.05], s: [1, 1.3, 1] }).gem(accent, 0.1, { p: [sx * 0.34, -0.75, 0] }));
    return a;
  });
  const legs = [-1, 1].map((sx) => {
    const l = group(body, sx * 0.3, 0.85, 0);
    attach(ctx, l, new Geo().rock(color, 0.24, { p: [0, -0.25, 0], s: [1, 1.3, 1] }).rock(color, 0.24, { p: [0, -0.68, 0.06], s: [1.1, 0.85, 1.3] }));
    return l;
  });
  let walk = 0;
  const animate = (p: Pose) => {
    walk += p.dt * (p.speed > 0.1 ? 2 + p.speed * 0.7 : 0);
    const amp = p.speed > 0.1 ? 0.5 : 0;
    legs[0].rotation.x = Math.sin(walk) * amp; legs[1].rotation.x = -Math.sin(walk) * amp;
    let ax = -Math.sin(walk) * amp * 0.6, tx = 0, ty = 1.05;
    const q = p.phase;
    if (p.action === 'telegraph') { ax = -2.8; tx = -0.25; }
    if (p.action === 'attack') { ax = q < 0.45 ? -2.8 : -0.5; tx = q < 0.45 ? -0.25 : 0.55; }
    if (p.action === 'stagger') { tx = 0.7; ty = 0.75; ax = -0.3; }
    if (p.action === 'sleep' || p.action === 'dead') { tx = 0.9; ty = 0.55; ax = 0; }
    const k = Math.min(1, p.dt * (p.action === 'attack' ? 22 : 8));
    arms.forEach((a, i) => { a.rotation.x += ((p.action === 'idle' ? (i ? -ax : ax) : ax) - a.rotation.x) * k; });
    torso.rotation.x += (tx - torso.rotation.x) * k;
    torso.position.y += (ty - torso.position.y) * k;
  };
  return { animate, core, torso, head };
}

export function buildCreature(def: CreatureDef, rare = false): Rig {
  if (def.body === 'biped') {
    const goblin = def.id === 'goblin';
    const knight = def.id === 'darkknight' || def.id === 'voidknight';
    const rig = buildHumanoid({
      skin: rare ? 0xffd966 : def.color, hair: def.accent, tunic: knight ? def.color : def.accent, pants: 0x3b2f3c, accent: knight ? def.accent : 0x6b4a2f,
      eyes: def.corrupted ? 0xc05bff : 0xffe066, style: goblin ? 'goblin' : knight ? 'knight' : 'npc', outline: def.temper === 'elite',
    }, def.size * (rare ? 1.2 : 1));
    if (def.feature === 'sword') rig.setWeapon?.(knight ? 'greatsword' : 'sword');
    return rig;
  }
  const mat = toonMat();
  const ctx: Ctx = { mat, outline: def.temper === 'elite' };
  const root = new THREE.Group();
  const body = group(root);
  const color = rare ? 0xffd24a : def.color;
  let animate: (p: Pose) => void;
  if (def.body === 'quad') animate = quad(ctx, body, color, def.accent, def.feature);
  else if (def.body === 'spider') animate = spider(ctx, body, color, def.accent, def.feature === 'shell');
  else if (def.body === 'bird') animate = bird(ctx, body, color, def.accent);
  else if (def.body === 'fish') animate = fish(ctx, body, color, def.accent);
  else if (def.body === 'wisp') animate = wisp(ctx, body, color, def.accent);
  else animate = golem(ctx, body, color, def.accent).animate;
  root.scale.setScalar(def.size * (rare ? 1.2 : 1));
  return { root, mat, animate };
}

export function buildBoss(def: BossDef): Rig {
  if (def.model === 'reaper' || def.model === 'seraph' || def.model === 'giant') {
    const seraph = def.model === 'seraph', giant = def.model === 'giant';
    const rig = buildHumanoid({
      skin: seraph ? 0xfbe9d8 : giant ? 0x9fc9e8 : 0x6a5a80, hair: seraph ? 0xffe9a0 : 0xf0f8ff, tunic: def.color, pants: def.color, accent: def.accent,
      eyes: def.accent, style: seraph ? 'seraph' : giant ? 'giant' : 'reaper', outline: true,
    }, def.size);
    if (def.model === 'reaper') {
      rig.setWeapon?.('spear');
      const blade = new Geo().add(new THREE.TorusGeometry(0.75, 0.07, 4, 16, Math.PI * 0.75), def.accent, { p: [0, -0.72, 1.55], r: [0, Math.PI / 2, 0.4], s: [1, 1, 0.3] });
      rig.handR.add(blade.mesh(sharedGlow, false));
    } else rig.setWeapon?.(seraph ? 'staff' : 'greatsword');
    let wings: THREE.Group[] = [];
    let halo: THREE.Object3D | undefined;
    if (seraph) {
      wings = [0, 1, 2].flatMap((i) => [-1, 1].map((sx) => {
        const w = group(rig.torso, sx * 0.14, 0.45 - i * 0.18, -0.18);
        const g = new Geo();
        for (let f = 0; f < 5; f++) g.cone(f % 2 ? def.accent : def.color, 0.11, 1.15 - f * 0.1, { p: [sx * (0.45 + f * 0.12), 0.18 - f * 0.14, -f * 0.02], r: [0, 0, -sx * (1.25 + f * 0.22)], s: [1, 1, 0.18] }, 4);
        w.add(g.mesh(rig.mat));
        w.userData = { sx, i };
        return w;
      }));
      halo = new Geo().torus(def.accent, 0.34, 0.03, { r: [Math.PI / 2.4, 0, 0] }).torus(0xffffff, 0.23, 0.015, { r: [Math.PI / 2.4, 0, 0] }).mesh(sharedGlow, false);
      halo.position.set(0, 0.42, -0.05);
      rig.head.add(halo);
    }
    const coreM = new Geo().gem(def.accent, giant ? 0.09 : 0.075).mesh(sharedGlow, false);
    coreM.position.set(0, giant ? 0.45 : 0.3, 0.22);
    (giant ? rig.head : rig.torso).add(coreM);
    const base = rig.animate;
    return {
      root: rig.root, mat: rig.mat, core: coreM,
      animate(p: Pose) {
        base(p);
        if (!giant) rig.root.children[0].position.y += 0.35 + Math.sin(p.t * 1.8) * 0.12;
        for (const w of wings) w.rotation.y = w.userData.sx * (Math.sin(p.t * 2.2 + w.userData.i * 0.6) * 0.3 + 0.15);
        coreM.rotation.y = p.t * 2;
        if (halo) halo.rotation.y = p.t;
      },
    };
  }

  const mat = toonMat();
  const ctx: Ctx = { mat, outline: true };
  const root = new THREE.Group();
  const body = group(root);
  let animate: (p: Pose) => void;
  let core: THREE.Object3D | undefined;

  if (def.model === 'titan' || def.model === 'colossus') {
    const g = golem(ctx, body, def.color, def.accent, def.model === 'colossus');
    core = g.core;
    core.scale.setScalar(1.3);
    const d = new Geo();
    if (def.model === 'titan') {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        d.cyl(0x4f3522, 0.04, 0.09, 0.8, { p: [Math.cos(a) * 0.26, 0.35, Math.sin(a) * 0.26], r: [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6] });
        d.ball(i % 3 ? 0x3f8f45 : 0x7a3fa0, 0.24, { p: [Math.cos(a) * 0.55, 0.72 + (i % 2) * 0.16, Math.sin(a) * 0.55] }, 7);
      }
    } else {
      d.cyl(0xd9d2c0, 0.2, 0.28, 0.6, { p: [0, 0.4, 0] }).cone(0x8a3b2e, 0.26, 0.3, { p: [0, 0.85, 0] });
    }
    attach(ctx, g.head, d);
    animate = g.animate;
  } else if (def.model === 'serpent' || def.model === 'wyrm') {
    const segs: THREE.Group[] = [];
    for (let i = 0; i < 12; i++) {
      const s = group(body);
      const r = 0.44 * (1 - i * 0.058);
      attach(ctx, s, new Geo().ball(def.color, r, { s: [1, 1, 1.35] }).ball(def.accent, r * 0.6, { p: [0, -r * 0.55, 0], s: [1, 0.6, 1.4] }).cone(def.accent, r * 0.35, r * 1.3, { p: [0, r * 1.15, 0], r: [-0.5, 0, 0], s: [0.3, 1, 1] }, 4));
      segs.push(s);
    }
    const head = group(body);
    const h = new Geo().ball(def.color, 0.5, { s: [1, 0.85, 1.25] }).box(def.color, 0.46, 0.2, 0.7, { p: [0, 0.02, 0.6] });
    for (const sx of [-1, 1]) {
      h.cone(def.accent, 0.11, 0.8, { p: [sx * 0.34, 0.42, -0.25], r: [-0.9, 0, -sx * 0.5] }, 5).cone(def.accent, 0.22, 0.7, { p: [sx * 0.55, -0.05, -0.15], r: [0, 0, -sx * 1.8], s: [1, 1, 0.15] }, 5);
      for (let k = 0; k < 3; k++) h.cone(0xfaf6ea, 0.04, 0.18, { p: [sx * 0.19, -0.14, 0.45 + k * 0.18], r: [Math.PI, 0, 0] }, 4);
    }
    attach(ctx, head, h);
    const jaw = group(head, 0, -0.2, 0.15);
    attach(ctx, jaw, new Geo().box(def.accent, 0.38, 0.1, 0.7, { p: [0, -0.06, 0.35] }));
    glow(head, new Geo().ball(0xfff27a, 0.085, { p: [0.28, 0.2, 0.4] }).ball(0xfff27a, 0.085, { p: [-0.28, 0.2, 0.4] }));
    core = group(head, 0, -0.34, -0.05);
    glow(core, new Geo().gem(def.accent, 0.2));
    animate = (p) => {
      const speed = p.action === 'idle' ? 2 : 4;
      const strike = p.action === 'attack' ? Math.sin(p.phase * Math.PI) : 0;
      const rear = p.action === 'telegraph' ? 0.5 : 0;
      const low = p.action === 'stagger' || p.action === 'dead';
      head.position.set(Math.sin(p.t * speed * 0.6) * 0.25, low ? 0.45 : 2.05 + rear - strike * 0.9 + Math.sin(p.t * 1.7) * 0.1, 0.55 - rear * 0.7 + strike * 1.1);
      head.rotation.x = rear * -0.7 + strike * 0.4;
      jaw.rotation.x = p.action === 'attack' || p.action === 'telegraph' ? 0.6 : 0.08;
      segs.forEach((s, i) => {
        const u = (i + 1) / 12;
        s.position.set(Math.sin(p.t * speed - i * 0.6) * u * 0.9, low ? 0.35 : Math.max(0.2, 1.85 * (1 - u * 2.2)), 0.2 - i * 0.42);
      });
    };
  } else if (def.model === 'devourer') {
    const orb = group(body, 0, 1.9, 0);
    attach(ctx, orb, new Geo().add(new THREE.IcosahedronGeometry(0.95, 1), def.color).torus(def.accent, 0.99, 0.035, { r: [1.2, 0.3, 0] }));
    const eye = group(orb, 0, 0.05, 0.86);
    glow(eye, new Geo().ball(def.accent, 0.36, { s: [1.25, 1, 0.55] }).ball(0x14000a, 0.13, { p: [0, 0, 0.18], s: [0.45, 1.5, 0.5] }));
    core = eye;
    const crown = group(orb);
    const cg = new Geo();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      cg.gem([0xff6a22, 0x7fdcff, 0xc9a2ff, 0x7dffb0, 0x8a3ffc, 0xffe58a, 0x4ab0ff][i], 0.2, { p: [Math.cos(a) * 1.6, 0.65, Math.sin(a) * 1.6], s: [0.7, 1.8, 0.7] });
    }
    glow(crown, cg);
    const tentacles: THREE.Group[][] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      let parent: THREE.Object3D = group(orb, Math.cos(a) * 0.55, -0.55, Math.sin(a) * 0.55);
      parent.rotation.y = -a;
      const chain: THREE.Group[] = [];
      for (let j = 0; j < 4; j++) {
        const g = group(parent, j ? 0.42 : 0, j ? -0.22 : 0, 0);
        attach({ mat, outline: false }, g, new Geo().cap(j % 2 ? def.color : 0x2b1244, 0.15 - j * 0.03, 0.4, { p: [0.21, -0.11, 0], r: [0, 0, 1.1] }));
        chain.push(g);
        parent = g;
      }
      tentacles.push(chain);
    }
    animate = (p) => {
      crown.rotation.y = p.t * (p.action === 'telegraph' ? 3 : 0.6);
      const low = p.action === 'stagger' || p.action === 'dead';
      orb.position.y += ((low ? 1.0 : 1.9 + Math.sin(p.t * 1.2) * 0.2) - orb.position.y) * Math.min(1, p.dt * 4);
      orb.position.z = p.action === 'attack' ? Math.sin(p.phase * Math.PI) * 0.6 : 0;
      tentacles.forEach((c, i) => c.forEach((g, j) => { g.rotation.z = Math.sin(p.t * 2 + i + j * 0.8) * 0.3 + (p.action === 'telegraph' ? 0.45 : p.action === 'attack' ? -0.25 : -0.05); }));
      eye.scale.y = p.action === 'stagger' ? 1.4 : 1;
    };
  } else if (def.model === 'roc') {
    const b = bird(ctx, body, def.color, def.accent);
    core = group(body, 0, 1.4, 0.45);
    glow(core, new Geo().gem(def.accent, 0.13));
    animate = (p) => { b(p); core!.position.y = body.children[0].position.y - 0.05; };
  } else {
    // dragon, behemoth, stag share the quadruped base with extras
    const feature = def.model === 'stag' ? 'antlers' : def.model === 'behemoth' ? 'crystals' : 'horns';
    const q = quad(ctx, body, def.color, def.accent, feature);
    const torso = body.children[0] as THREE.Group;
    const wings: THREE.Group[] = [];
    if (def.model === 'dragon') {
      for (const sx of [-1, 1]) {
        const w = group(torso, sx * 0.25, 0.3, 0.15);
        attach(ctx, w, new Geo().cyl(def.color, 0.03, 0.07, 1.4, { p: [sx * 0.66, 0.2, 0], r: [0, 0, -sx * 1.25] })
          .box(def.accent, 1.25, 0.03, 0.75, { p: [sx * 0.68, 0.13, -0.36], r: [0, 0, sx * 0.3] }).cone(def.accent, 0.38, 0.9, { p: [sx * 1.6, 0.42, -0.3], r: [0, 0, -sx * 1.2], s: [1, 1, 0.06] }, 4));
        wings.push(w);
      }
      const tail = new Geo();
      for (let i = 0; i < 6; i++) tail.ball(def.color, 0.22 - i * 0.028, { p: [0, -0.02 - i * 0.03, -0.75 - i * 0.26], s: [1, 1, 1.4] });
      tail.cone(def.accent, 0.14, 0.36, { p: [0, -0.2, -2.35], r: [-Math.PI / 2, 0, 0], s: [1, 1, 0.3] }, 4);
      attach(ctx, torso, tail);
    }
    core = group(torso, 0, def.model === 'dragon' ? 0.1 : 0.42, def.model === 'dragon' ? 0.72 : 0.1);
    glow(core, new Geo().gem(def.accent, 0.15));
    animate = (p) => {
      q(p);
      wings.forEach((w, i) => {
        const sx = i ? 1 : -1;
        const fly = p.speed > 8 || p.action === 'jump';
        w.rotation.z = sx * (fly ? Math.sin(p.t * 6) * 0.8 : p.action === 'telegraph' ? 0.7 : p.action === 'stagger' || p.action === 'dead' ? -0.5 : 0.15 + Math.sin(p.t * 1.6) * 0.08);
      });
    };
  }
  root.scale.setScalar(def.size);
  return { root, mat, animate, core };
}

export function buildMount(): Rig {
  const mat = toonMat();
  const root = new THREE.Group();
  const body = group(root);
  const q = quad({ mat, outline: true }, body, 0xf1e4c8, 0x5ab9c9, 'horns');
  root.scale.setScalar(1.25);
  return { root, mat, animate: q };
}
