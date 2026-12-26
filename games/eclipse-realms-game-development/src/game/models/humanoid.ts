import * as THREE from 'three';
import { Geo, addOutline, toonMat, sharedGlow } from './toon';
import type { Anim } from '../data/combat';
import type { WeaponId } from '../types';

export interface Pose {
  t: number;
  dt: number;
  speed: number; // metres per second
  action: 'idle' | 'attack' | 'dodge' | 'jump' | 'swim' | 'climb' | 'ride' | 'hit' | 'dead' | 'guard' | 'telegraph' | 'sleep' | 'feed' | 'stagger';
  anim?: Anim;
  phase: number;
}

export interface Rig {
  root: THREE.Group;
  mat: THREE.MeshToonMaterial;
  animate(p: Pose): void;
  core?: THREE.Object3D;
  setWeapon?(w: WeaponId): void;
}

export interface HumanoidLook {
  skin: number;
  hair: number;
  tunic: number;
  pants: number;
  accent: number;
  eyes?: number;
  style?: 'hero' | 'npc' | 'robe' | 'knight' | 'goblin' | 'reaper' | 'seraph' | 'giant';
  outline?: boolean;
}

export function buildWeapon(w: WeaponId, color: number, mat: THREE.Material): { right: THREE.Group; left: THREE.Group; tip: number } {
  const right = new THREE.Group(), left = new THREE.Group();
  const g = new Geo(), gl = new Geo();
  const steel = 0xdfe7f2, dark = 0x3a2c24, gold = 0xd9a93f;
  let tip = 1.1;
  if (w === 'sword') {
    g.box(steel, 0.035, 0.12, 0.95, { p: [0, 0, 0.62] }).cone(steel, 0.075, 0.2, { p: [0, 0, 1.18], r: [Math.PI / 2, 0, 0], s: [0.3, 1, 1] }, 4)
      .box(color, 0.045, 0.02, 0.85, { p: [0, 0, 0.6] }).box(gold, 0.08, 0.36, 0.07, { p: [0, 0, 0.12] }).cyl(dark, 0.03, 0.03, 0.22, { r: [Math.PI / 2, 0, 0] });
    tip = 1.25;
  } else if (w === 'daggers') {
    for (const b of [g, gl]) b.box(steel, 0.03, 0.08, 0.42, { p: [0, 0, 0.32] }).cone(color, 0.05, 0.14, { p: [0, 0, 0.6], r: [Math.PI / 2, 0, 0] }, 4).box(dark, 0.06, 0.18, 0.05, { p: [0, 0, 0.08] });
    tip = 0.65;
  } else if (w === 'greatsword') {
    g.box(steel, 0.06, 0.34, 1.45, { p: [0, 0, 0.98] }).cone(steel, 0.21, 0.34, { p: [0, 0, 1.86], r: [Math.PI / 2, 0, 0], s: [0.22, 1, 1] }, 4)
      .box(color, 0.075, 0.07, 1.2, { p: [0, 0, 0.95] }).box(gold, 0.12, 0.55, 0.1, { p: [0, 0, 0.22] }).cyl(dark, 0.04, 0.04, 0.45, { r: [Math.PI / 2, 0, 0] });
    tip = 2;
  } else if (w === 'spear') {
    g.cyl(dark, 0.03, 0.03, 2.3, { p: [0, 0, 0.5], r: [Math.PI / 2, 0, 0] }).cone(steel, 0.09, 0.42, { p: [0, 0, 1.85], r: [Math.PI / 2, 0, 0], s: [0.45, 1, 1] }, 4)
      .gem(color, 0.09, { p: [0, 0, 1.6] }).torus(gold, 0.05, 0.02, { p: [0, 0, 1.55] });
    tip = 2.05;
  } else if (w === 'bow') {
    gl.add(new THREE.TorusGeometry(0.62, 0.028, 6, 20, Math.PI * 0.85), color, { r: [0, Math.PI / 2, -Math.PI * 0.425], p: [0, 0, -0.45] })
      .box(0xf4f4f4, 0.006, 1.2, 0.006, { p: [0, 0, -0.29] }).cyl(dark, 0.04, 0.04, 0.18, { p: [0, 0, 0.17] });
    g.cyl(dark, 0.008, 0.008, 0.8, { p: [0, 0, 0.3], r: [Math.PI / 2, 0, 0] }).cone(steel, 0.03, 0.1, { p: [0, 0, 0.74], r: [Math.PI / 2, 0, 0] }, 4);
    tip = 0.6;
  } else if (w === 'pistols') {
    for (const b of [g, gl]) b.box(dark, 0.07, 0.09, 0.34, { p: [0, 0.04, 0.2] }).cyl(steel, 0.025, 0.025, 0.2, { p: [0, 0.06, 0.45], r: [Math.PI / 2, 0, 0] }).box(gold, 0.085, 0.03, 0.2, { p: [0, 0.09, 0.2] }).gem(color, 0.04, { p: [0, 0.04, 0.3] });
    tip = 0.55;
  } else {
    g.cyl(0x6b4a2f, 0.03, 0.04, 1.7, { p: [0, 0, 0.35], r: [Math.PI / 2, 0, 0] }).torus(gold, 0.15, 0.025, { p: [0, 0, 1.28], r: [0, Math.PI / 2, 0] });
    const orb = new Geo().gem(color, 0.11, { p: [0, 0, 1.28] }).mesh(sharedGlow, false);
    right.add(orb);
    tip = 1.3;
  }
  if (!g.empty) right.add(g.mesh(mat));
  if (!gl.empty) left.add(gl.mesh(mat));
  return { right, left, tip };
}

export function buildHumanoid(look: HumanoidLook, scale = 1): Rig & { handR: THREE.Group; handL: THREE.Group; torso: THREE.Group; head: THREE.Group } {
  const mat = toonMat();
  const style = look.style ?? 'npc';
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const hips = new THREE.Group(); hips.position.y = 0.92; body.add(hips);
  const torso = new THREE.Group(); hips.add(torso);
  const head = new THREE.Group(); head.position.y = 0.66; torso.add(head);
  const outline = look.outline ?? false;
  const attach = (parent: THREE.Object3D, g: Geo) => { if (g.empty) return; const m = g.mesh(mat); if (outline) addOutline(m); parent.add(m); };
  const bulk = style === 'giant' || style === 'knight' ? 1.3 : 1;

  const t = new Geo();
  t.cyl(look.tunic, 0.24 * bulk, 0.17, 0.52, { p: [0, 0.27, 0], s: [1.12, 1, 0.75] }, 10)
    .cyl(look.pants, 0.17, 0.19, 0.18, { p: [0, 0, 0], s: [1.1, 1, 0.8] })
    .cyl(look.accent, 0.185, 0.185, 0.07, { p: [0, 0.08, 0], s: [1.14, 1, 0.82] })
    .cyl(look.skin, 0.06, 0.07, 0.1, { p: [0, 0.56, 0] });
  if (style === 'hero') {
    t.box(look.accent, 0.1, 0.46, 0.02, { p: [0, 0.3, 0.175] }).gem(0x7ff6ff, 0.055, { p: [0, 0.42, 0.19] })
      .cyl(0x23386e, 0.2, 0.33, 0.95, { p: [0, 0.02, -0.19], r: [0.17, 0, 0], s: [1.05, 1, 0.16] }, 10)
      .box(look.accent, 0.66, 0.045, 0.05, { p: [0, -0.46, -0.275], r: [0.17, 0, 0] })
      .gem(look.accent, 0.08, { p: [0, 0.2, -0.26], s: [1, 1.6, 0.25] })
      .torus(0xb8324a, 0.12, 0.05, { p: [0, 0.52, 0], r: [Math.PI / 2, 0, 0] });
  }
  if (style === 'robe' || style === 'reaper' || style === 'seraph') t.cone(look.tunic, 0.42, 0.95, { p: [0, -0.4, 0] }, 10).torus(look.accent, 0.4, 0.025, { p: [0, -0.84, 0], r: [Math.PI / 2, 0, 0] });
  if (style === 'knight' || style === 'giant') {
    for (const sx of [-1, 1]) t.ball(look.accent, 0.17, { p: [sx * 0.34, 0.5, 0], s: [1.1, 0.75, 1] }).cone(look.accent, 0.06, 0.22, { p: [sx * 0.42, 0.66, 0], r: [0, 0, -sx * 0.6] }, 5);
  }
  attach(torso, t);

  const h = new Geo();
  h.ball(look.skin, 0.17, { p: [0, 0.08, 0], s: [1, 1.08, 1] }, 14);
  const eye = look.eyes ?? 0x2b2350;
  for (const sx of [-1, 1]) h.ball(0xffffff, 0.036, { p: [sx * 0.062, 0.09, 0.148], s: [1, 1.3, 0.5] }).ball(eye, 0.026, { p: [sx * 0.06, 0.085, 0.165], s: [1, 1.35, 0.4] });
  if (style === 'goblin') {
    for (const sx of [-1, 1]) h.cone(look.skin, 0.05, 0.3, { p: [sx * 0.23, 0.12, 0], r: [0, 0, -sx * 1.35] }, 5);
    h.cone(look.skin, 0.035, 0.12, { p: [0, 0.05, 0.19], r: [Math.PI / 2, 0, 0] }, 5);
  } else if (style === 'knight' || style === 'reaper') {
    h.ball(look.tunic, 0.19, { p: [0, 0.14, -0.015], s: [1.05, 0.9, 1.1] }).box(look.eyes ?? 0xb04bff, 0.2, 0.025, 0.02, { p: [0, 0.085, 0.175] });
    for (const sx of [-1, 1]) h.cone(look.accent, 0.045, 0.32, { p: [sx * 0.15, 0.32, 0], r: [-0.3, 0, -sx * 0.6] }, 5);
  } else {
    h.add(new THREE.SphereGeometry(0.19, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), look.hair, { p: [0, 0.11, -0.012], r: [-0.3, 0, 0] });
    // anime spikes and fringe
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 1.5 + Math.PI * 0.75;
      h.cone(look.hair, 0.075, 0.26, { p: [Math.sin(a) * 0.14, 0.07, Math.cos(a) * 0.14], r: [Math.cos(a) * -2.7, 0, Math.sin(a) * 2.7] }, 5);
    }
    for (const sx of [-0.09, 0, 0.09]) h.cone(look.hair, 0.055, 0.15, { p: [sx, 0.2, 0.14], r: [2.6, 0, sx * 2] }, 4);
    if (style === 'hero') h.cone(look.hair, 0.09, 0.5, { p: [0, 0.0, -0.24], r: [-2.6, 0, 0] }, 6);
  }
  if (style === 'giant') for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; h.cone(look.accent, 0.05, 0.28, { p: [Math.sin(a) * 0.15, 0.32, Math.cos(a) * 0.15] }, 4); }
  if (style === 'giant') h.cone(0xf2fbff, 0.13, 0.35, { p: [0, -0.1, 0.11], r: [Math.PI - 0.25, 0, 0] }, 6);
  attach(head, h);

  const mkArm = (sx: number) => {
    const upper = new THREE.Group(); upper.position.set(sx * 0.3 * bulk, 0.46, 0); torso.add(upper);
    const fore = new THREE.Group(); fore.position.y = -0.3; upper.add(fore);
    const hand = new THREE.Group(); hand.position.y = -0.3; fore.add(hand);
    attach(upper, new Geo().cap(look.tunic, 0.068 * bulk, 0.2, { p: [0, -0.13, 0] }).ball(look.tunic, 0.09 * bulk));
    attach(fore, new Geo().cap(look.skin, 0.055 * bulk, 0.18, { p: [0, -0.13, 0] }).cyl(look.accent, 0.075 * bulk, 0.062 * bulk, 0.17, { p: [0, -0.2, 0] }).ball(look.skin, 0.062 * bulk, { p: [0, -0.31, 0] }));
    return { upper, fore, hand };
  };
  const mkLeg = (sx: number) => {
    const thigh = new THREE.Group(); thigh.position.set(sx * 0.11 * bulk, -0.03, 0); hips.add(thigh);
    const shin = new THREE.Group(); shin.position.y = -0.44; thigh.add(shin);
    attach(thigh, new Geo().cap(look.pants, 0.085 * bulk, 0.3, { p: [0, -0.2, 0] }));
    attach(shin, new Geo().cap(look.pants, 0.07 * bulk, 0.26, { p: [0, -0.16, 0] }).cyl(look.accent, 0.092, 0.08, 0.22, { p: [0, -0.31, 0] }).box(0x2a2230, 0.14, 0.1, 0.25, { p: [0, -0.43, 0.045] }));
    return { thigh, shin };
  };
  const armR = mkArm(-1), armL = mkArm(1), legR = mkLeg(-1), legL = mkLeg(1);
  root.scale.setScalar(scale);

  let weapon: WeaponId | null = null;
  let wg: { right: THREE.Group; left: THREE.Group } | null = null;
  let walk = 0;

  const animate = (p: Pose) => {
    const k = Math.min(1, p.dt * (p.action === 'attack' ? 30 : 14));
    const set = (o: THREE.Object3D, x: number, y = 0, z = 0) => {
      o.rotation.x += (x - o.rotation.x) * k;
      o.rotation.y += (y - o.rotation.y) * k;
      o.rotation.z += (z - o.rotation.z) * k;
    };
    const run = Math.min(1, p.speed / 7);
    walk += p.dt * (p.speed > 0.2 ? 3.5 + p.speed * 1.05 : 0);
    const s = Math.sin(walk), c = Math.cos(walk);
    const breathe = Math.sin(p.t * 2.2) * 0.025;
    const twoHand = weapon === 'greatsword' || weapon === 'spear';

    let hipsY = 0.92, bodyX = 0, bodyZ = 0;
    let tx = 0.02 + breathe, ty = 0, hx = -breathe;
    let aR = [0.05, 0, -0.14], aL = [0.05, 0, 0.14], fR = -0.25, fL = -0.25, handR = 0.55, handL = 0.55;
    let lR = 0, lL = 0, sR = 0.03, sL = 0.03;
    if (twoHand) { aR = [-0.4, 0, -0.1]; aL = [-0.7, 0, -0.35]; fR = -0.7; fL = -0.6; handR = 0.4; }
    if (weapon === 'pistols') { handR = 1.4; handL = 1.4; }
    if (weapon === 'staff') { aR = [-0.35, 0, -0.2]; fR = -0.8; handR = -0.25; }

    if (p.speed > 0.2) {
      const amp = 0.35 + run * 0.65;
      lR = s * amp; lL = -s * amp;
      sR = Math.max(0, c) * amp * 1.6; sL = Math.max(0, -c) * amp * 1.6;
      if (!twoHand && weapon !== 'staff') { aR = [-s * amp * 0.8, 0, -0.14]; aL = [s * amp * 0.8, 0, 0.14]; fR = fL = -0.3 - run * 0.7; handR = handL = weapon === 'pistols' ? 1.4 : 1.1; }
      tx = run * 0.25; ty = s * 0.12 * run;
      hipsY = 0.92 + Math.abs(c) * 0.07 * run;
    }
    const ph = p.phase;
    const ease = (a: number, b: number) => { // windup then fast strike
      if (ph < 0.3) return a * (ph / 0.3);
      const q = Math.min(1, (ph - 0.3) / 0.28);
      return a + (b - a) * (q * q * (3 - 2 * q));
    };
    switch (p.action) {
      case 'jump':
        lR = -0.7; lL = 0.2; sR = 1.1; sL = 0.7; aL = [-0.3, 0, 0.8]; aR = [-0.3, 0, -0.6]; break;
      case 'dodge':
        bodyX = ph * Math.PI * 2; hipsY = 0.6; lR = lL = -1.4; sR = sL = 2; aR = aL = [-1, 0, 0]; fR = fL = -1.4; break;
      case 'swim':
        bodyX = 1.2; hipsY = 0.55; aR = [-2.6 + Math.sin(p.t * 6) * 0.9, 0, -0.5]; aL = [-2.6 - Math.sin(p.t * 6) * 0.9, 0, 0.5]; lR = Math.sin(p.t * 8) * 0.4; lL = -lR; hx = -0.9; break;
      case 'climb':
        aR = [-2.6 + Math.sin(p.t * 7) * 0.5, 0, -0.2]; aL = [-2.6 - Math.sin(p.t * 7) * 0.5, 0, 0.2]; lR = -0.6 + Math.sin(p.t * 7) * 0.5; lL = -0.6 - Math.sin(p.t * 7) * 0.5; sR = sL = 1; break;
      case 'ride':
        lR = lL = -1.35; sR = sL = 1.5; legR.thigh.rotation.z = -0.35; legL.thigh.rotation.z = 0.35; aR = [-0.7, 0, -0.1]; aL = [-0.7, 0, 0.1]; fR = fL = -0.8; hipsY = 1; break;
      case 'hit': case 'stagger':
        tx = -0.45; hx = -0.3; aR = [0.5, 0, -0.6]; aL = [0.5, 0, 0.6]; break;
      case 'dead':
        bodyX = -Math.min(1, ph * 2.5) * 1.55; hipsY = 0.92 - Math.min(1, ph * 2.5) * 0.7; aR = [0, 0, -1.2]; aL = [0, 0, 1.2]; break;
      case 'guard':
        aR = [-1.3, 0, 0.55]; aL = [-1.2, 0, -0.5]; fR = fL = -0.9; handR = -0.5; tx = 0.15; break;
      case 'sleep':
        bodyX = -1.45; hipsY = 0.25; break;
      case 'feed':
        tx = 0.8; aR = aL = [-0.8, 0, 0]; break;
      case 'telegraph':
        aR = [-2.7, 0, -0.5]; aL = [-2.7, 0, 0.5]; tx = -0.25; handR = 1; break;
      case 'attack': {
        lR = -0.45; lL = 0.45; sL = 0.3; sR = 0.5; hipsY = 0.86;
        switch (p.anim) {
          case 'slashR': ty = ease(-1.1, 1.1); aR = [-1.45, 0, ease(-1.3, 0.55)]; aL = [-0.3, 0, 0.8]; fR = -0.15; handR = 1.45; break;
          case 'slashL': ty = ease(1.0, -1.0); aR = [-1.45, 0, ease(0.8, -1.2)]; aL = [-0.3, 0, 0.6]; fR = -0.2; handR = 1.45; break;
          case 'sweep': ty = ease(-1.7, 1.6); aR = [-1.35, 0, ease(-1.2, 0.4)]; aL = [-1.3, 0, ease(-1.0, 0.1)]; fR = fL = -0.2; handR = 1.4; break;
          case 'overhead': aR = [ease(-3.1, -0.45), 0, -0.1]; aL = [ease(-3.0, -0.45), 0, 0.1]; fR = fL = ease(-0.8, -0.1); tx = ease(-0.35, 0.6); handR = ease(0.6, 1.3); break;
          case 'thrust': ty = ease(-0.7, 0.45); aR = [ease(0.4, -1.55), 0, -0.1]; fR = ease(-1.6, -0.02); aL = [-1.1, 0, -0.2]; handR = 1.55; tx = ease(-0.1, 0.3); break;
          case 'spin': ty = ph < 0.2 ? -ph * 4 : -0.8 + Math.min(1, (ph - 0.2) / 0.6) * (Math.PI * 2 + 0.8); aR = [-1.4, 0, -1.1]; aL = [-1.2, 0, 1.1]; handR = 1.45; handL = 1.45; break;
          case 'dual': aR = [ease(-2.6, -0.7), 0, ease(-0.9, 0.5)]; aL = [ease(-2.6, -0.7), 0, ease(0.9, -0.5)]; fR = fL = -0.3; handR = handL = 1.2; tx = ease(-0.2, 0.45); break;
          case 'shoot':
            ty = weapon === 'bow' ? -1.0 : 0;
            if (weapon === 'bow') { aL = [-1.55, 0, -0.95]; aR = [-1.55, 0, ease(0.2, 0.7)]; fR = ease(-0.3, -2.2); fL = 0; handL = 1.55; handR = 1.55; hx = 0; }
            else { aR = [-1.55 + (ph > 0.45 ? -0.25 * (1 - ph) : 0), 0, -0.05]; aL = [-1.55, 0, 0.05]; fR = fL = -0.05; handR = handL = 1.55; }
            break;
          case 'cast': aR = [ease(-2.4, -1.4), 0, -0.2]; aL = [-1.3, 0, 0.35]; fR = -0.2; handR = ease(0.2, 1.4); ty = ease(-0.4, 0.3); break;
          case 'rise': aR = [ease(-0.4, -2.9), 0, -0.35]; aL = [ease(-0.4, -2.9), 0, 0.35]; tx = ease(0.3, -0.25); handR = 0.2; break;
        }
        break;
      }
    }
    if (p.action !== 'ride') { legR.thigh.rotation.z *= 1 - k; legL.thigh.rotation.z *= 1 - k; }
    hips.position.y += (hipsY - hips.position.y) * k;
    if (p.action === 'dodge') body.rotation.x = bodyX; else {
      if (body.rotation.x > 4) body.rotation.x -= Math.PI * 2;
      body.rotation.x += (bodyX - body.rotation.x) * k;
    }
    body.position.y = p.action === 'dodge' ? Math.sin(ph * Math.PI) * 0.1 + (1 - Math.cos(bodyX)) * 0.45 : 0;
    body.position.z = p.action === 'dodge' ? -Math.sin(bodyX) * 0.6 : 0;
    body.rotation.z += (bodyZ - body.rotation.z) * k;
    set(torso, tx, ty); set(head, hx, -ty * 0.7);
    set(armR.upper, aR[0], aR[1], aR[2]); set(armL.upper, aL[0], aL[1], aL[2]);
    set(armR.fore, fR); set(armL.fore, fL);
    set(armR.hand, handR); set(armL.hand, handL);
    legR.thigh.rotation.x += (lR - legR.thigh.rotation.x) * k; legL.thigh.rotation.x += (lL - legL.thigh.rotation.x) * k;
    set(legR.shin, sR); set(legL.shin, sL);
  };

  const rig = {
    root, mat, animate, handR: armR.hand, handL: armL.hand, torso, head,
    setWeapon(w: WeaponId, color = 0x9fd8ff) {
      if (wg) { wg.right.removeFromParent(); wg.left.removeFromParent(); wg.right.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); wg.left.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); }
      weapon = w;
      wg = buildWeapon(w, color, mat);
      armR.hand.add(wg.right);
      armL.hand.add(wg.left);
    },
  };
  return rig;
}
